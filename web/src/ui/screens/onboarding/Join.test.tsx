import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../../test/renderRoute';
import { fakeSession, TEST_UID } from '../../../test/fakeSession';
import { expectNoAxeViolations } from '../../components/test/axe';
import { XSS } from '../../components/test/fixtures';
import { strings } from '../../../strings';
import type { DataCtx, InvitePreview } from '../../../data';
import * as data from '../../../data';

vi.mock('../../../data', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../data')>();
  return {
    ...actual,
    lookupInvite: vi.fn(),
    joinWithCode: vi.fn(),
    ensureProfile: vi.fn(),
  };
});

const mocked = vi.mocked(data);
const { DataError, MESSAGES } = data;

const j = strings.app.join;
const title = strings.screens.join.title;
const ctx = { db: {}, uid: TEST_UID } as unknown as DataCtx;
const preview: InvitePreview = {
  code: 'ABCDEFGHJK',
  circleId: 'circle-1',
  circleName: "Dad's care",
};
const notValid = () => new DataError('not-valid-code', MESSAGES.codeNotValid);

beforeEach(() => {
  mocked.lookupInvite.mockReset();
  mocked.joinWithCode.mockReset();
  mocked.ensureProfile.mockReset();
  mocked.lookupInvite.mockResolvedValue(preview);
  mocked.joinWithCode.mockResolvedValue({
    circleId: 'circle-1',
    name: "Dad's care",
    role: 'member',
  });
  mocked.ensureProfile.mockResolvedValue({ displayName: 'Maya', activeCircleId: null });
});

async function openJoin(path = '/join', overrides: Parameters<typeof fakeSession>[0] = {}) {
  const user = userEvent.setup();
  const result = await renderRoute(path, { session: fakeSession({ ctx, ...overrides }) });
  await screen.findByRole('heading', { level: 1, name: title });
  return { user, ...result };
}

