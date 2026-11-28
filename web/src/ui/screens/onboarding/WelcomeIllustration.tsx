import { useSyncExternalStore } from 'react';

/** The thread every note travels along: from one family member, through the next, to the last. */
const THREAD = 'M 22 150 C 74 150, 92 62, 160 62 S 246 146, 298 118';

/** Fictional family (same personas as the demo circle). */
const PEOPLE = [
  { x: 46, y: 147, initial: 'M', fill: 'fill-primary-soft', ink: 'fill-primary', delay: 0.55 },
  { x: 160, y: 62, initial: 'L', fill: 'fill-accent-soft', ink: 'fill-accent', delay: 0.95 },
  { x: 276, y: 127, initial: 'R', fill: 'fill-cloud-soft', ink: 'fill-cloud', delay: 1.35 },
] as const;

const REDUCED = '(prefers-reduced-motion: reduce)';

function subscribe(onChange: () => void) {
  if (typeof window === 'undefined' || !('matchMedia' in window)) return () => undefined;
  const query = window.matchMedia(REDUCED);
  query.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
  };
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && 'matchMedia' in window
    ? window.matchMedia(REDUCED).matches
    : true;
}

/**
 * 10.1 welcome illustration, "the relay": a thread draws itself, three family members appear on
 * it, and one marigold care note travels from the first to the last - once, then rests.
 * Colours come from the theme tokens (dark mode follows). With reduced motion the finished
 * picture is shown without movement. Decorative only: hidden from assistive technology.
 */
export function WelcomeIllustration({ className }: { className?: string }) {
  const reduced = useSyncExternalStore(subscribe, prefersReducedMotion, () => true);
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      focusable="false"
      data-testid="welcome-illustration"
      className={['cr-hero-anim overflow-visible', className].filter(Boolean).join(' ')}
    >
      {/* soft resting thread */}
      <path d={THREAD} fill="none" className="stroke-line" strokeWidth={10} strokeLinecap="round" />
      {/* the thread drawing itself */}
      <path
        d={THREAD}
        fill="none"
        className="cr-hero-path stroke-primary"
        strokeWidth={3}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray="1"
        strokeDashoffset={reduced ? 0 : 1}
        style={
          reduced ? undefined : { animation: 'cr-draw 1400ms var(--ease-standard) 150ms forwards' }
        }
      />

      {PEOPLE.map((p) => (
        <g
          key={p.initial}
          style={{
            transformBox: 'fill-box',
            transformOrigin: 'center',
            animation: reduced ? undefined : `cr-pop 520ms var(--ease-spring) ${p.delay}s both`,
          }}
        >
          <circle cx={p.x} cy={p.y} r={23} className="fill-bg" />
          <circle cx={p.x} cy={p.y} r={19} className={p.fill} />
          <circle
            cx={p.x}
            cy={p.y}
            r={19}
            fill="none"
            className="stroke-primary"
            strokeWidth={2}
            strokeOpacity={0.35}
          />
          <text
            x={p.x}
            y={p.y}
            dy="0.35em"
            textAnchor="middle"
            className={p.ink}
            style={{ font: '760 17px var(--font-sans)' }}
          >
            {p.initial}
          </text>
        </g>
      ))}

      {/* the care note (baton): travels the thread once, then rests beside the last person */}
      <g className="cr-hero-baton">
        <g transform={reduced ? 'translate(298 118)' : undefined} opacity={reduced ? 1 : 0}>
          {!reduced && (
            <animate attributeName="opacity" to="1" begin="1.5s" dur="0.25s" fill="freeze" />
          )}
          <rect
            x={-15}
            y={-11}
            width={30}
            height={22}
            rx={6}
            className="fill-highlight"
            style={{ filter: 'drop-shadow(0 4px 8px rgba(34,23,38,.25))' }}
          />
          <path
            d="M -8 -3 H 8 M -8 3 H 3"
            className="stroke-ink"
            strokeOpacity={0.55}
            strokeWidth={2}
            strokeLinecap="round"
          />
          {!reduced && (
            <animateMotion
              dur="2.6s"
              begin="1.5s"
              fill="freeze"
              path={THREAD}
              keyPoints="0;1"
              keyTimes="0;1"
              calcMode="spline"
              keySplines="0.45 0 0.2 1"
            />
          )}
        </g>
      </g>
    </svg>
  );
}
