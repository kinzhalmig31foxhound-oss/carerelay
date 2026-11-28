import { useState } from 'react';
import { UserMinus } from 'lucide-react';
import type { DataCtx } from '../../../data/ctx';
import { removeMember } from '../../../data';
import { toDataError } from '../../../data/errors';
import type { Circle, Member } from '../../../model';
import { strings } from '../../../strings';
import {
  Avatar,
  Banner,
  Button,
  OwnerBadge,
  findNameCollisions,
  formatShortDate,
} from '../../components';
import { findSameNameWarnings, sortMembers } from './helpers';
import { ConfirmSheet, SubBlock } from './parts';

const s = strings.app.more.circle;

/** "Alice" or "Alice (joined 26 Nov)" when another member's name collides (contract 7a step 4). */
function memberLabel(m: Member, collides: boolean): { name: string; suffix: string } {
  const suffix =
    collides && m.joinedAt ? strings.components.entry.joined(formatShortDate(m.joinedAt)) : '';
  return { name: m.displayName, suffix };
}

function fullLabel(l: { name: string; suffix: string }): string {
  return l.suffix ? `${l.name} ${l.suffix}` : l.name;
}

export interface MembersBlockProps {
  ctx: DataCtx | null;
  circle: Circle;
  members: readonly Member[];
  myUid: string | undefined;
  isOwner: boolean;
  /** Called with the data layer's message after a removal. */
  onRemoved: (message: string) => void;
}

/** Members list (F4, contract 7a): uid avatar colour, collision suffix, Owner badge from role. */
export function MembersBlock({
  ctx,
  circle,
  members,
  myUid,
  isOwner,
  onRemoved,
}: MembersBlockProps) {
  const [target, setTarget] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sorted = sortMembers(members);
  const collisions = findNameCollisions(members);
  const warnings = isOwner ? findSameNameWarnings(members) : [];
  const flagged = new Set(warnings.map((w) => w.newcomer.uid));
  const labelOf = (m: Member) => memberLabel(m, collisions.has(m.uid));

  function openRemove(m: Member) {
    setError(null);
    setTarget(m);
  }

  async function confirmRemove() {
    if (!ctx || !target) return;
    setBusy(true);
    setError(null);
    try {
      const message = await removeMember(ctx, circle.id, target.uid);
      setTarget(null);
      onRemoved(message);
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setBusy(false);
    }
  }

  const targetLabel = target ? fullLabel(labelOf(target)) : '';

  return (
    <SubBlock title={s.membersHeading} headingId="more-members-heading">
      <p className="text-small text-ink2">{s.membersCount(members.length)}</p>

      {warnings.map((w) => {
        const newcomer = fullLabel(labelOf(w.newcomer));
        return (
          <Banner
            key={w.newcomer.uid}
            tone="warning"
            action={
              <Button
                variant="secondary"
                size="sm"
                icon={UserMinus}
                onClick={() => {
                  openRemove(w.newcomer);
                }}
              >
                {s.removeLabel(newcomer)}
              </Button>
            }
          >
            {s.sameNameWarning(w.existing.displayName)}
          </Banner>
        );
      })}

      <ul className="flex flex-col divide-y divide-line" aria-labelledby="more-members-heading">
        {sorted.map((m) => {
          const label = labelOf(m);
          const isMe = m.uid === myUid;
          const canRemove = isOwner && !isMe && m.role !== 'owner' && ctx !== null;
          return (
            <li key={m.uid} className="flex min-w-0 items-center gap-3 py-3 first:pt-0 last:pb-0">
              <Avatar uid={m.uid} name={m.displayName} size="md" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 break-words font-bold text-ink">{label.name}</span>
                  {label.suffix && <span className="text-small text-ink2">{label.suffix}</span>}
                  {m.role === 'owner' && <OwnerBadge />}
                  {isMe && (
                    <span className="inline-flex items-center rounded-chip bg-neutral-chip px-2 py-1 text-chip font-semibold text-neutral-chip-text">
                      {s.you}
                    </span>
                  )}
                </p>
                {m.joinedAt === null && <p className="text-small text-ink2">{s.joinedPending}</p>}
                {flagged.has(m.uid) && (
                  <p className="text-small font-bold text-ink">{s.sameNameTag}</p>
                )}
              </div>
              {canRemove && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={s.removeLabel(fullLabel(label))}
                  onClick={() => {
                    openRemove(m);
                  }}
                >
                  {s.remove}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <ConfirmSheet
        open={target !== null}
        title={s.removeTitle(targetLabel)}
        description={s.removeBody}
        confirmLabel={s.removeYes}
        cancelLabel={s.removeNo}
        busy={busy}
        busyText={s.removing}
        error={error}
        onConfirm={() => {
          void confirmRemove();
        }}
        onClose={() => {
          setTarget(null);
        }}
      />
    </SubBlock>
  );
}
