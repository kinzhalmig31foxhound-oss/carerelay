import {
  useId,
  useRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { Link } from 'react-router';
import { ArrowUpRight, Lock } from 'lucide-react';
import { strings } from '../../../strings';
import { Banner, Button } from '../../components';
import { cx } from '../../components/cx';
import { WelcomeIllustration } from './WelcomeIllustration';
import { StatusLine } from './parts';
import {
  DigestSection,
  Facts,
  Faq,
  FinalCall,
  HowItWorks,
  KindsCloud,
  Marquee,
  PrivacySection,
} from './landing/LandingSections';
import { useReveal } from './landing/useReveal';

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
  /** This browser already has a demo circle: the main button continues it instead. */
  hasDemo?: boolean;
  /** Brand / back link shown on the left of the floating navbar. */
  topBar?: ReactNode;
  /** Start error banner (Firebase could not start), shown under the navbar. */
  notice?: ReactNode;
}

/** Fictional family from the demo circle, for the avatar stack. */
const FAMILY = [
  { initial: 'M', tone: 'bg-primary-soft text-primary' },
  { initial: 'L', tone: 'bg-accent-soft text-accent' },
  { initial: 'R', tone: 'bg-cloud-soft text-cloud' },
] as const;

const delay = (name: '--i' | '--d', value: number | string) => ({ [name]: value }) as CSSProperties;

/**
 * 10.1 step 1, value first: the CareRelay welcome site. Light and airy (owner choice, 29 Nov):
 * floating navbar, photo hero with floating glass cards, then how it works, note kinds, privacy,
 * digest, facts, questions and a final call. The demo stays the one main action; create and join
 * are the others. All motion respects prefers-reduced-motion.
 */
