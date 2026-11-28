import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Firestore } from 'firebase/firestore';
import { createHandoff } from '../../../app/actions';
import { listEntriesBetween } from '../../../data/range';
import { useHandoffs } from '../../../data/hooks';
import { DataError, MESSAGES } from '../../../data/errors';
import type { LiveState } from '../../../data/hooks';
import type { RouterContext } from '../../../ai/router';
import { EMPTY_HANDOFF_TEXT } from '../../../ai/router';
import type { Handoff, HandoffResult, RouteStage } from '../../../model';
import { strings } from '../../../strings';
import { renderRoute } from '../../../test/renderRoute';
import { fakeCircleSession, testMe, TEST_UID } from '../../../test/fakeSession';
import { expectNoAxeViolations } from '../../components/test/axe';
import { makeEntry, makeMember, XSS } from '../../components/test/fixtures';

vi.mock('../../../app/actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/actions')>()),
  createHandoff: vi.fn(),
}));
vi.mock('../../../data/range', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/range')>()),
  listEntriesBetween: vi.fn(),
}));
vi.mock('../../../data/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/hooks')>()),
  useHandoffs: vi.fn(),
}));

const s = strings.app.handoff;
const HOUR = 60 * 60 * 1000;
const ctx = { db: {} as unknown as Firestore, uid: TEST_UID };
const leo = makeMember();
const AI_TEXT = `Since last shift:\n- Ate half lunch\n- ${XSS}\nWatch for:\n- Dizzy after tablets\nTo do:\n- Refill metformin by Friday`;

function live(data: Handoff[], extra: Partial<LiveState<Handoff[]>> = {}): LiveState<Handoff[]> {
  return { data, loading: false, error: null, fromCache: false, ...extra };
}

function handoff(overrides: Partial<Handoff> = {}): Handoff {
  const to = new Date(Date.now() - 3 * HOUR);
  return {
    id: 'h1',
    authorUid: 'uid-leo',
    createdAt: to,
    fromTime: new Date(to.getTime() - 6 * HOUR),
    toTime: to,
    text: 'Since last shift:\n- Slept well\nWatch for:\n- Cough\nTo do:\n- Buy bread',
    source: 'on_device',
    modelVersion: 'gemini-nano',
    ...overrides,
  };
}

const stages: RouteStage[] = [];
function session(overrides = {}) {
  const sentTexts = new Map<string, string>();
  return fakeCircleSession({
    ctx,
    members: [testMe, leo],
    sentTexts,
    routerContext: (onStage) =>
      ({
        onStage: (st: RouteStage) => (stages.push(st), onStage?.(st)),
      }) as unknown as RouterContext,
    ...overrides,
  });
}

function made(text: string, source: HandoffResult['route']['source'] = 'cloud') {
  return {
    result: {
      text,
      empty: false,
      route: { text, source, modelVersion: 'gemini-test', redactions: 2, latencyMs: 5 },
    },
    write: { id: 'h-new', synced: Promise.resolve(null) },
  };
}

function lastWindow(): { from: Date; to: Date } {
  const call = vi.mocked(listEntriesBetween).mock.calls.at(-1);
  if (!call) throw new Error('listEntriesBetween not called');
  return { from: call[2], to: call[3] };
}

async function open(sess = session()) {
  const r = await renderRoute('/handoff', { session: sess });
  await screen.findByRole('heading', { level: 1, name: strings.screens.handoff.title });
  return r;
}

beforeEach(() => {
  stages.length = 0;
  vi.mocked(useHandoffs).mockReturnValue(live([]));
  vi.mocked(listEntriesBetween).mockResolvedValue([
    makeEntry({ id: 'e1', authorUid: 'uid-leo' }),
    makeEntry({ id: 'e2', authorUid: TEST_UID, authorName: 'Maya' }),
    makeEntry({ id: 'e3', authorUid: 'uid-leo' }),
  ]);
  vi.mocked(createHandoff).mockResolvedValue(made(AI_TEXT));
});

afterEach(() => {
  vi.clearAllMocks();
  Reflect.deleteProperty(navigator, 'share');
});

