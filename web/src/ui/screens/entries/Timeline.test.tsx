import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderRoute } from '../../../test/renderRoute';
import { setViewportWidth } from '../../../test/viewport';
import { TEST_UID, testMe } from '../../../test/fakeSession';
import { strings } from '../../../strings';
import { useEntries } from '../../../data/hooks';
import { deleteEntry, updateEntry } from '../../../data/entries';
import { DataError } from '../../../data/errors';
import type { Entry } from '../../../model';
import { dayLabel, formatTime } from '../../components';
import { expectNoAxeViolations } from '../../components/test/axe';
import {
  daysAgoAt,
  entriesState,
  entry,
  leo,
  readySession,
  testCtx,
  todayAt,
} from './test-fixtures';

vi.mock('../../../data/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/hooks')>()),
  useEntries: vi.fn(),
}));
vi.mock('../../../data/entries', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../data/entries')>()),
  updateEntry: vi.fn(),
  deleteEntry: vi.fn(),
}));

const t = strings.app.timeline;
const f = strings.components.filters;
const ed = strings.components.editor;
const mockedEntries = vi.mocked(useEntries);
const mockedUpdate = vi.mocked(updateEntry);
const mockedDelete = vi.mocked(deleteEntry);

const mine = entry('mine', {
  authorUid: TEST_UID,
  authorName: 'Maya',
  occurredAt: todayAt(9, 10),
  items: [{ kind: 'med', text: 'Blood-pressure tablets', value: '2' }],
});
const leosMeal = entry('leo-meal', {
  occurredAt: todayAt(8, 0),
  items: [{ kind: 'meal', text: 'Porridge', value: 'half' }],
  followUps: ['Buy more oats'],
});
const yesterday = entry('yest', {
  occurredAt: daysAgoAt(1, 20, 30),
  items: [{ kind: 'symptom', text: 'Bit dizzy', value: '' }],
});
const older = entry('older', {
  occurredAt: daysAgoAt(4, 7, 15),
  items: [{ kind: 'vitals', text: 'Blood pressure', value: '128/82' }],
  source: 'cloud',
});
const ALL = [mine, leosMeal, yesterday, older];

function setEntries(list: Entry[], overrides: Parameters<typeof entriesState>[1] = {}) {
  const state = entriesState(list, overrides);
  mockedEntries.mockReturnValue(state);
  return state;
}

async function renderTimeline(path = '/timeline', session = readySession()) {
  const result = await renderRoute(path, { session });
  await screen.findByRole('heading', { level: 1, name: strings.screens.timeline.title });
  await screen.findByTestId('timeline-list');
  return { ...result, session };
}

function cardIds(root: HTMLElement = document.body) {
  return within(root)
    .queryAllByRole('article')
    .map((a) => a.getAttribute('data-entry-id'));
}

function openButton(e: Entry, name: string) {
  return screen.getByRole('button', { name: t.open(formatTime(e.occurredAt), name) });
}