describe('Join (F4)', () => {
  it('shows the code form, a link back to onboarding, and passes axe', async () => {
    await openJoin();
    const field = screen.getByLabelText(j.codeLabel);
    expect(field).toHaveValue('');
    expect(field).toHaveAccessibleDescription(j.codeHint);
    expect(screen.getByRole('button', { name: j.find })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: j.back })).toHaveAttribute('href', '/onboarding');
    await expectNoAxeViolations();
  });

  it('waits for Firebase before looking anything up (ctx null)', async () => {
    const user = userEvent.setup();
    await renderRoute('/join', { session: fakeSession() });
    await screen.findByRole('heading', { level: 1, name: title });
    const find = screen.getByRole('button', { name: j.find });
    expect(find).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent(j.gettingReady);
    await user.type(screen.getByLabelText(j.codeLabel), 'ABCDEFGHJK');
    await user.click(find);
    expect(mocked.lookupInvite).not.toHaveBeenCalled();
  });

  it('look up -> "Join <circle>?" -> ensureProfile + joinWithCode -> select circle -> Log', async () => {
    const selectCircle = vi.fn();
    const { user, router } = await openJoin('/join', {
      selectCircle,
      profile: { displayName: 'Maya', activeCircleId: null },
    });
    await user.type(screen.getByLabelText(j.codeLabel), 'abcde-fghjk');
    await user.click(screen.getByRole('button', { name: j.find }));
    expect(mocked.lookupInvite).toHaveBeenCalledWith(ctx, 'abcde-fghjk');

    const confirm = await screen.findByRole('heading', {
      level: 2,
      name: j.confirmTitle("Dad's care"),
    });
    expect(confirm).toHaveFocus();
    const name = screen.getByLabelText(j.displayName);
    expect(name).toHaveValue('Maya');
    await expectNoAxeViolations();

    await user.click(screen.getByRole('button', { name: j.join }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(mocked.ensureProfile).toHaveBeenCalledWith(ctx, 'Maya');
    expect(mocked.joinWithCode).toHaveBeenCalledWith(ctx, 'ABCDEFGHJK', 'Maya', preview);
    const profileOrder = mocked.ensureProfile.mock.invocationCallOrder[0] ?? Infinity;
    const joinOrder = mocked.joinWithCode.mock.invocationCallOrder[0] ?? -Infinity;
    expect(profileOrder).toBeLessThan(joinOrder);
    expect(selectCircle).toHaveBeenCalledWith('circle-1');
  });

  it('accepts lowercase, spaces and dashes (Enter submits)', async () => {
    const { user } = await openJoin();
    await user.type(screen.getByLabelText(j.codeLabel), 'abcde fghjk{Enter}');
    expect(mocked.lookupInvite).toHaveBeenCalledWith(ctx, 'abcde fghjk');
    expect(
      await screen.findByRole('heading', { level: 2, name: j.confirmTitle("Dad's care") }),
    ).toBeInTheDocument();
  });

  it('asks for a code when the field is empty', async () => {
    const { user } = await openJoin();
    await user.click(screen.getByRole('button', { name: j.find }));
    const field = screen.getByLabelText(j.codeLabel);
    expect(field).toHaveAccessibleDescription(expect.stringContaining(j.codeRequired) as string);
    expect(field).toHaveFocus();
    expect(mocked.lookupInvite).not.toHaveBeenCalled();
  });

  it('a malformed code shows the single "Code not valid" message without a lookup', async () => {
    const { user } = await openJoin();
    await user.type(screen.getByLabelText(j.codeLabel), 'abc');
    await user.click(screen.getByRole('button', { name: j.find }));
    expect(screen.getByRole('alert')).toHaveTextContent(MESSAGES.codeNotValid);
    expect(mocked.lookupInvite).not.toHaveBeenCalled();
  });

  it('an unknown, expired or revoked code shows exactly one message and is not retried', async () => {
    mocked.lookupInvite.mockRejectedValue(notValid());
    const { user } = await openJoin();
    await user.type(screen.getByLabelText(j.codeLabel), 'ABCDEFGHJK');
    await user.click(screen.getByRole('button', { name: j.find }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.codeNotValid);
    expect(screen.getAllByText(MESSAGES.codeNotValid)).toHaveLength(1);
    // Give any (wrong) retry loop time to fire.
    await new Promise((r) => setTimeout(r, 50));
    expect(mocked.lookupInvite).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText(j.codeLabel)).toHaveValue('ABCDEFGHJK');
    expect(screen.getByRole('button', { name: j.find })).not.toHaveAttribute('aria-busy');
    // Editing the code clears the message.
    await user.type(screen.getByLabelText(j.codeLabel), '{Backspace}');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('/join/:code looks the link code up once and shows it as text', async () => {
    await openJoin('/join/ABCDE-FGHJK');
    expect(screen.getByText(strings.screens.join.bodyWithCode('ABCDE-FGHJK'))).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: j.confirmTitle("Dad's care") }),
    ).toBeInTheDocument();
    expect(mocked.lookupInvite).toHaveBeenCalledWith(ctx, 'ABCDE-FGHJK');
    expect(mocked.lookupInvite.mock.calls.length).toBeLessThanOrEqual(2); // StrictMode-safe
  });

  it('a hostile link code renders only as text and gets the single not-valid message', async () => {
    mocked.lookupInvite.mockRejectedValue(notValid());
    await openJoin(`/join/${encodeURIComponent(XSS)}`);
    expect(screen.getByText(strings.screens.join.bodyWithCode(XSS))).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.codeNotValid);
    // Only our own decorative photo may be an image; nothing from the hostile string becomes markup.
    expect([...document.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([
      '/photos/hands-600.webp',
    ]);
    expect(screen.getAllByText(MESSAGES.codeNotValid)).toHaveLength(1);
  });

  it('a hostile circle name from the invite renders as text', async () => {
    mocked.lookupInvite.mockResolvedValue({ ...preview, circleName: XSS });
    await openJoin('/join/ABCDEFGHJK');
    expect(
      await screen.findByRole('heading', { level: 2, name: j.confirmTitle(XSS) }),
    ).toBeInTheDocument();
    // Only our own decorative photo may be an image; nothing from the hostile string becomes markup.
    expect([...document.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([
      '/photos/hands-600.webp',
    ]);
  });

  it('validates the display name (required, 40 max) before joining', async () => {
    const { user } = await openJoin('/join/ABCDEFGHJK');
    await screen.findByRole('heading', { level: 2, name: j.confirmTitle("Dad's care") });
    const name = screen.getByLabelText(j.displayName);
    await user.click(screen.getByRole('button', { name: j.join }));
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription(
      expect.stringContaining(j.displayNameRequired) as string,
    );
    await user.type(name, 'L'.repeat(41));
    expect(screen.getByText(j.tooLong(40))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: j.join }));
    expect(mocked.joinWithCode).not.toHaveBeenCalled();
    expect(mocked.ensureProfile).not.toHaveBeenCalled();
    await expectNoAxeViolations();
  });

  it('a join failure (e.g. banned) shows the message and keeps the typed name', async () => {
    mocked.joinWithCode.mockRejectedValueOnce(new DataError('permission', MESSAGES.banned));
    const { user, router } = await openJoin('/join/ABCDEFGHJK');
    await screen.findByRole('heading', { level: 2, name: j.confirmTitle("Dad's care") });
    await user.type(screen.getByLabelText(j.displayName), 'Leo');
    await user.click(screen.getByRole('button', { name: j.join }));
    expect(await screen.findByRole('alert')).toHaveTextContent(MESSAGES.banned);
    expect(router.state.location.pathname).toBe('/join/ABCDEFGHJK');
    expect(screen.getByLabelText(j.displayName)).toHaveValue('Leo');
    expect(screen.getByRole('button', { name: j.join })).not.toHaveAttribute('aria-busy');
  });

  it('"Use a different code" goes back to the code field with the code kept', async () => {
    const { user } = await openJoin();
    await user.type(screen.getByLabelText(j.codeLabel), 'ABCDEFGHJK');
    await user.click(screen.getByRole('button', { name: j.find }));
    await screen.findByRole('heading', { level: 2, name: j.confirmTitle("Dad's care") });
    await user.click(screen.getByRole('button', { name: j.differentCode }));
    const field = screen.getByLabelText(j.codeLabel);
    expect(field).toHaveFocus();
    expect(field).toHaveValue('ABCDEFGHJK');
  });

  it('shows a start error with Try again', async () => {
    await renderRoute('/join', {
      session: fakeSession({ startError: new DataError('offline', MESSAGES.offline) }),
    });
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(j.startError);
    expect(alert).toHaveTextContent(MESSAGES.offline);
    expect(screen.getByRole('button', { name: j.tryAgain })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: j.find })).toHaveAttribute('aria-disabled', 'true');
  });
});