describe('Handoff screen (10.5, F3)', () => {
  it('shows a loading status while there is no data context yet', async () => {
    await renderRoute('/handoff', { session: fakeCircleSession() });
    expect(await screen.findByText(s.starting)).toHaveAttribute('role', 'status');
    expect(listEntriesBetween).not.toHaveBeenCalled();
  });

  it('default "Since last handoff" starts at the last handoff; count line names by authorUid', async () => {
    const last = handoff();
    vi.mocked(useHandoffs).mockReturnValue(live([last]));
    await open();
    expect(await screen.findByText('3 notes from Leo and Maya')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: s.windows.since })).toBeChecked();
    const w = lastWindow();
    expect(w.from.getTime()).toBe(last.toTime.getTime());
    expect(Math.abs(w.to.getTime() - Date.now())).toBeLessThan(5000);
    expect(vi.mocked(listEntriesBetween).mock.calls.at(-1)?.[1]).toBe('circle-1');
  });

  it('no handoff yet: "Since last handoff" covers the last 24 h and says so', async () => {
    await open();
    expect(await screen.findByText(s.sinceNone)).toBeInTheDocument();
    await screen.findByText('3 notes from Leo and Maya');
    const w = lastWindow();
    expect(w.to.getTime() - w.from.getTime()).toBe(24 * HOUR);
  });

  it('while the handoff list loads, the count waits (no read, "Counting notes…")', async () => {
    vi.mocked(useHandoffs).mockReturnValue(live([], { loading: true }));
    await open();
    expect(screen.getByText(s.counting)).toBeInTheDocument();
    expect(listEntriesBetween).not.toHaveBeenCalled();
  });

  it('a last handoff older than 24 h is capped to 24 h', async () => {
    vi.mocked(useHandoffs).mockReturnValue(
      live([handoff({ toTime: new Date(Date.now() - 50 * HOUR) })]),
    );
    await open();
    expect(await screen.findByText(s.sinceCapped)).toBeInTheDocument();
    const w = lastWindow();
    expect(w.to.getTime() - w.from.getTime()).toBe(24 * HOUR);
  });

  it.each([
    [6, s.windows[6]],
    [12, s.windows[12]],
    [24, s.windows[24]],
  ])('%s h window maps to from = to - %s h', async (hours, label) => {
    const user = userEvent.setup();
    vi.mocked(useHandoffs).mockReturnValue(live([handoff()]));
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    vi.mocked(listEntriesBetween).mockResolvedValue([makeEntry({ authorUid: TEST_UID })]);
    await user.click(screen.getByRole('radio', { name: label }));
    expect(screen.getByRole('radio', { name: label })).toBeChecked();
    expect(await screen.findByText('1 note from Maya')).toBeInTheDocument();
    const w = lastWindow();
    expect(w.to.getTime() - w.from.getTime()).toBe(hours * HOUR);
  });

  it('Make handoff: stage text, then three h3 headings with bullets rendered as text only', async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    vi.mocked(createHandoff).mockImplementation(async (_c, _cid, _e, _w, routerCtx, sentTexts) => {
      routerCtx.onStage?.('cloud');
      await new Promise<void>((r) => {
        release = r;
      });
      sentTexts?.set('h-new', '[PERSON_1] ate half lunch');
      return made(AI_TEXT);
    });
    const sess = session();
    await open(sess);
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByText(s.stage.cloud)).toBeInTheDocument();
    release();

    const card = await screen.findByRole('article', { name: s.outputHeading });
    const h3 = within(card)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(h3).toEqual([s.headings.since, s.headings.watch, s.headings.todo]);
    expect(within(card).getByText(XSS)).toBeInTheDocument();
    expect(card.querySelector('img')).toBeNull();
    expect(within(card).getAllByRole('listitem')).toHaveLength(4);
    expect(within(card).getByText(strings.components.disclaimer)).toBeInTheDocument();
    expect(await screen.findByText(s.ready)).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: s.outputHeading })).toHaveFocus();
    });

    // createHandoff got the window entries, the window, the router context and sentTexts
    const call = vi.mocked(createHandoff).mock.calls[0];
    if (!call) throw new Error('createHandoff not called');
    expect(call[1]).toBe('circle-1');
    expect(call[2].map((e) => e.id)).toEqual(['e1', 'e2', 'e3']);
    expect(call[3].to.getTime() - call[3].from.getTime()).toBe(24 * HOUR);
    expect(call[5]).toBe(sess.sentTexts);
    expect(stages).toEqual(['cloud']);

    // source chip -> privacy sheet with the exact sent text
    await user.click(
      within(card).getByRole('button', {
        name: strings.components.source.buttonLabel(strings.components.source.cloud),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: strings.components.privacy.title });
    expect(
      within(dialog).getByRole('region', { name: strings.components.privacy.sentRegion }),
    ).toHaveTextContent('[PERSON_1] ate half lunch');
    expect(within(dialog).getByText('gemini-test')).toBeInTheDocument();
  });

  it('empty window: the EMPTY text, no AI call, nothing saved', async () => {
    const user = userEvent.setup();
    vi.mocked(listEntriesBetween).mockResolvedValue([]);
    await open();
    expect(await screen.findByText(s.count(0, ''))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(
      await screen.findByRole('heading', { level: 2, name: EMPTY_HANDOFF_TEXT }),
    ).toBeInTheDocument();
    expect(createHandoff).not.toHaveBeenCalled();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('router says empty (no entries in the window): nothing saved, EMPTY text', async () => {
    const user = userEvent.setup();
    vi.mocked(createHandoff).mockResolvedValue({
      result: {
        text: EMPTY_HANDOFF_TEXT,
        empty: true,
        route: { text: '', source: 'none', modelVersion: '', redactions: 0, latencyMs: 0 },
      },
      write: null,
    });
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByRole('heading', { name: EMPTY_HANDOFF_TEXT })).toBeInTheDocument();
  });

  it('text with another shape is shown as plain preformatted text', async () => {
    const user = userEvent.setup();
    vi.mocked(createHandoff).mockResolvedValue(made(`All calm today. ${XSS}`, 'on_device'));
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    const plain = await screen.findByTestId('handoff-plain');
    expect(plain.tagName).toBe('PRE');
    expect(plain.textContent).toBe(`All calm today. ${XSS}`);
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('Share without navigator.share falls back to copy ("Copied"); Copy copies', async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    expect('share' in navigator).toBe(false);
    await user.click(within(card).getByRole('button', { name: strings.common.share }));
    expect(
      await within(card).findByRole('button', { name: strings.common.copied }),
    ).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(AI_TEXT);

    await navigator.clipboard.writeText('');
    await user.click(within(card).getByRole('button', { name: strings.common.copy }));
    expect(await navigator.clipboard.readText()).toBe(AI_TEXT);
  });

  it('Share uses the OS share sheet with text only when available', async () => {
    const user = userEvent.setup();
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true });
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    await user.click(within(card).getByRole('button', { name: strings.common.share }));
    expect(share).toHaveBeenCalledWith({ text: AI_TEXT });
    expect(within(card).getByRole('button', { name: strings.common.share })).toBeInTheDocument();
  });

  it('Regenerate makes a new handoff for the same window start', async () => {
    const user = userEvent.setup();
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    const card = await screen.findByRole('article', { name: s.outputHeading });
    vi.mocked(createHandoff).mockResolvedValue(
      made('Since last shift:\n- Second try\nWatch for:\nTo do:'),
    );
    await user.click(within(card).getByRole('button', { name: s.regenerate }));
    expect(await screen.findByText('Second try')).toBeInTheDocument();
    const calls = vi.mocked(createHandoff).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[1]?.[3].from.getTime()).toBe(calls[0]?.[3].from.getTime());
  });

  it('history: last handoffs with time, author and chip; tap expands the text', async () => {
    const user = userEvent.setup();
    vi.mocked(useHandoffs).mockReturnValue(
      live([
        handoff(),
        handoff({ id: 'h0', authorUid: 'uid-gone', source: 'none', text: 'Plain old' }),
      ]),
    );
    await open();
    const history = screen.getByRole('region', { name: s.historyHeading });
    const items = within(history).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    const first = items[0] as HTMLElement;
    expect(within(first).getByText(s.by('Leo'))).toBeInTheDocument();
    expect(within(first).getByText(strings.components.source.on_device)).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText(s.by(s.formerMember))).toBeInTheDocument();
    const toggle = within(first).getByRole('button', { expanded: false });
    expect(within(first).queryByText('Slept well')).not.toBeVisible();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(within(first).getByText('Slept well')).toBeVisible();
    expect(within(first).getByRole('heading', { level: 4, name: s.headings.watch })).toBeVisible();
  });

  it('DataError messages show in a banner', async () => {
    const user = userEvent.setup();
    vi.mocked(useHandoffs).mockReturnValue(
      live([], { error: new DataError('permission', MESSAGES.notMember) }),
    );
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    vi.mocked(listEntriesBetween).mockRejectedValue(new DataError('offline', MESSAGES.offline));
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByText(MESSAGES.offline)).toBeInTheDocument();
    expect(screen.getByText(MESSAGES.notMember)).toBeInTheDocument();
    expect(createHandoff).not.toHaveBeenCalled();
  });

  it('a refused save shows "not saved" with the reason', async () => {
    const user = userEvent.setup();
    vi.mocked(createHandoff).mockResolvedValue({
      ...made(AI_TEXT),
      write: {
        id: 'h-new',
        synced: Promise.resolve(new DataError('permission', MESSAGES.notMember)),
      },
    });
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    expect(await screen.findByText(s.notSaved(MESSAGES.notMember))).toBeInTheDocument();
  });

  it('has no axe violations (controls, output, history)', async () => {
    const user = userEvent.setup();
    vi.mocked(useHandoffs).mockReturnValue(live([handoff()]));
    await open();
    await screen.findByText('3 notes from Leo and Maya');
    await user.click(screen.getByRole('button', { name: s.make }));
    await screen.findByRole('article', { name: s.outputHeading });
    await expectNoAxeViolations();
  });
});
