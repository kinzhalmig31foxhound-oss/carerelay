import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Firestore } from 'firebase/firestore';
import { createDigest } from '../../../app/actions';
import { listEntriesBetween } from '../../../data/range';
import { useDigests } from '../../../data/hooks';
import type { LiveState } from '../../../data/hooks';
import { DataError, MESSAGES } from '../../../data/errors';
import type { RouterContext } from '../../../ai/router';
import type { Digest, RouteSource } from '../../../model';
import { strings } from '../../../strings';
import { renderRoute } from '../../../test/renderRoute';
import { fakeCircleSession, testMe, TEST_UID } from '../../../test/fakeSession';
import { expectNoAxeViolations } from '../../components/test/axe';
import { makeEntry, makeMember, XSS } from '../../components/test/fixtures';

vi.mock('../../../app/actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/actions')>()),
  createDigest: vi.fn(),
}));
vi.mock('../../../data/range', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/range')>()),
  listEntriesBetween: vi.fn(),
}));
vi.mock('../../../data/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/hooks')>()),
  useDigests: vi.fn(),
}));

const s = strings.app.digest;
const DAY = 24 * 60 * 60 * 1000;
const ctx = { db: {} as unknown as Firestore, uid: TEST_UID };
const QUESTIONS = ['Is the dizziness from the new tablets?', `Should lunch be bigger? ${XSS}`];

function live(data: Digest[], extra: Partial<LiveState<Digest[]>> = {}): LiveState<Digest[]> {
  return { data, loading: false, error: null, fromCache: false, ...extra };
}

function session(overrides = {}) {
  return fakeCircleSession({
    ctx,
    members: [testMe, makeMember()],
    sentTexts: new Map<string, string>(),
    routerContext: (onStage) => ({ onStage }) as unknown as RouterContext,
    ...overrides,
  });
}

function made(partial = false, source: RouteSource = 'cloud') {
  const output = {
    summary: 'A steady week. Dad ate well most days.',
    patterns: ['Dizzy after morning tablets', 'Better sleep after walks'],
    doctorQuestions: QUESTIONS,
  };
  return {
    result: {
      output,
      partial,
      route: { text: '', source, modelVersion: 'gemini-smart', redactions: 1, latencyMs: 9 },
    },
    write: { id: 'd-new', synced: Promise.resolve(null) },
  };
}

function digest(overrides: Partial<Digest> = {}): Digest {
  return {
    id: 'd1',
    authorUid: TEST_UID,
    createdAt: new Date(Date.now() - DAY),
    weekStart: new Date(Date.now() - 8 * DAY),
    summary: 'Earlier summary',
    patterns: ['Old pattern'],
    doctorQuestions: ['Old question?'],
    partial: true,
    source: 'on_device',
    modelVersion: 'gemini-nano',
    ...overrides,
  };
}

function lastWindow(): { from: Date; to: Date } {
  const call = vi.mocked(listEntriesBetween).mock.calls.at(-1);
  if (!call) throw new Error('listEntriesBetween not called');
  return { from: call[2], to: call[3] };
}

async function open(sess = session()) {
  await renderRoute('/digest', { session: sess });
  await screen.findByRole('heading', { level: 1, name: strings.screens.digest.title });
}

