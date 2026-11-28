import { useState } from 'react';
import { LogOut, Trash2, UserPlus, Users } from 'lucide-react';
import { useSession } from '../../../app/session-context';
import { deleteCircle, leaveCircle, LIMITS } from '../../../data';
import { MESSAGES, toDataError } from '../../../data/errors';
import type { Circle } from '../../../model';
import { strings } from '../../../strings';
import { Banner, Button, TextField } from '../../components';
import { InviteBlock } from './InviteBlock';
import { MembersBlock } from './MembersBlock';
import { ConfirmSheet, LinkButton, SettingsSection, SubBlock } from './parts';

const s = strings.app.more;

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-input bg-surface px-4 py-2.5">
      <dt className="text-small text-ink2">{label}</dt>
      <dd className="min-w-0 break-words font-bold text-ink">{value}</dd>
    </div>
  );
}

/** Same comparison for the typed confirmation: trimmed, inner spaces collapsed, case kept. */
const tidy = (v: string) => v.trim().replace(/\s+/g, ' ');

/** 10.8 Circle: details, members, invite, join another, leave (member) or delete (owner). */
export function CircleSection() {
  const session = useSession();
  const { ctx, circle, members, me, isOwner, memberships, online } = session;
  const [notice, setNotice] = useState<string | null>(null);
  // A removal cancels every older code (contract 5): remount the invite block so none are shown.
  const [removals, setRemovals] = useState(0);

  const [leaveOpen, setLeaveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!circle) {
    return (
      <SettingsSection id="circle" title={s.sections.circle} icon={Users}>
        {notice && (
          <Banner tone="success" role="status">
            {notice}
          </Banner>
        )}
        {session.circleLoading ? (
          <p role="status" className="text-body text-ink2">
            {s.circle.loading}
          </p>
        ) : (
          <>
            <p className="text-body text-ink2">{s.circle.none}</p>
            <div>
              <LinkButton to="/onboarding" variant="primary" icon={UserPlus}>
                {s.circle.noneAction}
              </LinkButton>
            </div>
          </>
        )}
      </SettingsSection>
    );
  }

  const active: Circle = circle;
  const atLimit = memberships.length >= LIMITS.maxCircles;
  const nameMatches = active.demo || tidy(typed) === tidy(active.name);

  function openSheet(kind: 'leave' | 'delete') {
    setError(null);
    setTyped('');
    if (kind === 'leave') setLeaveOpen(true);
    else setDeleteOpen(true);
  }

  async function run(action: (c: NonNullable<typeof ctx>) => Promise<void>, done: string) {
    if (!ctx) return;
    setBusy(true);
    setError(null);
    try {
      await action(ctx);
      setLeaveOpen(false);
      setDeleteOpen(false);
      setNotice(done);
      session.selectCircle(null);
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsSection id="circle" title={s.sections.circle} icon={Users}>
      {notice && (
        <Banner
          tone="success"
          role="status"
          onDismiss={() => {
            setNotice(null);
          }}
        >
          {notice}
        </Banner>
      )}

      <dl className="grid gap-2 medium:grid-cols-3">
        <InfoRow label={s.circle.nameLabel} value={active.name} />
        <InfoRow label={s.circle.aliasLabel} value={active.recipientAlias} />
        <InfoRow label={s.circle.roleLabel} value={isOwner ? s.circle.owner : s.circle.member} />
      </dl>

      {active.demo && (
        <Banner tone="demo" role="note">
          {s.circle.demoNote}
        </Banner>
      )}

      {!online && (
        <Banner tone="offline" role="note">
          {s.circle.offlineHint}
        </Banner>
      )}

      <MembersBlock
        key={`members-${active.id}`}
        ctx={ctx}
        circle={active}
        members={members}
        myUid={me?.uid ?? ctx?.uid}
        isOwner={isOwner}
        onRemoved={(message) => {
          setNotice(`${s.remove.done} ${message}`);
          setRemovals((n) => n + 1);
        }}
      />

      {active.demo ? (
        <SubBlock title={s.invite.heading} headingId="more-invite-heading">
          <p className="text-body text-ink2">{s.invite.demoHidden}</p>
        </SubBlock>
      ) : isOwner && ctx ? (
        <InviteBlock key={`invite-${active.id}-${removals}`} ctx={ctx} circle={active} />
      ) : (
        <SubBlock title={s.invite.heading} headingId="more-invite-heading">
          <p className="text-body text-ink2">{s.invite.memberHidden}</p>
        </SubBlock>
      )}

      <SubBlock title={s.join.heading} headingId="more-join-heading">
        <p className="text-body text-ink2">
          {s.join.body} {s.circle.circleCount(memberships.length, LIMITS.maxCircles)}
        </p>
        {atLimit ? (
          <Banner tone="info" role="note">
            {MESSAGES.circleLimit}
          </Banner>
        ) : (
          <div>
            <LinkButton to="/join" icon={UserPlus} className="w-full medium:w-auto">
              {s.join.action}
            </LinkButton>
          </div>
        )}
      </SubBlock>

      {isOwner ? (
        <SubBlock title={s.deleteCircle.heading} headingId="more-delete-heading">
          <p className="text-body text-ink2">
            {active.demo ? s.deleteCircle.demoBody : s.deleteCircle.body}
          </p>
          <div>
            <Button
              variant="danger"
              icon={Trash2}
              disabled={!ctx}
              onClick={() => {
                openSheet('delete');
              }}
              className="w-full medium:w-auto"
            >
              {s.deleteCircle.action}
            </Button>
          </div>
        </SubBlock>
      ) : (
        <SubBlock title={s.leave.action} headingId="more-leave-heading">
          <p className="text-body text-ink2">{s.leave.body}</p>
          <div>
            <Button
              variant="danger"
              icon={LogOut}
              disabled={!ctx}
              onClick={() => {
                openSheet('leave');
              }}
              className="w-full medium:w-auto"
            >
              {s.leave.action}
            </Button>
          </div>
        </SubBlock>
      )}

      <ConfirmSheet
        open={leaveOpen}
        title={s.leave.title(active.name)}
        description={s.leave.body}
        confirmLabel={s.leave.yes}
        cancelLabel={s.leave.no}
        busy={busy}
        busyText={s.leave.leaving}
        error={error}
        onConfirm={() => {
          void run((c) => leaveCircle(c, active.id), s.leave.done(active.name));
        }}
        onClose={() => {
          setLeaveOpen(false);
        }}
      />

      <ConfirmSheet
        open={deleteOpen}
        title={s.deleteCircle.title(active.name)}
        description={active.demo ? s.deleteCircle.demoWarning : s.deleteCircle.warning}
        confirmLabel={active.demo ? s.deleteCircle.demoYes : s.deleteCircle.yes}
        cancelLabel={s.deleteCircle.no}
        confirmDisabled={!nameMatches}
        busy={busy}
        busyText={s.deleteCircle.deleting}
        error={error}
        onConfirm={() => {
          if (!nameMatches) return;
          void run((c) => deleteCircle(c, active.id), s.deleteCircle.done(active.name));
        }}
        onClose={() => {
          setDeleteOpen(false);
        }}
      >
        {!active.demo && (
          <TextField
            label={s.deleteCircle.typeLabel(active.name)}
            hint={s.deleteCircle.typeHint}
            value={typed}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            onChange={(e) => {
              setTyped(e.target.value);
            }}
            error={
              tidy(typed).length >= tidy(active.name).length && !nameMatches
                ? s.deleteCircle.typeMismatch
                : undefined
            }
          />
        )}
      </ConfirmSheet>
    </SettingsSection>
  );
}
