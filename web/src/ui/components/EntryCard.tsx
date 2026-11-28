import { useId } from 'react';
import { CloudUpload, ListTodo, Pencil, PencilLine, TriangleExclamationPoint } from 'lucide-react';
import type { Entry, Member } from '../../model';
import { strings } from '../../strings';
import { Avatar, OwnerBadge } from './Avatar';
import { cx } from './cx';
import { DEFAULT_LOCALE, formatShortDate, formatTime } from './dates';
import { KindIcon } from './KindIcon';
import { KIND_COLOR, kindLabel } from './kinds';
import { SourceChip } from './SourceChip';

const s = strings.components.entry;

export interface EntryCardProps {
  entry: Entry;
  /** The author's member doc, looked up by entry.authorUid (contract 7a). undefined = no longer a member. */
  author: Member | undefined;
  /** Another member has the same normalised name: add "(joined 26 Nov)". */
  nameCollision?: boolean;
  onSourceClick?: (entry: Entry) => void;
  onEdit?: (entry: Entry) => void;
  canEdit: boolean;
  /** Highlight as the selected card (expanded two-pane layout). */
  selected?: boolean;
  locale?: string;
  /** Heading level used for the card title (default 3, under a day header h2). */
  headingLevel?: 2 | 3 | 4;
  /** Newest note on the Log: its thread node glows once and the note rises in. */
  latest?: boolean;
}

/**
 * Entry card (10.3), used everywhere: time, author (uid avatar, member name, Owner badge),
 * items (kind icon + text + value), to-dos, red-flag marker, source chip, edited / sync markers.
 * All entry text is rendered as React text nodes only.
 */