beforeEach(() => {
  vi.mocked(useDigests).mockReturnValue(live([]));
  vi.mocked(listEntriesBetween).mockResolvedValue([
    makeEntry({ id: 'e1', authorUid: TEST_UID, authorName: 'Maya' }),
    makeEntry({ id: 'e2' }),
  ]);
  vi.mocked(createDigest).mockResolvedValue(made());
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('Weekly digest screen (10.6, F9)', () => {
  it('shows a loading status while there is no data context yet', async () => {
    await renderRoute('/digest', { session: fakeCircleSession() });
    expect(await screen.findByText(s.starting)).toHaveAttribute('role', 'status');
  });

  it('This week = 7 days ending now; Last week = the 7 days before', async () => {
    const user = userEvent.setup();
    await open();
    expect(await screen.findByText('2 notes from Maya and Leo')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: s.weeks.this })).toBeChecked();
    const thisWeek = lastWindow();
    expect(Math.abs(thisWeek.to.getTime() - Date.now())).toBeLessThan(5000);
    expect(thisWeek.to.getTime() - thisWeek.from.getTime()).toBe(7 * DAY);

    vi.mocked(listEntriesBetween).mockResolvedValue([makeEntry()]);
    await user.click(screen.getByRole('radio', { name: s.weeks.last }));
    expect(await screen.findByText('1 note from Leo')).toBeInTheDocument();
    const lastWeek = lastWindow();
    expect(Math.abs(lastWeek.to.getTime() - (Date.now() - 7 * DAY))).toBeLessThan(5000);
    expect(lastWeek.to.getTime() - lastWeek.from.getTime()).toBe(7 * DAY - 1);
  });

  it('Make digest: summary, Patterns bullets, numbered questions; text only; weekStart = window start', async () => {
    const user = userEvent.setup();
    const sess = session();
    await open(sess);
    await screen.findByText('2 notes from Maya and Leo');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    expect(within(card).getByText('A steady week. Dad ate well most days.').tagName).toBe('P');
    const patterns = within(card).getByRole('group', { name: s.patterns });
    expect(
      within(patterns)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Dizzy after morning tablets', 'Better sleep after walks']);
    const questions = within(card).getByRole('group', { name: s.questions });
    expect(questions.querySelector('ol')).not.toBeNull();
    expect(
      within(questions)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(QUESTIONS);
    expect(card.querySelector('img')).toBeNull();
    expect(within(card).queryByText(s.partial)).not.toBeInTheDocument();
    expect(within(card).getByText(strings.components.disclaimer)).toBeInTheDocument();
    expect(screen.getByText(s.ready)).toBeInTheDocument();

    const call = vi.mocked(createDigest).mock.calls[0];
    const w = lastWindow();
    expect(call?.[2].map((e) => e.id)).toEqual(['e1', 'e2']);
    expect(call?.[3].getTime()).toBe(w.from.getTime());
    expect(call?.[5]).toBe(false); // online
    expect(call?.[6]).toBe(sess.sentTexts);
  });

  it('Copy questions copies only the questions, numbered', async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText('2 notes from Maya and Leo');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    await user.click(within(card).getByRole('button', { name: s.copyQuestions }));
    expect(
      await within(card).findByRole('button', { name: strings.common.copied }),
    ).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(`1. ${QUESTIONS[0]}\n2. ${QUESTIONS[1]}`);
  });

  it('offline: passes offline = true and shows the "Partial (48 hours)" badge', async () => {
    const user = userEvent.setup();
    vi.mocked(createDigest).mockResolvedValue(made(true, 'on_device'));
    await open(session({ online: false }));
    await screen.findByText('2 notes from Maya and Leo');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    expect(within(card).getByText(s.partial)).toBeInTheDocument();
    expect(within(card).getByText(s.partialHint)).toBeInTheDocument();
    expect(vi.mocked(createDigest).mock.calls[0]?.[5]).toBe(true);
  });

  it('source chip opens the privacy sheet with the sent text', async () => {
    const user = userEvent.setup();
    vi.mocked(createDigest).mockImplementation((_c, _cid, _e, _w, _r, _o, sentTexts) => {
      sentTexts?.set('d-new', 'Week of [PERSON_1]');
      return Promise.resolve(made());
    });
    await open();
    await screen.findByText('2 notes from Maya and Leo');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    await user.click(
      within(card).getByRole('button', {
        name: strings.components.source.buttonLabel(strings.components.source.cloud),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: strings.components.privacy.title });
    expect(
      within(dialog).getByRole('region', { name: strings.components.privacy.sentRegion }),
    ).toHaveTextContent('Week of [PERSON_1]');
  });

  it('0 entries in the week: calm message, no AI call, nothing saved', async () => {
    const user = userEvent.setup();
    vi.mocked(listEntriesBetween).mockResolvedValue([]);
    await open();
    expect(await screen.findByText(s.count(0, ''))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByRole('heading', { level: 2, name: s.empty })).toBeInTheDocument();
    expect(screen.getByText(s.emptyBody)).toBeInTheDocument();
    expect(createDigest).not.toHaveBeenCalled();
  });

  it('history: digests with week, author, chip, partial badge; tap expands', async () => {
    const user = userEvent.setup();
    vi.mocked(useDigests).mockReturnValue(live([digest()]));
    await open();
    const history = screen.getByRole('region', { name: s.historyHeading });
    const item = within(history).getByRole('listitem');
    expect(within(item).getByText(s.partial)).toBeInTheDocument();
    expect(within(item).getByText(strings.components.source.on_device)).toBeInTheDocument();
    expect(within(item).getByText(/^by Maya, /)).toBeInTheDocument();
    expect(within(item).getByText('Old question?')).not.toBeVisible();
    await user.click(within(item).getByRole('button', { expanded: false }));
    expect(within(item).getByText('Old question?')).toBeVisible();
    expect(within(item).getByRole('heading', { level: 4, name: s.questions })).toBeVisible();
  });

  it('DataError messages show in a banner', async () => {
    const user = userEvent.setup();
    vi.mocked(useDigests).mockReturnValue(
      live([], { error: new DataError('permission', MESSAGES.notMember) }),
    );
    await open();
    expect(screen.getByText(MESSAGES.notMember)).toBeInTheDocument();
    await screen.findByText('2 notes from Maya and Leo');
    vi.mocked(listEntriesBetween).mockRejectedValue(new DataError('offline', MESSAGES.offline));
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByText(MESSAGES.offline)).toBeInTheDocument();
    expect(createDigest).not.toHaveBeenCalled();
  });

  it('has no axe violations (controls, output, history)', async () => {
    const user = userEvent.setup();
    vi.mocked(useDigests).mockReturnValue(live([digest()]));
    await open();
    await screen.findByText('2 notes from Maya and Leo');
    await user.click(screen.getByRole('button', { name: s.make }));
    await screen.findByRole('article', { name: s.outputHeading });
    await expectNoAxeViolations();
  });
});
