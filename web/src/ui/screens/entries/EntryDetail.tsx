import { useEffect, useId, useRef, useState } from 'react';
import { Pencil, Trash } from 'lucide-react';
import type { Entry, Member } from '../../../model';
import { strings } from '../../../strings';
import {
  Button,
  dayLabel,
  EntryCard,
  findNameCollisions,
  formatTime,
  SourceChip,
} from '../../components';
import type { EntryHost } from './useEntryHost';

const t = strings.app.timeline;
const editor = strings.components.editor;

export interface EntryDetailProps {
  entry: Entry;
  members: readonly Member[];
  host: EntryHost;
  now: Date;
}

/**
 * Entry detail (10.3): the full card, when and by whom, "Where was this made?" (source chip ->
 * privacy sheet, model name), the original note when it was kept, Edit (author) and Delete
 * (author or owner, confirmed first). Used in the compact sheet and the expanded right pane.
 */
export function EntryDetail({ entry, members, host, now }: EntryDetailProps) {
  const confirmId = useId();
  const [confirming, setConfirming] = useState(false);
  const keepRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);

  // Move focus with the confirm step so it is never lost when buttons swap.
  useEffect(() => {
    if (confirming) {
      asked.current = true;
      keepRef.current?.focus();
    } else if (asked.current) {
      deleteRef.current?.focus();
    }
  }, [confirming]);

  const author = members.find((m) => m.uid === entry.authorUid);
  const name =
    entry.source === 'seed' ? entry.authorName : (author?.displayName ?? entry.authorName);
  const canEdit = host.canEdit(entry);
  const canDelete = host.canDelete(entry);
  const collision = findNameCollisions(members).has(entry.authorUid);

  return (
    <div className="flex flex-col gap-5">
      <EntryCard
        entry={entry}
        author={author}
        nameCollision={collision}
        canEdit={false}
        onSourceClick={host.showSource}
      />

      <dl className="flex flex-col gap-3 text-small">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <dt className="font-bold text-ink">{t.when}</dt>
          <dd className="text-ink">
            <time dateTime={entry.occurredAt.toISOString()}>
              {dayLabel(entry.occurredAt, now)}, {formatTime(entry.occurredAt)}
            </time>
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <dt className="font-bold text-ink">{t.by}</dt>
          <dd className="break-words text-ink">{name}</dd>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <dt className="font-bold text-ink">{editor.whereMade}</dt>
          <dd className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SourceChip
              source={entry.source}
              onClick={() => {
                host.showSource(entry);
              }}
            />
            {entry.modelVersion && (
              <span className="font-mono break-all text-ink2">{entry.modelVersion}</span>
            )}
          </dd>
        </div>
      </dl>

      {entry.rawNote && (
        <section aria-labelledby={`${confirmId}-raw`} className="flex flex-col gap-2">
          <h3 id={`${confirmId}-raw`} className="text-body font-bold text-ink">
            {t.originalNote}
          </h3>
          <p className="rounded-input bg-surface2 p-3 text-body whitespace-pre-wrap break-words text-ink">
            {entry.rawNote}
          </p>
        </section>
      )}

      {(canEdit || canDelete) && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          {confirming ? (
            <div role="group" aria-labelledby={confirmId} className="flex flex-col gap-3">
              <p id={confirmId} className="text-body text-ink">
                {editor.deleteConfirm}
              </p>
              <div className="flex flex-col gap-3 medium:flex-row">
                <Button
                  variant="danger"
                  icon={Trash}
                  onClick={() => {
                    host.remove(entry);
                  }}
                >
                  {editor.deleteYes}
                </Button>
                <Button
                  ref={keepRef}
                  variant="secondary"
                  onClick={() => {
                    setConfirming(false);
                  }}
                >
                  {editor.deleteNo}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3 medium:flex-row">
              {canEdit && (
                <Button
                  icon={Pencil}
                  onClick={() => {
                    host.edit(entry);
                  }}
                >
                  {t.editNote}
                </Button>
              )}
              {canDelete && (
                <Button
                  ref={deleteRef}
                  variant="danger"
                  icon={Trash}
                  onClick={() => {
                    setConfirming(true);
                  }}
                >
                  {editor.delete}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
