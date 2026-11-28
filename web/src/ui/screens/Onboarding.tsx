import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { strings } from '../../strings';
import { useSession } from '../../app/session-context';
import { demoOnly, markWelcomeShown } from '../../app/welcome-visit';
import { createCircle, ensureProfile, seedDemoCircle, toDataError } from '../../data';
import { Button, Loading } from '../components';
import { cx } from '../components/cx';
import { BrandMark } from './onboarding/BrandMark';
import { WelcomeStep } from './onboarding/WelcomeStep';
import { PrivacyStep } from './onboarding/PrivacyStep';
import { NameStep } from './onboarding/NameStep';
import { BackLink, PageColumn, StartErrorBanner } from './onboarding/parts';
import { suggestedCircleName, type NameValues } from './onboarding/validate';

type Step = 1 | 2 | 3;
const STEPS: readonly Step[] = [1, 2, 3];

function toStep(v: string | null): Step {
  return v === '2' ? 2 : v === '3' ? 3 : 1;
}

/** The step we came from when this history entry was pushed by goTo() (so Back can pop it). */
function cameFrom(state: unknown): number | null {
  if (
    typeof state === 'object' &&
    state !== null &&
    'onboardingFrom' in state &&
    typeof state.onboardingFrom === 'number'
  ) {
    return state.onboardingFrom;
  }
  return null;
}

interface Drafts {
  /** null = use the profile name (if any). */
  displayName: string | null;
  alias: string;
  /** null = follow the alias ("Dad" -> "Dad's care") until the user edits it. */
  circleName: string | null;
}

/**
 * Onboarding (MASTER_GUIDE 10.1; F4 create, F5 demo). Full screen, outside the AppShell.
 * Step 1 welcome (demo / create / join), step 2 how privacy works (skippable), step 3 your name.
 * The step lives in the URL (?step=2) so the browser and phone Back gestures move between steps.
 */
