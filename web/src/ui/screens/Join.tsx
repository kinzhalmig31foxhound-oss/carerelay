import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { UsersRound } from 'lucide-react';
import { strings } from '../../strings';
import { useSession } from '../../app/session-context';
import {
  ensureProfile,
  isValidInviteCode,
  joinWithCode,
  LIMITS,
  lookupInvite,
  MESSAGES,
  normaliseInviteCode,
  toDataError,
  type InvitePreview,
} from '../../data';
import { Banner, Button, Screen, TextField } from '../components';
import { BackLink, PageColumn, StartErrorBanner, StatusLine } from './onboarding/parts';
import { BrandMark } from './onboarding/BrandMark';
import { nearLimit, textError } from './onboarding/validate';

/** Longest code text we keep from the URL or the field (10 symbols plus generous separators). */
const CODE_INPUT_MAX = 24;
/** Longest URL code we echo back as text (hostile links stay short on screen). */
const CODE_ECHO_MAX = 64;

/**
 * Join a circle (F4): /join or /join/:code. A new :code remounts the flow (key), so a fresh link
 * never shows the previous code's state.
 */
export default function JoinScreen() {
  const { code = '' } = useParams();
  return <JoinFlow key={code} paramCode={code} />;
}

function JoinFlow({ paramCode }: { paramCode: string }) {
  const s = strings.app.join;
  const { ctx, startError, profile, selectCircle, refreshProfile } = useSession();
  const navigate = useNavigate();

  const [codeDraft, setCodeDraft] = useState(paramCode.slice(0, CODE_INPUT_MAX));
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [showNameError, setShowNameError] = useState(false);
  const [busy, setBusy] = useState<'lookup' | 'join' | null>(null);
  /** The link's code was looked up once (no retry loop). */
  const [autoDone, setAutoDone] = useState(false);

  const codeRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLHeadingElement>(null);
  const phase = preview ? 'confirm' : 'enter';
  const shownPhase = useRef(phase);

  // A code in the link is looked up once, as soon as Firebase is ready.
  useEffect(() => {
    if (!ctx || paramCode === '') return undefined;
    let alive = true;
    lookupInvite(ctx, paramCode).then(
      (p) => {
        if (!alive) return;
        setPreview(p);
        setAutoDone(true);
      },
      (e: unknown) => {
        if (!alive) return;
        setError(toDataError(e).message);
        setAutoDone(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [ctx, paramCode]);

  // Moving between "enter code" and "join?" moves focus to the new part (not on first render).
  useEffect(() => {
    if (shownPhase.current === phase) return;
    shownPhase.current = phase;
    if (phase === 'confirm') confirmRef.current?.focus();
    else codeRef.current?.focus();
  }, [phase]);

  const autoPending = !!ctx && paramCode !== '' && !autoDone;
  const waiting = !ctx && !startError;
  const displayName = nameDraft ?? profile?.displayName ?? '';
  const nameError = textError(displayName, LIMITS.displayName, s.displayNameRequired, s.tooLong);

  async function lookup() {
    if (!ctx) return;
    setBusy('lookup');
    try {
      setPreview(await lookupInvite(ctx, codeDraft));
    } catch (e) {
      setError(toDataError(e).message);
    } finally {
      setBusy(null);
    }
  }

  function onFind(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ctx || busy !== null || autoPending) return;
    const code = normaliseInviteCode(codeDraft);
    setError(null);
    if (code === '') {
      setCodeError(s.codeRequired);
      codeRef.current?.focus();
      return;
    }
    setCodeError(null);
    // Same single message for every bad code (malformed, unknown, expired, revoked).
    if (!isValidInviteCode(code)) {
      setError(MESSAGES.codeNotValid);
      return;
    }
    void lookup();
  }

  async function join(invite: InvitePreview, name: string) {
    if (!ctx) return;
    setBusy('join');
    setError(null);
    try {
      await ensureProfile(ctx, name);
      const membership = await joinWithCode(ctx, invite.code, name, invite);
      void refreshProfile();
      selectCircle(membership.circleId);
      void navigate('/', { replace: true });
    } catch (e) {
      setError(toDataError(e).message);
      setBusy(null);
    }
  }

  function onJoin(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ctx || !preview || busy !== null) return;
    if (nameError) {
      setShowNameError(true);
      nameRef.current?.focus();
      return;
    }
    void join(preview, displayName.trim());
  }

  const status =
    busy === 'join'
      ? s.joining
      : busy === 'lookup' || autoPending
        ? s.checking
        : waiting
          ? s.gettingReady
          : '';

  return (
    <main id="main" className="cr-standalone flex flex-col">
      <PageColumn>
        <div className="flex min-h-11 items-center justify-between gap-3">
          <BackLink to="/onboarding" label={s.back} />
          <BrandMark />
        </div>

        <Screen title={strings.screens.join.title}>
          <img
            src="/photos/hands-600.webp"
            alt=""
            decoding="async"
            className="h-44 w-full rounded-[28px] object-cover object-[50%_45%] shadow-[var(--shadow-floating)] medium:h-56"
          />
          {paramCode !== '' && (
            <p className="break-all text-body text-ink2">
              {strings.screens.join.bodyWithCode(paramCode.slice(0, CODE_ECHO_MAX))}
            </p>
          )}

          {startError && (
            <StartErrorBanner
              title={s.startError}
              message={startError.message}
              retryLabel={s.tryAgain}
            />
          )}

          {error && <Banner tone="danger">{error}</Banner>}

          {preview ? (
            <form noValidate onSubmit={onJoin} className="cr-panel flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-chip bg-primary-soft text-primary"
                >
                  <UsersRound size={24} />
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <h2
                    ref={confirmRef}
                    tabIndex={-1}
                    className="text-section font-bold break-words text-ink focus-visible:outline-offset-4"
                  >
                    {s.confirmTitle(preview.circleName)}
                  </h2>
                  <p className="text-body text-ink2">{s.confirmBody}</p>
                </div>
              </div>

              <TextField
                ref={nameRef}
                name="displayName"
                label={s.displayName}
                hint={s.displayNameHint}
                value={displayName}
                error={showNameError ? nameError : null}
                count={nearLimit(displayName, LIMITS.displayName)}
                autoComplete="given-name"
                autoCapitalize="words"
                enterKeyHint="go"
                onChange={(e) => {
                  setNameDraft(e.target.value);
                }}
              />

              <div className="flex flex-col gap-3 medium:flex-row-reverse medium:justify-start">
                <Button
                  type="submit"
                  fullWidth
                  className="medium:w-auto"
                  loading={busy === 'join'}
                  aria-disabled={!!startError || undefined}
                >
                  {s.join}
                </Button>
                <Button
                  variant="ghost"
                  fullWidth
                  className="medium:w-auto"
                  aria-disabled={busy !== null || undefined}
                  onClick={() => {
                    setPreview(null);
                    setError(null);
                  }}
                >
                  {s.differentCode}
                </Button>
              </div>
              <StatusLine text={status} />
            </form>
          ) : (
            <form noValidate onSubmit={onFind} className="cr-panel flex flex-col gap-5">
              <p className="text-body text-ink">{s.intro}</p>
              <TextField
                ref={codeRef}
                name="inviteCode"
                label={s.codeLabel}
                hint={s.codeHint}
                value={codeDraft}
                error={codeError}
                maxLength={CODE_INPUT_MAX}
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                className="font-mono tracking-[0.15em] uppercase"
                onChange={(e) => {
                  setCodeDraft(e.target.value);
                  setCodeError(null);
                  setError(null);
                }}
              />
              <div className="flex flex-col gap-2 medium:items-end">
                <Button
                  type="submit"
                  fullWidth
                  className="medium:w-auto"
                  loading={busy === 'lookup' || autoPending || waiting}
                  aria-disabled={!!startError || undefined}
                >
                  {s.find}
                </Button>
                <StatusLine text={status} />
              </div>
              <p className="text-small text-ink2">{s.noCode}</p>
            </form>
          )}
        </Screen>
      </PageColumn>
    </main>
  );
}
