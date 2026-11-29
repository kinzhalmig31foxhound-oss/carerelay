import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../../test/renderRoute';
import { fakeCircleSession, TEST_UID } from '../../../test/fakeSession';
import { strings } from '../../../strings';
import { saveNote, type SavedNote } from '../../../app/actions';
import { KEEP_ORIGINAL_KEY } from '../../../app/prefs';
import { getOnDeviceStatus } from '../../../ai/ondevice';
import { useEntries, useHandoffs } from '../../../data/hooks';
import { DataError } from '../../../data/errors';
import type { RouterContext } from '../../../ai/router';
import type { Entry, RouteSource } from '../../../model';
import { expectNoAxeViolations } from '../../components/test/axe';
import {
  daysAgoAt,
  entriesState,
  entry,
  handoffsState,
  leo,
  readySession,
  testCtx,
  todayAt,
} from './test-fixtures';

vi.mock('../../../data/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/hooks')>()),
  useEntries: vi.fn(),
  useHandoffs: vi.fn(),
}));
vi.mock('../../../app/actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/actions')>()),
  saveNote: vi.fn(),
}));
vi.mock('../../../ai/ondevice', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../ai/ondevice')>()),
  getOnDeviceStatus: vi.fn(),
  subscribeOnDevice: vi.fn(() => () => undefined),
}));

const t = strings.app.log;
const mockedSave = vi.mocked(saveNote);
const mockedEntries = vi.mocked(useEntries);
const mockedHandoffs = vi.mocked(useHandoffs);
const mockedStatus = vi.mocked(getOnDeviceStatus);

function saved(
  options: { source?: RouteSource; redFlag?: string[]; synced?: Promise<DataError | null> } = {},
): SavedNote {
  const matched = options.redFlag ?? [];
  return {
    structured: {
      output: {
        items: [{ kind: 'note', text: 'x', value: '' }],
        followUps: [],
        mentionsUrgentSymptom: false,
      },
      route: {
        text: '',
        source: options.source ?? 'on_device',
        modelVersion: 'gemini-nano',
        redactions: 0,
        latencyMs: 5,
      },
      redFlag: { redFlag: matched.length > 0, matched },
    },
    write: { id: 'new-1', synced: options.synced ?? Promise.resolve(null) },
  };
}

function setEntries(list: Entry[]) {
  mockedEntries.mockReturnValue(entriesState(list));
}

async function renderLog(session = readySession()) {
  const result = await renderRoute('/', { session });
  await screen.findByRole('heading', { level: 1, name: strings.screens.log.title });
  return { ...result, session };
}

function textarea() {
  return screen.getByRole('textbox', { name: strings.components.composer.label });
}

function todaySection() {
  return screen.getByRole('region', { name: t.todayHeading });
}