export default function OnboardingScreen() {
  const s = strings.screens.onboarding;
  const o = strings.app.onboarding;
  const {
    ctx,
    startError,
    profile,
    memberships,
    membershipsLoading,
    selectCircle,
    refreshProfile,
    circle,
    circleLoading,
  } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const add = params.get('add') === '1';
  const step = toStep(params.get('step'));

  const [busy, setBusy] = useState<'demo' | 'create' | null>(null);
  const [error, setError] = useState<{ where: 'demo' | 'create'; message: string } | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({ displayName: null, alias: '', circleName: null });
  const headingRef = useRef<HTMLHeadingElement>(null);

  const values: NameValues = {
    displayName: drafts.displayName ?? profile?.displayName ?? '',
    alias: drafts.alias,
    circleName: drafts.circleName ?? suggestedCircleName(drafts.alias),
  };

  const stepTitle = step === 1 ? s.title : step === 2 ? o.privacy.title : o.name.title;
  useEffect(() => {
    document.title = `${stepTitle} · ${strings.appName}`;
  }, [stepTitle]);

  // Each step change is a navigation: move focus to the new step's heading. Not on a fresh page
  // load (key "default"), but yes when Back returns to that first entry.
  const lastKey = useRef(location.key);
  useEffect(() => {
    const changed = lastKey.current !== location.key;
    lastKey.current = location.key;
    if (changed || location.key !== 'default') headingRef.current?.focus();
  }, [location.key]);

  // Someone whose only circle is the demo is still a visitor: they get the welcome site (with
  // "Continue the demo") and may create a real circle. A real circle means onboarding is done.
  const onlyDemo = membershipsLoading ? false : demoOnly(memberships, circle, circleLoading);
  const waitingForCircle = !add && busy === null && onlyDemo === null;
  const done =
    !add && busy === null && !membershipsLoading && memberships.length > 0 && onlyDemo === false;

  useEffect(() => {
    if (!done && !waitingForCircle) markWelcomeShown();
  }, [done, waitingForCircle]);

  if (waitingForCircle) return <Loading />;
  if (done) return <Navigate to="/" replace />;

  function goTo(next: Step, replace = false) {
    const p = new URLSearchParams(params);
    if (next === 1) p.delete('step');
    else p.set('step', String(next));
    const search = p.toString();
    void navigate(
      { search: search ? `?${search}` : '' },
      replace ? { replace: true } : { state: { onboardingFrom: step } },
    );
  }

  function back() {
    if (step === 1) return;
    if (cameFrom(location.state) === step - 1) void navigate(-1);
    else goTo(step === 3 ? 2 : 1, true);
  }

  /** Demo: a normal step forward, so Back returns to this welcome site. Create: replace the form. */
  function finish(circleId: string, replace: boolean) {
    void refreshProfile();
    selectCircle(circleId);
    void navigate('/', { replace });
  }

  async function runDemo() {
    if (!ctx || busy !== null || startError) return;
    if (onlyDemo && circle) {
      // Continue the demo that is already here: no new data, no reseeding.
      finish(circle.id, false);
      return;
    }
    setBusy('demo');
    setError(null);
    try {
      const seeded = profile
        ? await seedDemoCircle(ctx, profile.displayName)
        : await seedDemoCircle(ctx);
      finish(seeded.id, false);
    } catch (e) {
      setError({ where: 'demo', message: toDataError(e).message });
      setBusy(null);
    }
  }

  async function runCreate(v: NameValues) {
    if (!ctx || busy !== null || startError) return;
    setBusy('create');
    setError(null);
    try {
      await ensureProfile(ctx, v.displayName);
      const created = await createCircle(ctx, {
        name: v.circleName,
        recipientAlias: v.alias,
        displayName: v.displayName,
        demo: false,
      });
      finish(created.id, true);
    } catch (e) {
      setError({ where: 'create', message: toDataError(e).message });
      setBusy(null);
    }
  }

  const waiting = !ctx && !startError;
  const status =
    busy === 'demo'
      ? o.welcome.settingUpDemo
      : busy === 'create'
        ? o.name.creating
        : waiting
          ? o.gettingReady
          : '';

  const leading =
    step === 1 ? (
      add ? (
        <BackLink to="/" label={o.back} />
      ) : (
        <BrandMark />
      )
    ) : (
      <Button
        variant="ghost"
        icon={ArrowLeft}
        className="-ml-3"
        aria-disabled={busy !== null || undefined}
        onClick={back}
      >
        {o.back}
      </Button>
    );

  const trailing =
    step === 1 && add ? (
      <BrandMark />
    ) : step === 2 ? (
      <Button
        variant="ghost"
        className="-mr-3"
        onClick={() => {
          goTo(3);
        }}
      >
        {o.skip}
      </Button>
    ) : null;

  if (step === 1) {
    return (
      <main
        id="main"
        className="min-h-dvh px-4 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))] medium:px-6"
      >
        <div className="screen-enter">
          <WelcomeStep
            headingRef={headingRef}
            demoLoading={busy === 'demo' || waiting}
            demoBlocked={!!startError || busy === 'create'}
            busy={busy !== null}
            status={status}
            error={error?.where === 'demo' ? error.message : null}
            onDemo={() => {
              void runDemo();
            }}
            hasDemo={onlyDemo === true && !add}
            onCreate={() => {
              if (busy === null) goTo(2);
            }}
            topBar={add ? <BackLink to="/" label={o.back} /> : <BrandMark />}
            notice={
              startError && (
                <StartErrorBanner
                  title={o.startError}
                  message={startError.message}
                  retryLabel={o.tryAgain}
                />
              )
            }
          />
        </div>
      </main>
    );
  }

  return (
    <main id="main" className="cr-standalone flex flex-col">
      <PageColumn>
        <div className="flex min-h-11 items-center justify-between gap-3">
          {leading}
          {trailing}
        </div>

        {step > 1 && (
          <div className="flex flex-col gap-2">
            <h1 className="sr-only">{s.title}</h1>
            <p className="text-small font-bold text-ink2">{o.progress(step, STEPS.length)}</p>
            <div aria-hidden="true" className="flex gap-1.5">
              {STEPS.map((i) => (
                <span
                  key={i}
                  className={cx('h-1.5 flex-1 rounded-chip', i <= step ? 'bg-primary' : 'bg-line')}
                />
              ))}
            </div>
          </div>
        )}

        {startError && (
          <StartErrorBanner
            title={o.startError}
            message={startError.message}
            retryLabel={o.tryAgain}
          />
        )}

        <div key={step} className="screen-enter">
          {step === 2 && (
            <PrivacyStep
              headingRef={headingRef}
              onContinue={() => {
                goTo(3);
              }}
            />
          )}
          {step === 3 && (
            <NameStep
              headingRef={headingRef}
              values={values}
              onChange={(field, value) => {
                setDrafts((d) => ({ ...d, [field]: value }));
              }}
              onSubmit={(v) => {
                void runCreate(v);
              }}
              loading={busy === 'create' || waiting}
              blocked={!!startError || busy === 'demo'}
              status={status}
              error={error?.where === 'create' ? error.message : null}
            />
          )}
        </div>
      </PageColumn>
    </main>
  );
}
