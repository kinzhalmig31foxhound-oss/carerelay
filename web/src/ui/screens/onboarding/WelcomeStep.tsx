import { useId, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, EyeOff } from 'lucide-react';
import { strings } from '../../../strings';
import { Banner, Button } from '../../components';
import { cx } from '../../components/cx';
import { WelcomeIllustration } from './WelcomeIllustration';
import { StatusLine } from './parts';

export interface WelcomeStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  /** Firebase not ready yet (or demo running): the demo button shows a spinner. */
  demoLoading: boolean;
  /** Everything else is paused (another action is running or Firebase failed to start). */
  demoBlocked: boolean;
  busy: boolean;
  /** Progress text for the live region ("Setting up the demo circle…"). */
  status: string;
  error: string | null;
  onDemo: () => void;
  onCreate: () => void;
  /** Brand / back link shown inside the hero's pill bar. */
  topBar?: ReactNode;
}

/** Fictional family from the demo circle, for the avatar stack. */
const FAMILY = [
  { initial: 'M', tone: 'bg-primary-soft text-primary' },
  { initial: 'L', tone: 'bg-accent-soft text-accent' },
  { initial: 'R', tone: 'bg-cloud-soft text-cloud' },
] as const;

/**
 * 10.1 step 1, value first. Full-width photo hero (a daughter and her mother, Unsplash License),
 * serif headline, the demo as the main way in, create and join as the others. Text sits on a navy
 * gradient so it keeps >= 4.5:1 contrast over any part of the photo.
 */
export function WelcomeStep({
  headingRef,
  demoLoading,
  demoBlocked,
  busy,
  status,
  error,
  onDemo,
  onCreate,
  topBar,
}: WelcomeStepProps) {
  const s = strings.screens.onboarding;
  const w = strings.app.onboarding.welcome;
  const hintId = useId();
  // Title keeps its exact text (tests, document title); only the last word is set in italic.
  const cut = s.title.lastIndexOf(' ');
  const titleStart = s.title.slice(0, cut + 1);
  const titleEnd = s.title.slice(cut + 1);

  function guardLink(event: MouseEvent<HTMLAnchorElement>) {
    if (busy) event.preventDefault();
  }

  return (
    <div className="relative left-1/2 flex w-[min(calc(100vw-1.5rem),78rem)] -translate-x-1/2 flex-col gap-5">
      <section className="relative isolate flex min-h-[min(92dvh,52rem)] flex-col overflow-hidden rounded-[32px] bg-[#0A1324] text-white shadow-[var(--shadow-floating)]">
        <picture>
          <source media="(min-width: 37.5rem)" srcSet="/photos/care-hero-1600.webp" />
          <img
            src="/photos/care-hero-960.webp"
            alt=""
            width={1600}
            height={1000}
            decoding="async"
            fetchPriority="high"
            className="absolute inset-x-0 top-0 -z-20 h-[24rem] w-full object-cover object-[35%_30%] medium:left-auto medium:h-full medium:w-[66%] medium:object-[34%_30%]"
          />
        </picture>
        {/* Navy veil: strongest under the text (bottom / left), lighter over the faces. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(10,19,36,0.5)_0,rgba(10,19,36,0)_6rem,rgba(10,19,36,0)_12rem,rgba(10,19,36,0.75)_19rem,#0A1324_24rem)] medium:bg-[linear-gradient(90deg,#0A1324_0%,#0A1324_33%,rgba(10,19,36,0.55)_44%,rgba(10,19,36,0)_56%),linear-gradient(180deg,rgba(10,19,36,0.35)_0%,transparent_22%,transparent_70%,rgba(10,19,36,0.55)_100%)]"
        />

        {/* Pill bar, like a site navbar: brand (or back) on the left, join on the right. */}
        <div className="m-3 flex min-h-12 items-center justify-between gap-3 rounded-chip bg-surface/90 py-1 pl-4 pr-1 text-ink shadow-[var(--shadow-floating)] backdrop-blur-xl medium:m-5">
          <div className="flex min-w-0 items-center">{topBar}</div>
          <Link
            to="/join"
            className={cx(
              'cr-touch inline-flex items-center gap-1.5 rounded-chip bg-primary px-4 text-small font-bold text-on-primary',
              busy && 'pointer-events-none opacity-40',
            )}
            aria-disabled={busy || undefined}
            onClick={guardLink}
          >
            {w.join}
          </Link>
        </div>

        <div className="mt-[13rem] grid gap-6 p-5 medium:mt-auto medium:grid-cols-[1fr_auto] medium:items-end medium:p-10 expanded:p-14">
          <div className="flex max-w-[38rem] flex-col gap-5">
            <ul aria-hidden="true" className="flex flex-wrap gap-2">
              {w.pills.map((k) => (
                <li
                  key={k}
                  className="rounded-chip border border-white/35 bg-white/15 px-3 py-1 text-chip font-semibold backdrop-blur-md"
                >
                  {k}
                </li>
              ))}
            </ul>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="text-display text-white [text-shadow:0_2px_24px_rgba(10,19,36,0.35)] focus-visible:outline-offset-4 focus-visible:outline-white"
            >
              {titleStart}
              <em className="italic">{titleEnd}</em>
            </h1>
            <p className="max-w-[34ch] text-[1.1875rem] leading-[1.55] text-white/90">{s.body}</p>

            {error && (
              <Banner tone="danger" className="w-full text-left">
                {error}
              </Banner>
            )}

            <div className="flex w-full flex-col gap-3 medium:flex-row">
              <Button
                fullWidth
                className="!bg-white !text-primary medium:w-auto [&_svg]:rounded-chip [&_svg]:bg-primary [&_svg]:p-1 [&_svg]:text-white"
                loading={demoLoading}
                aria-disabled={demoBlocked || undefined}
                aria-describedby={hintId}
                onClick={onDemo}
                icon={ArrowUpRight}
              >
                {w.tryDemo}
              </Button>
              <Button
                variant="secondary"
                fullWidth
                className="!border-white/50 !bg-white/10 !text-white backdrop-blur-md hover:!bg-white/20 medium:w-auto"
                aria-disabled={busy || undefined}
                onClick={onCreate}
              >
                {w.create}
              </Button>
            </div>
            <p id={hintId} className="-mt-1 text-small text-white/85">
              {w.demoHint}
            </p>
          </div>

          {/* Glass card: the promise, with the family on the relay thread. */}
          <div className="w-full max-w-[22rem] rounded-[24px] border border-white/30 bg-white/15 p-4 backdrop-blur-xl">
            <WelcomeIllustration className="h-auto w-full [&_.stroke-line]:stroke-white/25 [&_.stroke-primary]:stroke-white" />
            <div className="mt-2 flex items-center gap-3">
              <span className="flex -space-x-2" aria-hidden="true">
                {FAMILY.map((f) => (
                  <span
                    key={f.initial}
                    className={cx(
                      'inline-flex size-8 items-center justify-center rounded-chip text-small font-bold ring-2 ring-white/80',
                      f.tone,
                    )}
                  >
                    {f.initial}
                  </span>
                ))}
              </span>
              <p className="flex items-start gap-1.5 text-small leading-snug text-white">
                <EyeOff size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
                {w.promise}
              </p>
            </div>
          </div>
        </div>
      </section>

      <StatusLine text={status} className="justify-center" />
    </div>
  );
}
