import {
  Cloud,
  CloudOff,
  CloudUpload,
  FlaskConical,
  Lock,
  Pencil,
  type LucideIcon,
} from 'lucide-react';
import type { Source } from '../../model';
import { strings } from '../../strings';
import { cx } from './cx';

/** Entry/handoff source plus transient states: offline, waiting to sync, organizing (in progress). */
export type ChipSource = Source | 'offline' | 'syncing' | 'organizing';

export interface SourceChipProps {
  source: ChipSource;
  /** When set, the chip is a button that opens the privacy sheet (F6). */
  onClick?: () => void;
  className?: string;
}

const VARIANT: Record<Exclude<ChipSource, 'organizing'>, { Icon: LucideIcon; tone: string }> = {
  on_device: { Icon: Lock, tone: 'bg-primary-soft text-primary' },
  cloud: { Icon: Cloud, tone: 'bg-cloud-soft text-cloud' },
  none: { Icon: Pencil, tone: 'bg-neutral-chip text-neutral-chip-text' },
  seed: { Icon: FlaskConical, tone: 'bg-neutral-chip text-neutral-chip-text' },
  offline: { Icon: CloudOff, tone: 'bg-neutral-chip text-neutral-chip-text' },
  syncing: { Icon: CloudUpload, tone: 'bg-neutral-chip text-neutral-chip-text' },
};

function sourceChipText(source: ChipSource): string {
  return strings.components.source[source];
}

function Dots() {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true" data-testid="chip-dots">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 rounded-chip bg-current animate-pulse motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  );
}

/** F6 source chip: always icon + text, never colour only. */
export function SourceChip({ source, onClick, className }: SourceChipProps) {
  const text = sourceChipText(source);
  const v = source === 'organizing' ? null : VARIANT[source];
  const chip = (
    <span
      data-source={source}
      className={cx(
        'inline-flex min-h-7 items-center gap-1.5 whitespace-nowrap rounded-chip px-2.5 py-1 text-chip font-semibold',
        'transition-colors duration-200',
        v ? v.tone : 'bg-neutral-chip text-neutral-chip-text',
        !onClick && className,
      )}
    >
      {v ? <v.Icon size={14} aria-hidden="true" className="shrink-0" /> : <Dots />}
      <span>{text}</span>
    </span>
  );
  if (!onClick) return chip;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={strings.components.source.buttonLabel(text)}
      className={cx(
        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-chip hover:brightness-95',
        className,
      )}
    >
      {chip}
    </button>
  );
}

/** 10.2 composer AI mode chip: "Private AI on this device" / "Cloud, names hidden" / "No AI". */
export function AiModeChip({
  mode,
  className,
}: {
  mode: 'on_device' | 'cloud' | 'none';
  className?: string;
}) {
  const v = VARIANT[mode];
  return (
    <span
      className={cx(
        'inline-flex min-h-7 items-center gap-1.5 rounded-chip px-2.5 py-1 text-chip font-semibold',
        v.tone,
        className,
      )}
    >
      <v.Icon size={14} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">{strings.components.aiMode.label}: </span>
      <span>{strings.components.aiMode[mode]}</span>
    </span>
  );
}
