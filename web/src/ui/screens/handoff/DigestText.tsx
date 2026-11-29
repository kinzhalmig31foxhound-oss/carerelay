import { useId } from 'react';
import { CloudOff, FileText, MessageCircleQuestion, TrendingUp } from 'lucide-react';
import { strings } from '../../../strings';
import { cx } from '../../components/cx';
import { CopyButton } from './CopyButton';
import { questionsText } from './format';

const s = strings.app.digest;

export interface DigestTextProps {
  summary: string;
  patterns: readonly string[];
  doctorQuestions: readonly string[];
  /** Heading level of the section headings. */
  level?: 3 | 4;
}

/**
 * F9 output (10.6): Summary paragraph, "Patterns" bullets, "Questions for the doctor" numbered list
 * with "Copy questions" (copies only the questions). Text only, never parsed as HTML.
 */
export function DigestText({ summary, patterns, doctorQuestions, level = 3 }: DigestTextProps) {
  const id = useId();
  const Heading = level === 3 ? 'h3' : 'h4';
  const headingClass = 'flex items-center gap-2 text-body font-bold text-ink';
  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-labelledby={`${id}-summary`} className="flex flex-col gap-1.5">
        <Heading id={`${id}-summary`} className={headingClass}>
          <FileText size={18} aria-hidden="true" className="shrink-0 text-primary" />
          {s.summary}
        </Heading>
        <p className="whitespace-pre-line break-words text-body text-ink">{summary}</p>
      </div>
      {patterns.length > 0 && (
        <div role="group" aria-labelledby={`${id}-patterns`} className="flex flex-col gap-1.5">
          <Heading id={`${id}-patterns`} className={headingClass}>
            <TrendingUp size={18} aria-hidden="true" className="shrink-0 text-primary" />
            {s.patterns}
          </Heading>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-6 marker:text-ink2">
            {patterns.map((p, i) => (
              <li key={i} className="break-words text-body text-ink">
                {p}
              </li>
            ))}
          </ul>
        </div>
      )}
      {doctorQuestions.length > 0 && (
        <div
          role="group"
          aria-labelledby={`${id}-questions`}
          className="flex flex-col gap-2 rounded-input bg-surface2 p-3 medium:p-4"
        >
          <Heading id={`${id}-questions`} className={headingClass}>
            <MessageCircleQuestion size={18} aria-hidden="true" className="shrink-0 text-primary" />
            {s.questions}
          </Heading>
          <ol className="m-0 flex list-decimal flex-col gap-1.5 pl-6 marker:font-bold marker:text-ink2">
            {doctorQuestions.map((q, i) => (
              <li key={i} className="break-words text-body text-ink">
                {q}
              </li>
            ))}
          </ol>
          <CopyButton
            text={questionsText(doctorQuestions)}
            label={s.copyQuestions}
            failText={s.copyFailed}
            className="self-stretch medium:self-start"
          />
        </div>
      )}
    </div>
  );
}

/** "Partial (48 hours)" badge (6.2 F9; renamed from "Partial (offline)" on 30 Nov): icon + text, never colour only. */
export function PartialBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-chip bg-accent-soft px-2.5 py-1 text-chip font-semibold text-ink',
        className,
      )}
    >
      <CloudOff size={14} aria-hidden="true" className="shrink-0" />
      {s.partial}
    </span>
  );
}