export function WelcomeStep({
  headingRef,
  demoLoading,
  demoBlocked,
  busy,
  status,
  error,
  onDemo,
  hasDemo = false,
  onCreate,
  topBar,
  notice,
}: WelcomeStepProps) {
  const s = strings.screens.onboarding;
  const w = strings.app.onboarding.welcome;
  const L = w.landing;
  const hintId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  useReveal(rootRef);
  // Title keeps its exact text (tests, document title); only the last word is set in italic.
  const cut = s.title.lastIndexOf(' ');
  const titleStart = s.title.slice(0, cut + 1);
  const titleEnd = s.title.slice(cut + 1);

  function guardLink(event: MouseEvent<HTMLAnchorElement>) {
    if (busy) event.preventDefault();
  }

  return (
    <div
      ref={rootRef}
      className="mx-auto flex w-full max-w-[78rem] flex-col gap-24 pb-10 medium:gap-32"
    >
      <div className="flex flex-col gap-6">
        {/* Floating navbar */}
        <div className="sticky top-3 z-30 flex min-h-14 items-center justify-between gap-3 rounded-chip bg-surface/85 py-1.5 pl-5 pr-1.5 shadow-[var(--shadow-floating)] outline outline-1 -outline-offset-1 outline-white/70 backdrop-blur-xl">
          <div className="flex min-w-0 items-center">{topBar}</div>
          <nav aria-label={L.nav.label} className="hidden items-center gap-1 expanded:flex">
            {(
              [
                ['#how', L.nav.how],
                ['#privacy', L.nav.privacy],
                ['#faq', L.nav.faq],
              ] as const
            ).map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-chip px-4 py-2 text-small font-semibold text-ink2 transition-colors hover:bg-surface2 hover:text-ink"
              >
                {label}
              </a>
            ))}
          </nav>
          <Link
            to="/join"
            className={cx(
              'cr-touch inline-flex items-center gap-2 rounded-chip bg-primary py-1.5 pl-4 pr-1.5 text-small font-bold text-on-primary shadow-[var(--shadow-press)]',
              busy && 'pointer-events-none opacity-40',
            )}
            aria-disabled={busy || undefined}
            onClick={guardLink}
          >
            {w.join}
            <span className="inline-flex size-7 items-center justify-center rounded-chip bg-white text-primary">
              <ArrowUpRight size={16} aria-hidden="true" className="cr-arrow" />
            </span>
          </Link>
        </div>

        {notice}

        {/* Hero */}
        <section className="grid items-center gap-10 pt-4 expanded:grid-cols-[1fr_1.05fr] expanded:gap-14 expanded:pt-10">
          <div id="welcome-actions" className="flex scroll-mt-28 flex-col gap-6">
            <span className="cr-reveal inline-flex w-fit items-center gap-2 rounded-chip bg-surface/80 px-3.5 py-1.5 text-small font-bold text-primary shadow-[var(--shadow-floating)] backdrop-blur-md">
              <Lock size={15} aria-hidden="true" />
              {L.badge}
            </span>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="cr-reveal text-display text-ink focus-visible:outline-offset-4"
              style={delay('--i', 1)}
            >
              {titleStart}
              <em className="italic text-primary">{titleEnd}</em>
            </h1>
            <p
              className="cr-reveal max-w-[34ch] text-[1.1875rem] leading-[1.55] text-ink2"
              style={delay('--i', 2)}
            >
              {s.body}
            </p>

            {error && (
              <Banner tone="danger" className="w-full text-left">
                {error}
              </Banner>
            )}

            <div className="flex w-full flex-col gap-3 medium:flex-row">
              <Button
                fullWidth
                className="!pr-2 medium:w-auto"
                loading={demoLoading}
                aria-disabled={demoBlocked || undefined}
                aria-describedby={hintId}
                onClick={onDemo}
              >
                {hasDemo ? w.continueDemo : w.tryDemo}
                <span
                  aria-hidden="true"
                  className="ml-2 inline-flex size-8 items-center justify-center rounded-chip bg-white text-primary"
                >
                  <ArrowUpRight size={18} className="cr-arrow" />
                </span>
              </Button>
              <Button
                variant="secondary"
                fullWidth
                className="!bg-surface/80 backdrop-blur-md medium:w-auto"
                aria-disabled={busy || undefined}
                onClick={onCreate}
              >
                {w.create}
              </Button>
            </div>
            <p id={hintId} className="-mt-2 text-small text-ink2">
              {hasDemo ? w.continueDemoHint : w.demoHint}
            </p>
            <StatusLine text={status} />

            <div className="cr-reveal flex items-center gap-3" style={delay('--i', 4)}>
              <span className="flex -space-x-2" aria-hidden="true">
                {FAMILY.map((f) => (
                  <span
                    key={f.initial}
                    className={cx(
                      'inline-flex size-9 items-center justify-center rounded-chip text-small font-bold ring-2 ring-surface',
                      f.tone,
                    )}
                  >
                    {f.initial}
                  </span>
                ))}
              </span>
              <span className="text-small font-semibold text-ink2">{L.familyLine}</span>
            </div>
          </div>

          {/* Photo collage with floating glass cards (decorative previews of the product). */}
          <div className="relative pb-10 pt-4 expanded:pb-0 expanded:pt-0">
            <div className="relative aspect-[4/3] overflow-hidden rounded-[36px] shadow-[var(--shadow-floating)] expanded:aspect-[5/4]">
              <picture>
                {/* Phones keep the 960 file; wider screens pick by displayed width x pixel ratio
                    (a 1x desktop no longer downloads the 300 KB 1600 file). */}
                <source
                  media="(min-width: 37.5rem)"
                  srcSet="/photos/care-hero-960.webp 960w, /photos/care-hero-1600.webp 1600w"
                  sizes="(min-width: 64rem) 40rem, 90vw"
                />
                <img
                  src="/photos/care-hero-960.webp"
                  alt=""
                  width={1600}
                  height={1000}
                  decoding="async"
                  fetchPriority="high"
                  className="cr-hero-photo h-full w-full object-cover object-[50%_35%]"
                />
              </picture>
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[linear-gradient(180deg,transparent_55%,rgba(15,30,58,0.25)_100%)]"
              />
            </div>

            <div
              aria-hidden="true"
              className="cr-glass cr-float absolute left-3 top-0 flex max-w-[15rem] items-start gap-3 p-3.5 medium:-left-6 medium:top-8"
              style={delay('--d', '0s')}
            >
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-chip bg-primary text-on-primary">
                <Lock size={16} />
              </span>
              <span className="flex flex-col">
                <span className="text-small font-bold text-ink">{L.heroCards.deviceTitle}</span>
                <span className="text-[0.8125rem] leading-snug text-ink2">
                  {L.heroCards.deviceBody}
                </span>
              </span>
            </div>

            <div
              aria-hidden="true"
              className="cr-glass cr-float absolute right-3 top-[38%] hidden w-[14rem] items-center gap-3 p-2.5 pr-4 medium:-right-6 medium:flex"
              style={delay('--d', '1.2s')}
            >
              <img
                src="/photos/grandpa-800.webp"
                alt=""
                loading="lazy"
                className="size-12 shrink-0 rounded-[14px] object-cover"
              />
              <span className="flex flex-col">
                <span className="text-small font-bold text-ink">{L.heroCards.handoffTitle}</span>
                <span className="text-[0.8125rem] text-ink2">{L.heroCards.handoffBody}</span>
              </span>
            </div>

            <div
              aria-hidden="true"
              className="cr-glass cr-float absolute bottom-0 left-3 right-14 p-4 medium:-left-4 medium:right-auto medium:w-[19rem]"
              style={delay('--d', '0.6s')}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-baseline gap-2">
                  <span className="font-bold text-ink">{L.heroCards.noteWho}</span>
                  <span className="text-small tabular-nums text-ink2">{L.heroCards.noteWhen}</span>
                </span>
                <span className="rounded-chip bg-cloud-soft px-2.5 py-1 text-chip font-semibold text-cloud">
                  {L.heroCards.noteChip}
                </span>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {L.heroCards.noteItems.map(([text, value]) => (
                  <li key={text} className="flex justify-between gap-3 text-small text-ink">
                    <span>{text}</span>
                    {value && <span className="font-bold tabular-nums">{value}</span>}
                  </li>
                ))}
              </ul>
            </div>

            <div
              aria-hidden="true"
              className="cr-glass cr-float absolute -bottom-2 right-0 w-[8.5rem] p-2 medium:-right-4 medium:bottom-6 medium:w-[11rem]"
              style={delay('--d', '1.8s')}
            >
              <WelcomeIllustration className="h-auto w-full" />
            </div>
          </div>
        </section>
      </div>

      <div className="-mx-4 medium:-mx-6">
        <Marquee />
      </div>

      <HowItWorks />
      <KindsCloud />
      <PrivacySection />
      <DigestSection />
      <Facts />
      <Faq />
      <FinalCall />

      <footer className="flex flex-col items-center gap-2 border-t border-line pt-8 text-center text-small text-ink2">
        <p>{L.footer}</p>
      </footer>
    </div>
  );
}
