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
}: EntryListProps) {
  const byUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);
  const collisions = useMemo(() => findNameCollisions(members), [members]);

  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {entries.map((entry) => {
        const author = byUid.get(entry.authorUid);
        const name =
          entry.source === 'seed' ? entry.authorName : (author?.displayName ?? entry.authorName);
        const selected = entry.id === selectedId;
        return (
          <li
            key={entry.id}
            className={[
              'relative rounded-card',
              '[&>article]:relative [&>article]:z-[1] [&>article]:pointer-events-none',
              '[&>article]:transition-colors [&_article_button]:pointer-events-auto',
              selected ? '' : 'hover:[&>article]:border-ink2',
            ].join(' ')}
          >
            <button
              type="button"
              onClick={() => {
                host.open(entry);
              }}
              aria-current={selected ? 'true' : undefined}
              className="absolute inset-0 z-0 rounded-card"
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
            />
          </li>
        );
      })}
    </ul>
  );
}