export function EntryCard({
  entry,
  author,
  nameCollision = false,
  onSourceClick,
  onEdit,
  canEdit,
  selected = false,
  locale = DEFAULT_LOCALE,
  headingLevel = 3,
  latest = false,
}: EntryCardProps) {
  const headingId = useId();
  const Heading = `h${headingLevel}` as const;
  const time = formatTime(entry.occurredAt, locale);
  // Demo seed entries (F5) carry fictional persona names (Maya, Leo, Aunt Rosa). Demo circles are
  // single-user (contract N6), so the persona name is shown as written, without the Owner badge.
  const seed = entry.source === 'seed';
  const name = seed ? entry.authorName : (author?.displayName ?? entry.authorName);
  const suffix = seed
    ? null
    : !author
      ? s.formerMember
      : nameCollision && author.joinedAt
        ? s.joined(formatShortDate(author.joinedAt, locale))
        : null;

  const firstKind = entry.items[0]?.kind ?? 'note';

  return (
    <article
      aria-labelledby={headingId}
      data-entry-id={entry.id}
      className={cx(
        '@container cr-thread-item min-h-24',
        latest ? 'cr-thread-item--latest cr-entry-new' : 'animate-[cr-fade-in_180ms_linear_both]',
        KIND_COLOR[firstKind],
      )}
    >
      {/* Node on the relay thread, in the colour of the note's first kind (decorative). */}
      <span className="cr-thread-node" aria-hidden="true" />
      <div
        className={cx(
          'flex flex-col gap-2.5 rounded-[22px] px-3.5 pb-3.5 pt-3 text-ink transition-colors duration-200',
          selected
            ? 'bg-surface2 outline-2 outline-offset-0 outline-primary'
            : 'group-hover:bg-surface2/70',
        )}
      >
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          {/* basis-64: in a narrow column the source chip wraps to its own line instead of
              squeezing the author name into one letter per line (seen at 1024-1100 px). */}
          <div className="flex min-w-0 flex-1 basis-64 items-center gap-2.5">
            <Avatar uid={seed ? `seed:${entry.authorName}` : entry.authorUid} name={name} />
            <Heading
              id={headingId}
              className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-small font-normal text-ink2"
            >
              <time
                dateTime={entry.occurredAt.toISOString()}
                className="font-semibold text-ink2 tabular-nums"
              >
                {time}
              </time>
              <span className="sr-only">, </span>
              <span className="text-body font-bold break-words text-ink">{name}</span>
              {suffix && <span>{suffix}</span>}
            </Heading>
            {!seed && author?.role === 'owner' && <OwnerBadge />}
          </div>
          <SourceChip
            source={entry.source}
            onClick={
              onSourceClick
                ? () => {
                    onSourceClick(entry);
                  }
                : undefined
            }
            className={onSourceClick ? '-my-1.5' : undefined}
          />
        </div>

        {entry.items.length > 0 && (
          <ul aria-label={s.itemsLabel} className="flex flex-col gap-1.5 @min-[26rem]:pl-[42px]">
            {entry.items.map((item, i) => (
              <li key={i} className="flex items-start gap-3">
                <KindIcon kind={item.kind} size={18} className="mt-[3px]" />
                <div className="flex min-w-0 flex-1 flex-col @min-[30rem]:flex-row @min-[30rem]:items-baseline @min-[30rem]:justify-between @min-[30rem]:gap-4">
                  <span className="min-w-0 break-words text-body text-ink">
                    <span className="sr-only">{kindLabel(item.kind)}: </span>
                    {item.text}
                  </span>
                  {item.value && (
                    <span className="break-words text-body font-bold text-ink tabular-nums @min-[30rem]:shrink-0 @min-[30rem]:text-right">
                      <span className="sr-only">, </span>
                      {item.value}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {entry.followUps.length > 0 && (
          <ul aria-label={s.followUpsLabel} className="flex flex-col gap-2 @min-[26rem]:pl-[42px]">
            {entry.followUps.map((f, i) => (
              <li
                key={i}
                className="flex items-start gap-2 rounded-[16px] bg-accent-soft px-3.5 py-2.5 text-body text-ink"
              >
                <ListTodo size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
                <span className="min-w-0 break-words">
                  <span className="font-bold text-accent">{s.toDo}</span> {f}
                </span>
              </li>
            ))}
          </ul>
        )}

        {entry.redFlag && (
          <p className="inline-flex items-center gap-2 self-start @min-[26rem]:ml-[42px] rounded-chip border border-danger bg-danger-soft px-3 py-1 text-small font-bold text-danger">
            <TriangleExclamationPoint size={16} aria-hidden="true" className="shrink-0" />
            {s.redFlag}
          </p>
        )}

        {(entry.edited || entry.pending || (canEdit && onEdit)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 @min-[26rem]:pl-[42px]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink2">
              {entry.edited && (
                <span className="inline-flex items-center gap-1.5">
                  <PencilLine size={16} aria-hidden="true" />
                  {s.edited}
                </span>
              )}
              {entry.pending && (
                <span className="inline-flex items-center gap-1.5" data-testid="entry-pending">
                  <CloudUpload size={16} aria-hidden="true" />
                  {s.pending}
                </span>
              )}
            </div>
            {canEdit && onEdit && (
              <button
                type="button"
                onClick={() => {
                  onEdit(entry);
                }}
                aria-label={s.editLabel(time)}
                className="-my-1 inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-button px-3 text-small font-bold text-primary hover:bg-primary-soft"
              >
                <Pencil size={16} aria-hidden="true" />
                {s.edit}
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

/** Optimistic placeholder while a note is organized (9.4: shimmer, reserves 96px). */
export function EntrySkeleton({ label = s.organizing }: { label?: string }) {
  return (
    <div
      role="status"
      className="cr-thread-item flex min-h-24 flex-col gap-3 text-highlight"
      data-testid="entry-skeleton"
    >
      <span
        className="cr-thread-node animate-pulse motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
      <div className="flex items-center gap-2.5 px-4 pt-3" aria-hidden="true">
        <span className="size-8 rounded-chip bg-surface2 animate-pulse motion-reduce:animate-none" />
        <span className="h-3 w-28 rounded-chip bg-surface2 animate-pulse motion-reduce:animate-none" />
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-chip bg-neutral-chip px-2.5 py-1 text-chip font-semibold text-neutral-chip-text">
          {label}
        </span>
      </div>
      <div className="flex flex-col gap-2 pl-[58px] pr-4" aria-hidden="true">
        <span className="h-3 w-3/4 rounded-chip bg-surface2 animate-pulse motion-reduce:animate-none" />
        <span className="h-3 w-1/2 rounded-chip bg-surface2 animate-pulse motion-reduce:animate-none" />
      </div>
    </div>
  );
}
