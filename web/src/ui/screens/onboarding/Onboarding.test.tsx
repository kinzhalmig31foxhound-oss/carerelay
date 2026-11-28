import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../../test/renderRoute';
import { fakeSession, TEST_UID } from '../../../test/fakeSession';
import { expectNoAxeViolations } from '../../components/test/axe';
import { strings } from '../../../strings';
import type { Circle } from '../../../model';
import type { DataCtx } from '../../../data';
import * as data from '../../../data';

vi.mock('../../../data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data')>();
  return {
    ...actual,
    seedDemoCircle: vi.fn(),
    ensureProfile: vi.fn(),
    createCircle: vi.fn(),
  };
});

const mocked = vi.mocked(data);
const { DataError, MESSAGES } = data;

const s = strings.screens.onboarding;
const o = strings.app.onboarding;
const ctx = { db: {}, uid: TEST_UID } as unknown as DataCtx;

const newCircle: Circle = {
  id: 'circle-new',
  name: "Dad's care",
  recipientAlias: 'Dad',
  createdBy: TEST_UID,
  demo: false,
  deleted: false,
};
const demoCircle: Circle = {
  ...newCircle,
  id: 'circle-demo',
  name: data.DEMO_CIRCLE_NAME,
  demo: true,
};

function deferred<T>() {
  let resolve: (v: T) => void = () => undefined;
  let reject: (e: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function heading(name: string, level?: number) {
  return screen.findByRole('heading', level ? { level, name } : { name });
}

beforeEach(() => {
  mocked.seedDemoCircle.mockReset();
  mocked.ensureProfile.mockReset();
  mocked.createCircle.mockReset();
  mocked.ensureProfile.mockResolvedValue({ displayName: 'Maya', activeCircleId: null });
  mocked.createCircle.mockResolvedValue(newCircle);
  mocked.seedDemoCircle.mockResolvedValue(demoCircle);
});

describe('Onboarding step 1: welcome (10.1)', () => {
  it('shows the title, body, decorative illustration, three ways in, and passes axe', async () => {
    await renderRoute('/onboarding', { session: fakeSession({ ctx }) });
    expect(await heading(s.title, 1)).toBeInTheDocument();
    expect(screen.getByText(s.body)).toBeInTheDocument();
    expect(screen.getByTestId('welcome-illustration')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('button', { name: o.welcome.tryDemo })).toHaveAccessibleDescription(
      o.welcome.demoHint,
    );
    expect(screen.getByRole('button', { name: o.welcome.create })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: o.welcome.join })).toHaveAttribute('href', '/join');
    // document.title is set in an effect; wait for it instead of racing the first lazy render.
    await waitFor(() => {
      expect(document.title).toBe(`${s.title} · ${strings.appName}`);
    });
    await expectNoAxeViolations();
  });

  it('keeps the demo button loading until Firebase is ready (ctx null)', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding');
    const demo = await screen.findByRole('button', { name: o.welcome.tryDemo });
    expect(demo).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(o.gettingReady);
    await user.click(demo);
    expect(mocked.seedDemoCircle).not.toHaveBeenCalled();
    // Create my circle does not need Firebase yet.
    expect(screen.getByRole('button', { name: o.welcome.create })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('shows a start error calmly with a Try again action', async () => {
    const startError = new DataError('offline', MESSAGES.offline);
    await renderRoute('/onboarding', { session: fakeSession({ startError }) });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(o.startError);
    expect(alert).toHaveTextContent(MESSAGES.offline);
    expect(within(alert).getByRole('button', { name: o.tryAgain })).toBeInTheDocument();
    const demo = screen.getByRole('button', { name: o.welcome.tryDemo });
    expect(demo).toHaveAttribute('aria-disabled', 'true');
    expect(demo).not.toHaveAttribute('aria-busy');
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('Try the demo circle seeds the demo, shows progress, selects it and goes to Log', async () => {
    const user = userEvent.setup();
    const selectCircle = vi.fn();
    const refreshProfile = vi.fn(() => Promise.resolve());
    const pending = deferred<Circle>();
    mocked.seedDemoCircle.mockReturnValue(pending.promise);
    const { router } = await renderRoute('/onboarding', {
      session: fakeSession({ ctx, selectCircle, refreshProfile }),
    });
    await user.click(await screen.findByRole('button', { name: o.welcome.tryDemo }));
    expect(mocked.seedDemoCircle).toHaveBeenCalledTimes(1);
    expect(mocked.seedDemoCircle).toHaveBeenCalledWith(ctx);
    expect(screen.getByRole('status')).toHaveTextContent(o.welcome.settingUpDemo);
    expect(screen.getByRole('button', { name: o.welcome.tryDemo })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    // A second tap while seeding does nothing.
    await user.click(screen.getByRole('button', { name: o.welcome.tryDemo }));
    expect(mocked.seedDemoCircle).toHaveBeenCalledTimes(1);

    pending.resolve(demoCircle);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(selectCircle).toHaveBeenCalledWith('circle-demo');
    expect(refreshProfile).toHaveBeenCalled();
    expect(mocked.createCircle).not.toHaveBeenCalled();
  });

  it('uses the profile name for the demo when there is one', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding?add=1', {
      session: fakeSession({ ctx, profile: { displayName: 'Leo', activeCircleId: null } }),
    });
    await user.click(await screen.findByRole('button', { name: o.welcome.tryDemo }));
    expect(mocked.seedDemoCircle).toHaveBeenCalledWith(ctx, 'Leo');
  });

  it('shows a demo failure in a danger banner and lets the user try again', async () => {
    const user = userEvent.setup();
    mocked.seedDemoCircle.mockRejectedValueOnce(new DataError('offline', MESSAGES.offline));
    const { router } = await renderRoute('/onboarding', { session: fakeSession({ ctx }) });
    await user.click(await screen.findByRole('button', { name: o.welcome.tryDemo }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.offline);
    expect(router.state.location.pathname).toBe('/onboarding');
    const demo = screen.getByRole('button', { name: o.welcome.tryDemo });
    expect(demo).not.toHaveAttribute('aria-busy');
    await user.click(demo);
    expect(mocked.seedDemoCircle).toHaveBeenCalledTimes(2);
  });
});

describe('Onboarding redirects', () => {
  const memberships = [{ circleId: 'c1', name: "Dad's care", role: 'owner' as const }];

  it('sends users who already have a circle to Log', async () => {
    const { router } = await renderRoute('/onboarding', {
      session: fakeSession({ ctx, memberships, membershipsLoading: false }),
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('does not redirect while memberships are still loading', async () => {
    const { router } = await renderRoute('/onboarding', {
      session: fakeSession({ ctx, memberships, membershipsLoading: true }),
    });
    expect(await heading(s.title, 1)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/onboarding');
  });

  it('with ?add=1 stays and shows a Back link to Log', async () => {
    const { router } = await renderRoute('/onboarding?add=1', {
      session: fakeSession({ ctx, memberships, membershipsLoading: false }),
    });
    expect(await heading(s.title, 1)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(screen.getByRole('link', { name: o.back })).toHaveAttribute('href', '/');
  });
});

describe('Visitor who only tried the demo (welcome-visit.ts)', () => {
  const demoMembership = [
    { circleId: 'circle-demo', name: demoCircle.name, role: 'owner' as const },
  ];
  const demoVisitor = (over: Parameters<typeof fakeSession>[0] = {}) =>
    fakeSession({
      ctx,
      memberships: demoMembership,
      membershipsLoading: false,
      activeCircleId: 'circle-demo',
      circle: demoCircle,
      circleLoading: false,
      ...over,
    });

  it('opening the link shows the welcome site first, with Continue the demo', async () => {
    const { router } = await renderRoute('/', { session: demoVisitor() });
    expect(await heading(s.title, 1)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(
      screen.getByRole('button', { name: o.welcome.continueDemo }),
    ).toHaveAccessibleDescription(o.welcome.continueDemoHint);
    expect(screen.queryByRole('button', { name: o.welcome.tryDemo })).toBeNull();
    expect(window.sessionStorage.getItem('cr.welcomeShown')).toBe('1');
  });

  it('Continue the demo opens the same demo (no reseeding); Back returns to the welcome site', async () => {
    const user = userEvent.setup();
    const selectCircle = vi.fn();
    const { router } = await renderRoute('/', { session: demoVisitor({ selectCircle }) });
    await user.click(await screen.findByRole('button', { name: o.welcome.continueDemo }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(selectCircle).toHaveBeenCalledWith('circle-demo');
    expect(mocked.seedDemoCircle).not.toHaveBeenCalled();

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(await heading(s.title, 1)).toBeInTheDocument();
  });

  it('once the welcome site was shown in this tab, "/" stays in the app (reload, tab bar)', async () => {
    window.sessionStorage.setItem('cr.welcomeShown', '1');
    const { router } = await renderRoute('/', { session: demoVisitor() });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(screen.queryByRole('heading', { level: 1, name: s.title })).toBeNull();
  });

  it('a link to another screen is not bounced', async () => {
    const { router } = await renderRoute('/more', { session: demoVisitor() });
    await screen.findByRole('heading', { level: 1, name: strings.screens.more.title });
    expect(router.state.location.pathname).toBe('/more');
  });

  it('waits while the demo circle is still loading instead of guessing', async () => {
    const { router } = await renderRoute('/onboarding', {
      session: demoVisitor({ circle: null, circleLoading: true }),
    });
    expect(await screen.findByRole('status')).toHaveTextContent(strings.loading);
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(window.sessionStorage.getItem('cr.welcomeShown')).toBeNull();
  });

  it('can still create a real circle (steps 2 and 3 are not redirected)', async () => {
    const { router } = await renderRoute('/onboarding?step=3', { session: demoVisitor() });
    expect(await heading(o.name.title)).toBeInTheDocument();
    expect(router.state.location.search).toBe('?step=3');
  });

  it('someone with a real circle still goes straight to it', async () => {
    const { router } = await renderRoute('/onboarding', {
      session: demoVisitor({
        memberships: [
          ...demoMembership,
          { circleId: 'circle-new', name: newCircle.name, role: 'owner' },
        ],
      }),
    });
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });
});

describe('Onboarding steps 2 and 3', () => {
  async function toStep2(session = fakeSession({ ctx })) {
    const user = userEvent.setup();
    const result = await renderRoute('/onboarding', { session });
    await user.click(await screen.findByRole('button', { name: o.welcome.create }));
    await heading(o.privacy.title, 2);
    return { user, ...result };
  }

  it('step 2 explains privacy in three rows, moves focus, is skippable and passes axe', async () => {
    const { user, router } = await toStep2();
    const h2 = screen.getByRole('heading', { level: 2, name: o.privacy.title });
    expect(h2).toHaveFocus();
    expect(router.state.location.search).toBe('?step=2');
    // The page keeps its h1 (screen title) for assistive technology.
    expect(screen.getByRole('heading', { level: 1, name: s.title })).toBeInTheDocument();
    expect(screen.getByText(o.progress(2, 3))).toBeInTheDocument();
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(o.privacy.rows.onDevice.body);
    expect(rows[1]).toHaveTextContent(o.privacy.rows.namesHidden.body);
    expect(rows[2]).toHaveTextContent(o.privacy.rows.labels.body);
    expect(document.title).toBe(`${o.privacy.title} · ${strings.appName}`);
    await expectNoAxeViolations();

    await user.click(screen.getByRole('button', { name: o.skip }));
    expect(await heading(o.name.title, 2)).toHaveFocus();
    expect(router.state.location.search).toBe('?step=3');
  });

  it('Read the full privacy notes opens a sheet with the free-tier notice and not-medical-advice', async () => {
    const { user } = await toStep2();
    const link = screen.getByRole('button', { name: o.privacy.readMore });
    await user.click(link);
    const dialog = await screen.findByRole('dialog', { name: o.notes.title });
    for (const line of strings.components.privacy.freeTier) {
      expect(within(dialog).getByText(line)).toBeInTheDocument();
    }
    expect(within(dialog).getByText(o.notes.medicalHeading)).toBeInTheDocument();
    expect(within(dialog).getByText(strings.components.disclaimer)).toBeInTheDocument();
    await expectNoAxeViolations();
    await user.click(within(dialog).getByRole('button', { name: o.notes.done }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(link).toHaveFocus();
  });

  it('Continue goes to step 3; Back returns through the steps', async () => {
    const { user, router } = await toStep2();
    await user.click(screen.getByRole('button', { name: o.continue }));
    await heading(o.name.title, 2);
    await user.click(screen.getByRole('button', { name: o.back }));
    expect(await heading(o.privacy.title, 2)).toHaveFocus();
    expect(router.state.location.search).toBe('?step=2');
    await user.click(screen.getByRole('button', { name: o.back }));
    expect(await heading(s.title, 1)).toHaveFocus();
    expect(router.state.location.search).toBe('');
  });

  it('Back works on a step opened directly from a link', async () => {
    const user = userEvent.setup();
    const { router } = await renderRoute('/onboarding?step=3', { session: fakeSession({ ctx }) });
    await heading(o.name.title, 2);
    await user.click(screen.getByRole('button', { name: o.back }));
    await heading(o.privacy.title, 2);
    expect(router.state.location.search).toBe('?step=2');
  });

  it('step 3 validates required fields and limits (40 / 30 / 60) and never calls the data layer', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding?step=3', { session: fakeSession({ ctx }) });
    await heading(o.name.title, 2);
    await expectNoAxeViolations();
    const submit = screen.getByRole('button', { name: o.name.submit });

    await user.click(submit);
    const nameField = screen.getByLabelText(o.name.displayName);
    expect(nameField).toHaveFocus();
    expect(nameField).toHaveAccessibleDescription(
      expect.stringContaining(o.name.displayNameRequired) as string,
    );
    expect(screen.getByText(o.name.aliasRequired)).toBeInTheDocument();
    expect(screen.getByText(o.name.circleNameRequired)).toBeInTheDocument();
    await expectNoAxeViolations();

    await user.type(nameField, 'M'.repeat(41));
    await user.type(screen.getByLabelText(o.name.alias), 'D'.repeat(31));
    await user.clear(screen.getByLabelText(o.name.circleName));
    await user.type(screen.getByLabelText(o.name.circleName), 'C'.repeat(61));
    await user.click(submit);
    expect(screen.getByText(o.tooLong(40))).toBeInTheDocument();
    expect(screen.getByText(o.tooLong(30))).toBeInTheDocument();
    expect(screen.getByText(o.tooLong(60))).toBeInTheDocument();
    expect(screen.getByText('41 / 40')).toBeInTheDocument();

    // Exactly at the limits is fine.
    await user.clear(nameField);
    await user.type(nameField, 'M'.repeat(40));
    await user.clear(screen.getByLabelText(o.name.alias));
    await user.type(screen.getByLabelText(o.name.alias), 'D'.repeat(30));
    await user.clear(screen.getByLabelText(o.name.circleName));
    await user.type(screen.getByLabelText(o.name.circleName), 'C'.repeat(60));
    expect(screen.queryByText(o.tooLong(40))).not.toBeInTheDocument();
    expect(screen.queryByText(o.tooLong(30))).not.toBeInTheDocument();
    expect(screen.queryByText(o.tooLong(60))).not.toBeInTheDocument();
    expect(mocked.ensureProfile).not.toHaveBeenCalled();
    expect(mocked.createCircle).not.toHaveBeenCalled();
  });

  it('circle name follows the alias ("Dad" -> "Dad\'s care") until edited', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding?step=3', { session: fakeSession({ ctx }) });
    await heading(o.name.title, 2);
    const alias = screen.getByLabelText(o.name.alias);
    const circleName = screen.getByLabelText(o.name.circleName);
    expect(alias).toHaveAccessibleDescription(o.name.aliasHint);
    await user.type(alias, 'Dad');
    expect(circleName).toHaveValue("Dad's care");
    await user.clear(circleName);
    await user.type(circleName, 'Team Dad');
    await user.type(alias, 'dy');
    expect(circleName).toHaveValue('Team Dad');
  });

  it('Create calls ensureProfile then createCircle with trimmed values, selects the circle and goes to Log', async () => {
    const user = userEvent.setup();
    const selectCircle = vi.fn();
    const { router } = await renderRoute('/onboarding?step=3', {
      session: fakeSession({ ctx, selectCircle }),
    });
    await heading(o.name.title, 2);
    await user.type(screen.getByLabelText(o.name.displayName), '  Maya ');
    await user.type(screen.getByLabelText(o.name.alias), 'Dad ');
    await user.click(screen.getByRole('button', { name: o.name.submit }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(mocked.ensureProfile).toHaveBeenCalledWith(ctx, 'Maya');
    expect(mocked.createCircle).toHaveBeenCalledWith(ctx, {
      name: "Dad's care",
      recipientAlias: 'Dad',
      displayName: 'Maya',
      demo: false,
    });
    const profileOrder = mocked.ensureProfile.mock.invocationCallOrder[0] ?? Infinity;
    const createOrder = mocked.createCircle.mock.invocationCallOrder[0] ?? -Infinity;
    expect(profileOrder).toBeLessThan(createOrder);
    expect(selectCircle).toHaveBeenCalledWith('circle-new');
    expect(mocked.seedDemoCircle).not.toHaveBeenCalled();
  });

  it('prefills the display name from the profile', async () => {
    await renderRoute('/onboarding?step=3', {
      session: fakeSession({ ctx, profile: { displayName: 'Leo', activeCircleId: null } }),
    });
    await heading(o.name.title, 2);
    expect(screen.getByLabelText(o.name.displayName)).toHaveValue('Leo');
  });

  it('shows a create error in a danger banner and keeps what was typed', async () => {
    const user = userEvent.setup();
    mocked.createCircle.mockRejectedValueOnce(new DataError('limit', MESSAGES.circleLimit));
    const { router } = await renderRoute('/onboarding?step=3', { session: fakeSession({ ctx }) });
    await heading(o.name.title, 2);
    await user.type(screen.getByLabelText(o.name.displayName), 'Maya');
    await user.type(screen.getByLabelText(o.name.alias), 'Nani');
    await user.click(screen.getByRole('button', { name: o.name.submit }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.circleLimit);
    expect(router.state.location.pathname).toBe('/onboarding');
    expect(screen.getByLabelText(o.name.displayName)).toHaveValue('Maya');
    expect(screen.getByLabelText(o.name.alias)).toHaveValue('Nani');
    expect(screen.getByLabelText(o.name.circleName)).toHaveValue("Nani's care");
    expect(screen.getByRole('button', { name: o.name.submit })).not.toHaveAttribute('aria-busy');
  });

  it('typed values survive going back to step 2 and forward again', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding?step=3', { session: fakeSession({ ctx }) });
    await heading(o.name.title, 2);
    await user.type(screen.getByLabelText(o.name.displayName), 'Maya');
    await user.click(screen.getByRole('button', { name: o.back }));
    await heading(o.privacy.title, 2);
    await user.click(screen.getByRole('button', { name: o.continue }));
    await heading(o.name.title, 2);
    expect(screen.getByLabelText(o.name.displayName)).toHaveValue('Maya');
  });

  it('the Create circle button waits for Firebase (ctx null)', async () => {
    const user = userEvent.setup();
    await renderRoute('/onboarding?step=3');
    await heading(o.name.title, 2);
    await user.type(screen.getByLabelText(o.name.displayName), 'Maya');
    await user.type(screen.getByLabelText(o.name.alias), 'Dad');
    const submit = screen.getByRole('button', { name: o.name.submit });
    expect(submit).toHaveAttribute('aria-busy', 'true');
    await user.click(submit);
    expect(mocked.ensureProfile).not.toHaveBeenCalled();
    expect(mocked.createCircle).not.toHaveBeenCalled();
  });
});
