import { useId } from 'react';
import { BookOpen, Cpu } from 'lucide-react';
import type { Source } from '../../model';
import { strings } from '../../strings';
import { Button } from './Button';
import { Sheet } from './Sheet';
import { SourceChip } from './SourceChip';
import { RedactedText } from './RedactedText';

export interface PrivacySheetProps {
  open: boolean;
  source: Source;
  /** Cloud only: the exact redacted text that was sent (kept in memory for the session). */
  sentText?: string;
  modelVersion: string;
  onClose: () => void;
  onOpenLedger: () => void;
}

const s = strings.components.privacy;

/** F6 privacy sheet: where it ran, exactly what was sent, free-tier data notice, ledger link. */
export function PrivacySheet({
  open,
  source,
  sentText,
  modelVersion,
  onClose,
  onOpenLedger,
}: PrivacySheetProps) {
  const sentId = useId();
  const freeTierId = useId();
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={s.title}
      footer={
        <>
          <Button onClick={onClose}>{s.done}</Button>
          <Button variant="secondary" icon={BookOpen} onClick={onOpenLedger}>
            {s.ledger}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div>
            <SourceChip source={source} />
          </div>
          <p className="text-body text-ink">{s.where[source]}</p>
          {modelVersion && (
            <p className="flex items-center gap-2 text-small text-ink2">
              <Cpu size={16} aria-hidden="true" className="shrink-0" />
              <span>
                {s.model}: <span className="font-mono text-ink break-all">{modelVersion}</span>
              </span>
            </p>
          )}
        </div>

        {source === 'cloud' && (
          <section aria-labelledby={sentId} className="flex flex-col gap-2">
            <h3 id={sentId} className="text-body font-bold text-ink">
              {s.sentHeading}
            </h3>
            {sentText ? (
              <RedactedText text={sentText} label={s.sentRegion} />
            ) : (
              <p className="text-small text-ink2">{s.sentUnavailable}</p>
            )}
          </section>
        )}

        <section
          aria-labelledby={freeTierId}
          className="flex flex-col gap-2 rounded-card bg-surface2 p-4"
        >
          <h3 id={freeTierId} className="text-body font-bold text-ink">
            {s.freeTierHeading}
          </h3>
          {s.freeTier.map((line) => (
            <p key={line} className="text-small text-ink">
              {line}
            </p>
          ))}
        </section>
      </div>
    </Sheet>
  );
}
