import { useState } from 'react';
import { Copy, KeyRound, Share2, Trash2, UserPlus } from 'lucide-react';
import type { DataCtx } from '../../../data/ctx';
import { createInvite, listLocalInvites, revokeInvite, type CreatedInvite } from '../../../data';
import { toDataError } from '../../../data/errors';
import type { Circle } from '../../../model';
import { strings } from '../../../strings';
import { Banner, Button } from '../../components';
import { copyText, formatDateTime, groupCode, joinLink, shareOrCopy, spellCode } from './helpers';
import { useFlash } from './hooks';
import { ConfirmSheet, StatusLine, SubBlock } from './parts';

const s = strings.app.more.invite;

interface InviteBlockProps {
  ctx: DataCtx;
  circle: Circle;
}

/** The code, large and grouped; screen readers hear it spelled one character at a time. */
function CodeText({ code, large = false }: { code: string; large?: boolean }) {
  return (
    <>
      <span className="sr-only">{s.codeSpoken(spellCode(code))}</span>
      <span
        aria-hidden="true"
        translate="no"
        className={
          large
            ? 'block break-words font-mono text-title font-bold tracking-[0.12em] text-ink select-all medium:text-display'
            : 'font-mono text-body font-bold tracking-[0.08em] text-ink select-all'
        }
      >
        {groupCode(code)}
      </span>
    </>
  );
}

/** F4 invite (contract 3): owner only, never in the demo circle (the caller decides). */
export function InviteBlock({ ctx, circle }: InviteBlockProps) {
  const [featured, setFeatured] = useState<CreatedInvite | null>(null);
  const [locals, setLocals] = useState(() => listLocalInvites(ctx, circle.id));
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [flash, setFlash] = useFlash();

  const refresh = () => {
    setLocals(listLocalInvites(ctx, circle.id));
  };

  async function create() {
    setCreating(true);
    setError(null);
    try {
      const invite = await createInvite(ctx, circle.id);
      setFeatured(invite);
      refresh();
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setCreating(false);
    }
  }

  async function copy(code: string) {
    setFlash((await copyText(code)) ? s.copied : s.copyFailed);
  }

  async function share(code: string) {
    const outcome = await shareOrCopy({
      title: s.shareTitle,
      text: s.shareText(code),
      url: joinLink(code),
    });
    if (outcome === 'copied') setFlash(s.linkCopied);
    else if (outcome === 'failed') setFlash(s.copyFailed);
  }

  async function confirmRevoke() {
    if (!revokeTarget) return;
    setRevoking(true);
    setRevokeError(null);
    try {
      await revokeInvite(ctx, revokeTarget);
      if (featured?.code === revokeTarget) setFeatured(null);
      setRevokeTarget(null);
      refresh();
      setFlash(s.revoked);
    } catch (e) {
      setRevokeError(toDataError(e).message);
    } finally {
      setRevoking(false);
    }
  }

  const others = locals.filter((i) => i.code !== featured?.code);

  return (
    <SubBlock title={s.heading} headingId="more-invite-heading">
      <p className="text-body text-ink2">{s.body}</p>

      {featured && (
        <div
          role="group"
          aria-labelledby="more-new-code-heading"
          className="flex flex-col gap-4 rounded-card bg-surface p-5 outline outline-2 outline-primary/40 medium:p-6"
        >
          <h4 id="more-new-code-heading" className="text-small font-bold text-ink">
            {s.newCodeHeading}
          </h4>
          <p className="m-0">
            <CodeText code={featured.code} large />
          </p>
          <p className="text-small text-ink2">{s.validUntil(formatDateTime(featured.expiresAt))}</p>
          <div className="flex flex-col gap-2 medium:flex-row medium:flex-wrap">
            <Button
              icon={Copy}
              onClick={() => {
                void copy(featured.code);
              }}
            >
              {s.copyCode}
            </Button>
            <Button
              variant="secondary"
              icon={Share2}
              onClick={() => {
                void share(featured.code);
              }}
            >
              {s.shareLink}
            </Button>
            <Button
              variant="ghost"
              icon={Trash2}
              onClick={() => {
                setRevokeError(null);
                setRevokeTarget(featured.code);
              }}
            >
              {s.revoke}
            </Button>
          </div>
        </div>
      )}

      <StatusLine message={flash} />

      {error && (
        <Banner tone="danger" title={strings.app.more.errorTitle}>
          {error}
        </Banner>
      )}

      <div>
        <Button
          variant={featured ? 'secondary' : 'primary'}
          icon={UserPlus}
          loading={creating}
          onClick={() => {
            void create();
          }}
          className="w-full medium:w-auto"
        >
          {s.create}
        </Button>
        {creating && (
          <p role="status" className="sr-only">
            {s.creating}
          </p>
        )}
      </div>

      {others.length > 0 && (
        <div className="flex flex-col gap-2">
          <h4 className="text-small font-bold text-ink">{s.activeHeading}</h4>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-[20px] bg-surface">
            {others.map((inv) => {
              const spoken = spellCode(inv.code);
              return (
                <li
                  key={inv.code}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <KeyRound size={18} aria-hidden="true" className="shrink-0 text-ink2" />
                    <div className="flex min-w-0 flex-col">
                      <span>
                        <CodeText code={inv.code} />
                      </span>
                      <span className="text-small text-ink2">
                        {s.validUntil(formatDateTime(new Date(inv.expiresAt)))}
                      </span>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Copy}
                      aria-label={s.copyLabel(spoken)}
                      onClick={() => {
                        void copy(inv.code);
                      }}
                    >
                      {strings.common.copy}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      aria-label={s.revokeLabel(spoken)}
                      onClick={() => {
                        setRevokeError(null);
                        setRevokeTarget(inv.code);
                      }}
                    >
                      {s.revoke}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-small text-ink2">{s.activeHint}</p>
        </div>
      )}

      <ConfirmSheet
        open={revokeTarget !== null}
        title={s.revokeTitle}
        description={revokeTarget ? s.revokeBody(groupCode(revokeTarget)) : undefined}
        confirmLabel={s.revokeYes}
        cancelLabel={s.revokeNo}
        busy={revoking}
        error={revokeError}
        onConfirm={() => {
          void confirmRevoke();
        }}
        onClose={() => {
          setRevokeTarget(null);
        }}
      />
    </SubBlock>
  );
}
