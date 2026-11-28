import { useId, useMemo } from 'react';
import { Eye, History, ListTodo, Pencil, type LucideIcon } from 'lucide-react';
import { strings } from '../../../strings';
import { cx } from '../../components/cx';
import { parseHandoffText, type HandoffSectionKey } from './parse';

const s = strings.app.handoff;

const ICON: Record<HandoffSectionKey, LucideIcon> = { since: History, watch: Eye, todo: ListTodo };

export interface HandoffTextProps {
  /** Handoff plain text (model output or the "Made without AI" fallback). Rendered as text only. */
  text: string;
  /** Heading level of the three section headings. */
  level?: 3 | 4;
}

/**
 * F3 output: "Since last shift", "Watch for", "To do" as headings with bullet lists. When the text
 * has another shape it is shown as it is (pre-wrapped plain text). Never parsed as HTML.
 */
export function HandoffText({ text, level = 3 }: HandoffTextProps) {
  const parsed = useMemo(() => parseHandoffText(text), [text]);
  const baseId = useId();
  const Heading = level === 3 ? 'h3' : 'h4';
  if (!parsed) {
    return (
      <pre
        data-testid="handoff-plain"
        className="m-0 whitespace-pre-wrap break-words font-sans text-body text-ink"
      >
        {text}
      </pre>
    );
  }
  return (
    <div className="flex flex-col gap-4" data-testid="handoff-sections">
      {parsed.label && (
        <p className="inline-flex items-center gap-1.5 self-start rounded-chip bg-neutral-chip px-2.5 py-1 text-chip font-semibold text-neutral-chip-text">
          <Pencil size={14} aria-hidden="true" className="shrink-0" />
          {parsed.label}
        </p>
      )}
      {parsed.sections.map((section) => {
        const Icon = ICON[section.key];
        const id = `${baseId}-${section.key}`;
        return (
          <div
            key={section.key}
            role="group"
            aria-labelledby={id}
            className={cx(
              'flex flex-col gap-1.5',
              section.key === 'watch' &&
                'rounded-input border-l-4 border-accent bg-accent-soft/40 py-2 pl-3 pr-2',
            )}
          >
            <Heading id={id} className="flex items-center gap-2 text-body font-bold text-ink">
              <Icon size={18} aria-hidden="true" className="shrink-0 text-primary" />
              {s.headings[section.key]}
            </Heading>
            {section.items.length > 0 ? (
              <ul className="m-0 flex list-disc flex-col gap-1 pl-6 marker:text-ink2">
                {section.items.map((item, i) => (
                  <li key={i} className="break-words text-body text-ink">
                    {item}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pl-6 text-body text-ink2">{s.nothingNoted}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
