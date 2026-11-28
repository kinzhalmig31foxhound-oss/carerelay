import { useEffect, useId, useState } from 'react';
import { Siren } from 'lucide-react';
import flags from '../../../../shared/safety/red-flags.json';
import { strings } from '../../strings';
import { Button } from './Button';

const BANNER: { text: string; button: string; buttonEnabledAfterSeconds: number } = flags.banner;
const s = strings.components.redFlag;

export interface RedFlagBannerProps {
  /** Matching phrases from the detector (shown as "Words noticed: ..."). */
  matched?: string[];
  /** "I understand". Enabled after the countdown (default from red-flags.json: 5 s). */
  onDismiss?: () => void;
  /** Overrides (default: shared/safety/red-flags.json banner). */
  text?: string;
  buttonLabel?: string;
  enableAfterSeconds?: number;
}

/**
 * F7 red-flag banner (6.7, 9.4): urgent styling, role=alert, does not auto-dismiss, "I understand"
 * enabled after 5 s with a visible countdown. Slides down (fade only with reduced motion).
 */
export function RedFlagBanner({
  matched = [],
  onDismiss,
  text = BANNER.text,
  buttonLabel = BANNER.button,
  enableAfterSeconds = BANNER.buttonEnabledAfterSeconds,
}: RedFlagBannerProps) {
  const headingId = useId();
  const [remaining, setRemaining] = useState(enableAfterSeconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => {
      setRemaining((r) => r - 1);
    }, 1000);
    return () => {
      clearTimeout(timer);
    };
  }, [remaining]);

  const waiting = remaining > 0;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-card border-2 border-danger bg-danger-soft p-5 text-ink shadow-[var(--shadow-floating)] animate-[cr-screen-in_240ms_var(--ease-standard)_both] motion-reduce:animate-[cr-fade-in_150ms_linear_both]"
    >
      <div role="alert" className="flex items-start gap-3">
        <Siren size={28} aria-hidden="true" className="mt-0.5 shrink-0 text-danger" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={headingId} className="text-section font-bold text-danger">
            {s.heading}
          </h2>
          <p className="text-body font-bold text-ink">{text}</p>
          {matched.length > 0 && (
            <p className="text-small text-ink">
              <span className="font-bold">{s.matched}</span> {matched.join(', ')}
            </p>
          )}
        </div>
      </div>
      {onDismiss && (
        <div className="flex flex-wrap items-center gap-3 medium:justify-end">
          {waiting && (
            <p className="text-small text-ink2" aria-hidden="true">
              {s.waitHint(remaining)}
            </p>
          )}
          <Button
            variant="danger"
            aria-disabled={waiting}
            onClick={onDismiss}
            className="w-full medium:w-auto"
          >
            {waiting ? s.countdown(buttonLabel, remaining) : buttonLabel}
          </Button>
        </div>
      )}
    </section>
  );
}
