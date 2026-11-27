import { splitRedactionTokens } from './redaction-tokens';

export interface RedactedTextProps {
  /** Text exactly as sent to (or about to be sent to) the cloud. Rendered as plain text only. */
  text: string;
  /** Accessible name of the scrollable region. */
  label: string;
}

/**
 * Scrollable monospace block for redacted text (10.6). Redaction tokens such as [PERSON_1] are
 * highlighted in primarySoft. Everything is a React text node: no HTML is ever parsed.
 */
export function RedactedText({ text, label }: RedactedTextProps) {
  return (
    <pre
      role="region"
      aria-label={label}
      // Scrollable region must be reachable and scrollable by keyboard (WCAG 2.1.1).
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-input border border-line bg-surface2 p-3 font-mono text-small text-ink"
    >
      {splitRedactionTokens(text).map((part, i) =>
        part.token ? (
          <mark key={i} className="rounded-sm bg-primary-soft px-0.5 font-bold text-primary">
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </pre>
  );
}