beforeEach(() => {
  for (const key of Object.keys(window.localStorage)) {
    if (key.startsWith('carerelay.draft.v1.')) window.localStorage.removeItem(key);
  }
  setEntries([]);
  mockedHandoffs.mockReturnValue(handoffsState([]));
  mockedStatus.mockResolvedValue({ state: 'unavailable' });
  mockedSave.mockResolvedValue(saved());
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('Log screen (10.2, F1)', () => {
  it('Save calls saveNote with ctx, circle, note, time, router context, keepOriginal and sentTexts', async () => {
    const user = userEvent.setup();
    const { session } = await renderLog();
    await user.type(textarea(), 'Gave 2 BP tablets at 9');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));

    await waitFor(() => {
      expect(mockedSave).toHaveBeenCalledTimes(1);
    });
    const call = mockedSave.mock.calls[0];
    expect(call?.[0]).toBe(testCtx);
    expect(call?.[1]).toBe('circle-1');
    expect(call?.[2]).toBe('Gave 2 BP tablets at 9');
    expect(call?.[3]).toBeInstanceOf(Date);
    expect(call?.[4]).toMatchObject({ timeZone: 'UTC' });
    expect(call?.[5]).toEqual({ keepOriginal: false, sentTexts: session.sentTexts });
    expect(call?.[5]?.sentTexts).toBe(session.sentTexts);
    expect(session.routerContext).toHaveBeenCalledWith(expect.any(Function));
    // The composer clears once the note is saved.
    await waitFor(() => {
      expect(textarea()).toHaveValue('');
    });
    expect(await screen.findByText(t.saved)).toBeInTheDocument();
  });

  it('passes keepOriginal: true when "Keep my original note" is on', async () => {
    localStorage.setItem(KEEP_ORIGINAL_KEY, '1');
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Ate half lunch');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    await waitFor(() => {
      expect(mockedSave.mock.calls[0]?.[5]?.keepOriginal).toBe(true);
    });
  });

  it('shows an entry skeleton and the stage text while organizing, then clears', async () => {
    let finish: (v: SavedNote) => void = () => undefined;
    let stage: RouterContext['onStage'];
    mockedSave.mockImplementation((_c, _id, _n, _at, routerCtx) => {
      stage = routerCtx.onStage;
      return new Promise<SavedNote>((resolve) => {
        finish = resolve;
      });
    });
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Bit dizzy after tablets');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));

    expect(await within(todaySection()).findByTestId('entry-skeleton')).toBeInTheDocument();
    act(() => {
      stage?.('cloud');
    });
    expect(screen.getByTestId('composer-stage')).toHaveTextContent(
      strings.components.composer.stage.cloud,
    );
    // The note stays in the box until the save resolves (never lose the note).
    expect(textarea()).toHaveValue('Bit dizzy after tablets');

    await act(async () => {
      finish(saved());
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.queryByTestId('entry-skeleton')).toBeNull();
    });
    expect(screen.getByTestId('composer-stage')).toHaveTextContent('');
  });

  it('shows the red-flag banner with the matched phrases after save (F7)', async () => {
    mockedSave.mockResolvedValue(saved({ redFlag: ['chest pain'] }));
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Some chest pain after lunch');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));

    const alert = await screen.findByRole('alert');
    expect(
      screen.getByRole('heading', { name: strings.components.redFlag.heading }),
    ).toBeInTheDocument();
    expect(alert).toBeInTheDocument();
    expect(screen.getByText('chest pain')).toBeInTheDocument();
  });

  it('M2: shows the emergency banner at once, while the AI is still working', async () => {
    mockedSave.mockImplementation(() => new Promise<SavedNote>(() => undefined)); // AI never ends
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Grandpa Joe had chest pain after lunch');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));

    expect(
      await screen.findByRole('heading', { name: strings.components.redFlag.heading }),
    ).toBeInTheDocument();
    expect(screen.getByText('chest pain')).toBeInTheDocument();
    // Still saving (busy): the banner did not wait for the AI.
    expect(screen.getByRole('button', { name: strings.components.composer.save })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('M5: an unsaved note comes back after a reload', async () => {
    mockedSave.mockImplementation(() => new Promise<SavedNote>(() => undefined)); // reload mid-AI
    const user = userEvent.setup();
    const first = await renderLog();
    await user.type(textarea(), 'Gave the evening tablets');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    first.unmount();

    await renderLog();
    expect(textarea()).toHaveValue('Gave the evening tablets');
  });

  it('M5: a saved note is not brought back', async () => {
    const user = userEvent.setup();
    const first = await renderLog();
    await user.type(textarea(), 'Lunch: soup');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    await screen.findByText(t.saved);
    await waitFor(() => {
      expect(textarea()).toHaveValue('');
    });
    first.unmount();

    await renderLog();
    expect(textarea()).toHaveValue('');
  });

  it('shows "Saved as a plain note" only when AI did not run', async () => {
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'First note');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    await screen.findByText(t.saved);
    expect(screen.queryByText(t.plainNote)).toBeNull();

    mockedSave.mockResolvedValue(saved({ source: 'none' }));
    await user.type(textarea(), 'Second note');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    expect(await screen.findByText(t.plainNote)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: strings.components.redFlag.heading })).toBeNull();
  });

  it('shows a refused sync as an error', async () => {
    mockedSave.mockResolvedValue(
      saved({
        synced: Promise.resolve(new DataError('permission', "You don't have access to this.")),
      }),
    );
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Walked to the shop');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    expect(
      await screen.findByText(t.syncFailed("You don't have access to this.")),
    ).toBeInTheDocument();
  });

  it('keeps the text and shows the reason when the note could not be written', async () => {
    mockedSave.mockRejectedValue(new DataError('invalid', 'Please set your name first.'));
    const user = userEvent.setup();
    await renderLog();
    await user.type(textarea(), 'Took evening tablets');
    await user.click(screen.getByRole('button', { name: strings.components.composer.save }));
    expect(
      await screen.findByText(t.saveFailed('Please set your name first.')),
    ).toBeInTheDocument();
    expect(textarea()).toHaveValue('Took evening tablets');
  });

  it('disables the composer and shows a status while the circle is not ready', async () => {
    await renderLog(fakeCircleSession({ ctx: null }));
    expect(textarea()).toBeDisabled();
    expect(screen.getByText(t.preparing)).toBeInTheDocument();
  });

  it.each([
    ['available', 'smart', strings.components.aiMode.on_device],
    ['unavailable', 'smart', strings.components.aiMode.cloud],
    ['downloadable', 'private', strings.components.aiMode.none],
  ] as const)('AI mode chip: on-device %s in %s mode -> %s', async (state, mode, label) => {
    mockedStatus.mockResolvedValue({ state });
    await renderLog(readySession({ settings: { mode, cloudConsent: 'ask', privateWords: [] } }));
    expect(await screen.findByText(label)).toBeInTheDocument();
  });

  it('lists only the 5 latest notes from today', async () => {
    const todays = [16, 15, 14, 13, 12, 11, 10].map((h) =>
      entry(`t${h}`, {
        occurredAt: todayAt(h),
        items: [{ kind: 'note', text: `Today ${h}`, value: '' }],
      }),
    );
    const older = [
      entry('y1', {
        occurredAt: daysAgoAt(1, 20),
        items: [{ kind: 'note', text: 'Old one', value: '' }],
      }),
    ];
    setEntries([...todays, ...older]);
    await renderLog();
    const cards = within(todaySection()).getAllByRole('article');
    expect(cards).toHaveLength(5);
    expect(cards.map((c) => c.getAttribute('data-entry-id'))).toEqual([
      't16',
      't15',
      't14',
      't13',
      't12',
    ]);
    expect(within(todaySection()).queryByText('Old one')).toBeNull();
    expect(screen.getByRole('link', { name: t.seeAll })).toHaveAttribute('href', '/timeline');
  });

  it('empty state: one sentence and example chips that prefill the composer', async () => {
    const user = userEvent.setup();
    await renderLog();
    expect(screen.getByRole('heading', { name: t.emptyTitle })).toBeInTheDocument();
    const example = t.examples[1];
    await user.click(screen.getByRole('button', { name: t.exampleLabel(example) }));
    expect(textarea()).toHaveValue(example);
    await waitFor(() => {
      expect(textarea()).toHaveFocus();
    });
  });

  it('says "No notes yet today" when only older notes exist', async () => {
    setEntries([entry('y1', { occurredAt: daysAgoAt(1, 20) })]);
    await renderLog();
    expect(screen.getByRole('heading', { name: t.emptyTodayTitle })).toBeInTheDocument();
  });

  it('links the last handoff with its age and author', async () => {
    mockedHandoffs.mockReturnValue(
      handoffsState([
        {
          id: 'h1',
          authorUid: leo.uid,
          createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000 - 60_000),
          fromTime: new Date(Date.now() - 8 * 60 * 60 * 1000),
          toTime: new Date(Date.now() - 2 * 60 * 60 * 1000),
          text: 'Since last shift: ...',
          source: 'on_device',
          modelVersion: 'gemini-nano',
        },
      ]),
    );
    await renderLog();
    expect(screen.getByRole('link', { name: t.lastHandoff('2h ago', 'Leo') })).toHaveAttribute(
      'href',
      '/handoff',
    );
  });

  it('hides the last handoff link when there is none', async () => {
    await renderLog();
    expect(screen.queryByRole('link', { name: /Last handoff/ })).toBeNull();
  });

  it('quick actions: Make handoff and Weekly digest, no Scan', async () => {
    await renderLog();
    const nav = screen.getByRole('navigation', { name: t.quickActions });
    expect(within(nav).getByRole('link', { name: t.makeHandoff })).toHaveAttribute(
      'href',
      '/handoff',
    );
    expect(within(nav).getByRole('link', { name: t.weeklyDigest })).toHaveAttribute(
      'href',
      '/digest',
    );
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /scan/i })).toBeNull();
    expect(screen.getByText(strings.components.disclaimer)).toBeInTheDocument();
  });

  it('renders note text as text, never as markup', async () => {
    const hostile = '<img src=x onerror=alert(1)>';
    setEntries([entry('x1', { items: [{ kind: 'note', text: hostile, value: '' }] })]);
    await renderLog();
    expect(screen.getByText(hostile)).toBeInTheDocument();
    expect(document.querySelector('img[src="x"]')).toBeNull();
  });

  it('tapping a today card opens the detail sheet (compact)', async () => {
    setEntries([entry('mine', { authorUid: TEST_UID, authorName: 'Maya' })]);
    const user = userEvent.setup();
    await renderLog();
    await user.click(screen.getByRole('button', { name: /^Open note from .* by Maya$/ }));
    const dialog = await screen.findByRole('dialog', { name: strings.app.timeline.detailTitle });
    expect(
      within(dialog).getByRole('button', { name: strings.app.timeline.editNote }),
    ).toBeInTheDocument();
  });

  it('axe: no violations with notes listed', async () => {
    setEntries([
      entry('a', {
        authorUid: TEST_UID,
        authorName: 'Maya',
        followUps: ['Refill metformin by Friday'],
      }),
      entry('b', { source: 'cloud', redFlag: true }),
    ]);
    mockedStatus.mockResolvedValue({ state: 'available' });
    await renderLog();
    await screen.findByText(strings.components.aiMode.on_device);
    await expectNoAxeViolations(document.body);
  });

  it('axe: no violations in the empty state', async () => {
    await renderLog();
    await expectNoAxeViolations(document.body);
  });
});