beforeEach(() => {
  setEntries(ALL);
  mockedUpdate.mockReturnValue({ id: 'mine', synced: Promise.resolve(null) });
  mockedDelete.mockReturnValue({ id: 'x', synced: Promise.resolve(null) });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('Timeline (10.4, F2)', () => {
  it('groups notes by day with Today / Yesterday / date headers and counts', async () => {
    await renderTimeline();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      `Today, ${strings.components.day.count(2)}`,
      `Yesterday, ${strings.components.day.count(1)}`,
      `${dayLabel(older.occurredAt, new Date())}, ${strings.components.day.count(1)}`,
    ]);
    const today = screen.getByRole('region', { name: /^Today/ });
    expect(cardIds(today)).toEqual(['mine', 'leo-meal']);
    expect(screen.getByText(strings.screens.timeline.body)).toBeInTheDocument();
  });

  it('filters by kind and by follow-ups, with a way back from an empty filter', async () => {
    const user = userEvent.setup();
    await renderTimeline();
    await user.click(screen.getByRole('button', { name: f.med }));
    expect(screen.getByRole('button', { name: f.med })).toHaveAttribute('aria-pressed', 'true');
    expect(cardIds()).toEqual(['mine']);

    await user.click(screen.getByRole('button', { name: f.followups }));
    expect(cardIds()).toEqual(['leo-meal']);

    await user.click(screen.getByRole('button', { name: f.mood }));
    expect(cardIds()).toEqual([]);
    expect(screen.getByRole('heading', { name: t.noMatchTitle })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t.showAll }));
    expect(cardIds()).toEqual(['mine', 'leo-meal', 'yest', 'older']);
  });

  it('"Load earlier" appears only when more exist, loads on click and marks the end', async () => {
    const page2 = entry('page2', {
      occurredAt: daysAgoAt(6, 9),
      items: [{ kind: 'activity', text: 'Short walk', value: '' }],
    });
    let current = entriesState(ALL, { hasMore: true });
    const loadEarlier = vi.fn(() => {
      // The hook now has the older page and reports nothing older.
      current = entriesState([...ALL, page2], { hasMore: false, loadEarlier });
      return Promise.resolve(false);
    });
    current = { ...current, loadEarlier };
    mockedEntries.mockImplementation(() => current);
    const user = userEvent.setup();
    await renderTimeline();
    expect(loadEarlier).not.toHaveBeenCalled();
    expect(cardIds()).not.toContain('page2');
    await user.click(screen.getByRole('button', { name: t.loadEarlier }));
    expect(loadEarlier).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(`${t.loadedEarlier} ${t.allLoaded}`)).toBeInTheDocument();
    expect(cardIds()).toContain('page2');
    expect(screen.queryByRole('button', { name: t.loadEarlier })).toBeNull();
    const end = screen.getByText(t.allLoaded, { selector: 'p:not([role])' });
    await waitFor(() => {
      expect(end).toHaveFocus();
    });
  });

  it('hides "Load earlier" when everything is loaded', async () => {
    await renderTimeline();
    expect(screen.queryByRole('button', { name: t.loadEarlier })).toBeNull();
  });

  it('shows skeletons while loading and an empty state with no notes', async () => {
    setEntries([], { loading: true });
    const { unmount } = await renderTimeline();
    expect(screen.getAllByTestId('entry-skeleton').length).toBeGreaterThan(0);
    unmount();
    setEntries([]);
    await renderTimeline();
    expect(screen.getByRole('heading', { name: t.emptyTitle })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t.goToLog })).toHaveAttribute('href', '/');
  });

  it('shows a load error from the live list', async () => {
    setEntries([], { error: new DataError('permission', "You're not in this circle any more.") });
    await renderTimeline();
    expect(screen.getByText("You're not in this circle any more.")).toBeInTheDocument();
  });

  it('edit: the author edits a note and updateEntry gets the new items', async () => {
    const user = userEvent.setup();
    await renderTimeline();
    // Only the author's card offers Edit.
    expect(screen.getAllByRole('button', { name: /^Edit note from/ })).toHaveLength(1);
    await user.click(
      screen.getByRole('button', {
        name: strings.components.entry.editLabel(formatTime(mine.occurredAt)),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: ed.title });
    const what = within(dialog).getByRole('textbox', { name: ed.text });
    await user.clear(what);
    await user.type(what, 'BP tablets');
    await user.click(within(dialog).getByRole('button', { name: ed.save }));

    expect(mockedUpdate).toHaveBeenCalledWith(testCtx, 'circle-1', 'mine', {
      items: [{ kind: 'med', text: 'BP tablets', value: '2' }],
      followUps: [],
      redFlag: false,
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(await screen.findByText(t.changeSaved)).toBeInTheDocument();
  });

  it('edit: new emergency words raise the red flag (F7 on edits)', async () => {
    const user = userEvent.setup();
    await renderTimeline();
    await user.click(
      screen.getByRole('button', {
        name: strings.components.entry.editLabel(formatTime(mine.occurredAt)),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: ed.title });
    const what = within(dialog).getByRole('textbox', { name: ed.text });
    await user.clear(what);
    await user.type(what, 'Chest pain after tablets');
    await user.click(within(dialog).getByRole('button', { name: ed.save }));

    expect(mockedUpdate).toHaveBeenCalledWith(
      testCtx,
      'circle-1',
      'mine',
      expect.objectContaining({ redFlag: true }),
    );
  });

  it('edit refused by the server shows the reason', async () => {
    mockedUpdate.mockReturnValue({
      id: 'mine',
      synced: Promise.resolve(new DataError('permission', 'You can only change your own entries.')),
    });
    const user = userEvent.setup();
    await renderTimeline();
    await user.click(screen.getByRole('button', { name: /^Edit note from/ }));
    const dialog = await screen.findByRole('dialog', { name: ed.title });
    await user.click(within(dialog).getByRole('button', { name: ed.save }));
    expect(
      await screen.findByText(t.changeFailed('You can only change your own entries.')),
    ).toBeInTheDocument();
  });

  it('delete: the owner can delete another member’s note after confirming', async () => {
    const user = userEvent.setup();
    await renderTimeline(); // readySession: Maya is the owner
    await user.click(openButton(leosMeal, 'Leo'));
    const dialog = await screen.findByRole('dialog', { name: t.detailTitle });
    expect(within(dialog).queryByRole('button', { name: t.editNote })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: ed.delete }));
    expect(mockedDelete).not.toHaveBeenCalled();
    expect(within(dialog).getByText(ed.deleteConfirm)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: ed.deleteNo })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: ed.deleteYes }));
    expect(mockedDelete).toHaveBeenCalledWith(testCtx, 'circle-1', 'leo-meal');
  });

  it('delete: "Keep note" cancels without deleting', async () => {
    const user = userEvent.setup();
    await renderTimeline();
    await user.click(openButton(leosMeal, 'Leo'));
    const dialog = await screen.findByRole('dialog', { name: t.detailTitle });
    await user.click(within(dialog).getByRole('button', { name: ed.delete }));
    await user.click(within(dialog).getByRole('button', { name: ed.deleteNo }));
    expect(within(dialog).getByRole('button', { name: ed.delete })).toHaveFocus();
    expect(mockedDelete).not.toHaveBeenCalled();
  });

  it('delete: a member who is not the author or owner cannot delete or edit', async () => {
    const member = { ...testMe, role: 'member' as const };
    const user = userEvent.setup();
    await renderTimeline(
      '/timeline',
      readySession({ isOwner: false, me: member, members: [member, leo] }),
    );
    await user.click(openButton(leosMeal, 'Leo'));
    const dialog = await screen.findByRole('dialog', { name: t.detailTitle });
    expect(within(dialog).queryByRole('button', { name: ed.delete })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: t.editNote })).toBeNull();
  });

  it('delete: the author (not owner) can delete their own note from the editor', async () => {
    const member = { ...testMe, role: 'member' as const };
    const user = userEvent.setup();
    await renderTimeline(
      '/timeline',
      readySession({ isOwner: false, me: member, members: [member, leo] }),
    );
    await user.click(openButton(mine, 'Maya'));
    const detail = await screen.findByRole('dialog', { name: t.detailTitle });
    await user.click(within(detail).getByRole('button', { name: t.editNote }));
    const editorDialog = await screen.findByRole('dialog', { name: ed.title });
    await user.click(within(editorDialog).getByRole('button', { name: ed.delete }));
    await user.click(within(editorDialog).getByRole('button', { name: ed.deleteYes }));
    expect(mockedDelete).toHaveBeenCalledWith(testCtx, 'circle-1', 'mine');
  });

  it('the source chip opens the privacy sheet with the exact text that was sent', async () => {
    const sentTexts = new Map([['older', 'BP 128/82 for [PERSON_1] at 7am']]);
    const user = userEvent.setup();
    const { router } = await renderTimeline('/timeline', readySession({ sentTexts }));
    await user.click(
      screen.getByRole('button', {
        name: strings.components.source.buttonLabel(strings.components.source.cloud),
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: strings.components.privacy.title });
    const sent = within(dialog).getByRole('region', {
      name: strings.components.privacy.sentRegion,
    });
    expect(sent).toHaveTextContent('BP 128/82 for [PERSON_1] at 7am');
    await user.click(
      within(dialog).getByRole('button', { name: strings.components.privacy.ledger }),
    );
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/more');
    });
    expect(router.state.location.hash).toBe('#ledger');
  });

  it('expanded: ?entry= shows that note inline in the right pane and highlights it', async () => {
    setViewportWidth(1280);
    await renderTimeline('/timeline?entry=leo-meal');
    const detail = await screen.findByRole('region', { name: t.detailTitle });
    expect(cardIds(detail)).toEqual(['leo-meal']);
    expect(within(detail).getByText('Written by')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    const listPane = screen.getByRole('region', { name: strings.shell.listPaneLabel });
    expect(
      within(listPane).getByRole('button', {
        name: t.open(formatTime(leosMeal.occurredAt), 'Leo'),
      }),
    ).toHaveAttribute('aria-current', 'true');
  });

  it('expanded: placeholder until a note is chosen; choosing one sets ?entry=', async () => {
    setViewportWidth(1280);
    const user = userEvent.setup();
    const { router } = await renderTimeline();
    expect(screen.getByText(strings.screens.timeline.detailPlaceholder)).toBeInTheDocument();
    const listPane = screen.getByRole('region', { name: strings.shell.listPaneLabel });
    await user.click(
      within(listPane).getByRole('button', {
        name: t.open(formatTime(yesterday.occurredAt), 'Leo'),
      }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toBe('?entry=yest');
    });
    const detail = await screen.findByRole('region', { name: t.detailTitle });
    expect(cardIds(detail)).toEqual(['yest']);
  });

  it('expanded: an unknown ?entry= says the note is not available', async () => {
    setViewportWidth(1280);
    await renderTimeline('/timeline?entry=gone');
    expect(await screen.findByText(t.notFound)).toBeInTheDocument();
  });

  it('expanded: deleting from the pane clears the selection', async () => {
    setViewportWidth(1280);
    const user = userEvent.setup();
    const { router } = await renderTimeline('/timeline?entry=mine');
    const detail = await screen.findByRole('region', { name: t.detailTitle });
    await user.click(within(detail).getByRole('button', { name: ed.delete }));
    await user.click(within(detail).getByRole('button', { name: ed.deleteYes }));
    expect(mockedDelete).toHaveBeenCalledWith(testCtx, 'circle-1', 'mine');
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it('axe: no violations (compact list)', async () => {
    await renderTimeline();
    await expectNoAxeViolations(document.body);
  });

  it('axe: no violations (expanded list + detail)', async () => {
    setViewportWidth(1280);
    await renderTimeline('/timeline?entry=mine');
    await screen.findByRole('region', { name: t.detailTitle });
    await expectNoAxeViolations(document.body);
  });
});
