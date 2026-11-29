import { useId } from 'react';
import { Cloud, EyeOff } from 'lucide-react';
import type { ConsentRequest } from '../../model';
import { strings } from '../../strings';
import { Button } from './Button';
import { RedactedText } from './RedactedText';
import { Sheet } from './Sheet';

export interface ConsentSheetProps {
  open: boolean;
  request: ConsentRequest | null;
  /** "Send with names hidden". */
  onSend: () => void;
  /** "Save as plain note" (or the plainLabel alternative). */
  onPlain: () => void;
  /** Escape / close button / backdrop: treat as "not now". */
  onClose: () => void;
  /** Override for the second button, e.g. "Cancel" in the weekly digest (10.6). */
  plainLabel?: string;
}

const s = strings.components.consent;

/**
 * F6 consent sheet: shows exactly request.redactedText (plain text, tokens highlighted), how many
 * items were hidden, the free-tier data notice and the two choices.
 */
export function ConsentSheet({
  open,
  request,
  onSend,
  onPlain,
  onClose,
  plainLabel = s.plain,
}: ConsentSheetProps) {
  const previewId = useId();
  return (
    <Sheet
      open={open && request !== null}
      onClose={onClose}
      title={s.title}
      description={s.intro[request?.feature ?? 'structure']}
      size="lg"
      footer={
        <>
          <Button icon={Cloud} onClick={onSend}>
            {s.send}
          </Button>
          <Button variant="secondary" onClick={onPlain}>
            {plainLabel}
          </Button>
        </>
      }
    >
      {request && (
        <div className="flex flex-col gap-4">
          <section aria-labelledby={previewId} className="flex flex-col gap-2">
            <h3 id={previewId} className="text-body font-bold text-ink">
              {s.previewHeading}
            </h3>
            <RedactedText text={request.redactedText} label={s.previewRegion} />
            <p className="flex items-center gap-2 text-small font-bold text-primary">
              <EyeOff size={16} aria-hidden="true" className="shrink-0" />
              <span data-testid="consent-hidden-count">{s.hidden(request.redactions)}</span>
            </p>
          </section>
          <div className="flex flex-col gap-1.5 rounded-card bg-surface2 p-4">
            <p className="text-small font-bold text-ink">
              {strings.components.privacy.freeTierHeading}
            </p>
            {strings.components.privacy.freeTier.slice(1).map((line) => (
              <p key={line} className="text-small text-ink">
                {line}
              </p>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
