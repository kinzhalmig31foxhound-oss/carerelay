import { useState, type RefObject } from 'react';
import { ArrowRight, Eye, Lock, ShieldCheck, type LucideIcon } from 'lucide-react';
import { strings } from '../../../strings';
import { Button } from '../../components';
import { cx } from '../../components/cx';
import { PrivacyNotesSheet } from './PrivacyNotesSheet';
import { LINK_CLASS } from './parts';

const t = strings.app.onboarding.privacy;

const ROWS: { key: string; Icon: LucideIcon; tone: string; title: string; body: string }[] = [
  { key: 'device', Icon: Lock, tone: 'bg-primary-soft text-primary', ...t.rows.onDevice },
  { key: 'hidden', Icon: ShieldCheck, tone: 'bg-cloud-soft text-cloud', ...t.rows.namesHidden },
  { key: 'labels', Icon: Eye, tone: 'bg-accent-soft text-accent', ...t.rows.labels },
];

export interface PrivacyStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  onContinue: () => void;
}

/** 10.1 step 2: how privacy works (diagram card) + full privacy notes sheet. */
export function PrivacyStep({ headingRef, onContinue }: PrivacyStepProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <img
        src="/photos/nani-phone-800.webp"
        alt=""
        decoding="async"
        className="h-44 w-full rounded-[28px] object-cover object-[50%_22%] shadow-[var(--shadow-floating)] medium:h-56"
      />
      <div className="flex flex-col gap-2">
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="text-title font-bold text-ink focus-visible:outline-offset-4"
        >
          {t.title}
        </h2>
        <p className="text-body text-ink2">{t.intro}</p>
      </div>

      <ul className="cr-panel flex flex-col">
        {ROWS.map(({ key, Icon, tone, title, body }, i) => (
          <li key={key} className={cx('relative flex gap-4', i < ROWS.length - 1 && 'pb-6')}>
            {i < ROWS.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute top-12 bottom-0 left-[23px] border-l-2 border-dotted border-line"
              />
            )}
            <span
              aria-hidden="true"
              className={cx(
                'inline-flex size-12 shrink-0 items-center justify-center rounded-chip',
                tone,
              )}
            >
              <Icon size={24} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5 pt-1">
              <p className="text-body font-bold text-ink">{title}</p>
              <p className="text-body text-ink2">{body}</p>
            </div>
          </li>
        ))}
      </ul>

      <button
        type="button"
        aria-haspopup="dialog"
        className={cx(LINK_CLASS, '-ml-2 self-start text-left')}
        onClick={() => {
          setNotesOpen(true);
        }}
      >
        {t.readMore}
      </button>

      <Button fullWidth className="medium:w-auto medium:self-end" onClick={onContinue}>
        <span className="inline-flex items-center gap-2">
          {strings.app.onboarding.continue}
          <ArrowRight size={20} aria-hidden="true" />
        </span>
      </Button>

      <PrivacyNotesSheet
        open={notesOpen}
        onClose={() => {
          setNotesOpen(false);
        }}
      />
    </div>
  );
}
