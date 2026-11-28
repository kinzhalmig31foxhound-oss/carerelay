import { useMemo } from 'react';
import type { Entry, Member } from '../../../model';
import { strings } from '../../../strings';
import { EntryCard, findNameCollisions, formatTime } from '../../components';
import type { EntryHost } from './useEntryHost';

export interface EntryListProps {
  entries: readonly Entry[];
  members: readonly Member[];
  host: EntryHost;
  /** Expanded layout: the entry shown in the right pane. */
  selectedId?: string | null;
  /** Card heading level (3 under a day header h2). */
  headingLevel?: 3 | 4;
  label?: string;
  /** Log screen: the newest note glows once on the thread (and rises in when it is new). */
  highlightFirst?: boolean;
}

/**
 * Entry cards (10.3) with "tap card -> detail". The whole card is one button placed under the card;
 * the card ignores pointer events except its own buttons (source chip, Edit), so those stay
 * separate targets and no interactive element is nested in another.
 */
export function EntryList({
  entries,
  members,
  host,
  selectedId = null,
  headingLevel = 3,
  label,
  highlightFirst = false,
}: EntryListProps) {
  const byUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);
  const collisions = useMemo(() => findNameCollisions(members), [members]);

  return (
    <ul className="cr-thread gap-1" aria-label={label}>
      {entries.map((entry, index) => {
        const author = byUid.get(entry.authorUid);
        const name =
          entry.source === 'seed' ? entry.authorName : (author?.displayName ?? entry.authorName);
        const selected = entry.id === selectedId;
        return (
          <li
            key={entry.id}
            className={[
              'group relative rounded-[22px]',
              '[&>article]:relative [&>article]:z-[1] [&>article]:pointer-events-none',
              '[&_article_button]:pointer-events-auto',
            ].join(' ')}
          >
            <button
              type="button"
              onClick={() => {
                host.open(entry);
              }}
              aria-current={selected ? 'true' : undefined}
              className="absolute inset-y-0 left-[30px] right-0 z-0 rounded-[22px]"
            >
              <span className="sr-only">
                {strings.app.timeline.open(formatTime(entry.occurredAt), name)}
              </span>
            </button>
            <EntryCard
              entry={entry}
              author={author}
              nameCollision={collisions.has(entry.authorUid)}
              canEdit={host.canEdit(entry)}
              onEdit={host.edit}
              onSourceClick={host.showSource}
              selected={selected}
              headingLevel={headingLevel}
              latest={highlightFirst && index === 0}
            />
          </li>
        );
      })}
    </ul>
  );
}
