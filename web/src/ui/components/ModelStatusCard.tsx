import { useId } from 'react';
import {
  Ban,
  CircleCheck,
  Download,
  LoaderCircle,
  Lock,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { OnDeviceStatus, PrivacyMode } from '../../model';
import { strings } from '../../strings';
import { Button } from './Button';
import { cx } from './cx';

const s = strings.components.model;

export interface ModelStatusCardProps {
  status: OnDeviceStatus;
  /** Must be called from the click handler (the download API needs a user gesture). */
  onDownload: () => void;
  privacyMode: PrivacyMode;
  /** Heading level for the card title (default 2). */
  headingLevel?: 2 | 3;
}

const STATE: Record<OnDeviceStatus['state'], { Icon: LucideIcon; tone: string }> = {
  available: { Icon: CircleCheck, tone: 'bg-primary-soft text-primary' },
  downloadable: { Icon: Download, tone: 'bg-cloud-soft text-cloud' },
  downloading: { Icon: LoaderCircle, tone: 'bg-cloud-soft text-cloud' },
  unavailable: { Icon: Ban, tone: 'bg-neutral-chip text-neutral-chip-text' },
};

/** Screen-reader milestones only (9.4): 25 / 50 / 75 / 100 %. */
function milestone(progress: number): number {
  return Math.floor(progress / 25) * 25;
}

/** F8 on-device AI status card: Available / Downloadable / Downloading n% / Unavailable. */
export function ModelStatusCard({
  status,
  onDownload,
  privacyMode,
  headingLevel = 2,
}: ModelStatusCardProps) {
  const headingId = useId();
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const { Icon, tone } = STATE[status.state];
  const progress = Math.max(0, Math.min(100, Math.round(status.progress ?? 0)));
  // The live text only changes at a milestone, so screen readers hear 25/50/75/100 % only.
  const announced = status.state === 'downloading' ? milestone(progress) : 0;

  const meanwhile = privacyMode === 'private' ? s.meanwhilePrivate : s.meanwhileSmart;

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4 medium:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Heading id={headingId} className="flex items-center gap-2 text-section font-bold text-ink">
          <Lock size={20} aria-hidden="true" className="shrink-0 text-primary" />
          {s.title}
        </Heading>
        <span
          data-testid="model-state"
          className={cx(
            'inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-chip font-semibold',
            tone,
          )}
        >
          <Icon
            size={14}
            aria-hidden="true"
            className={cx(
              'shrink-0',
              status.state === 'downloading' && 'animate-spin motion-reduce:animate-none',
            )}
          />
          {s.status[status.state]}
        </span>
      </div>

      {status.state === 'available' && <p className="text-body text-ink">{s.available}</p>}

      {status.state === 'downloadable' && (
        <>
          <p className="text-body text-ink">{s.downloadable}</p>
          <p className="flex items-start gap-2 rounded-input bg-accent-soft p-3 text-small text-ink">
            <Wifi size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent" />
            <span>
              {s.sizeWarning} {meanwhile}
            </span>
          </p>
          <div>
            <Button icon={Download} onClick={onDownload} className="w-full medium:w-auto">
              {s.download}
            </Button>
          </div>
        </>
      )}

      {status.state === 'downloading' && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3 text-small">
            <span className="font-bold text-ink" aria-hidden="true">
              {s.downloading(progress)}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={s.progressLabel}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            aria-valuetext={`${progress}%`}
            className="h-3 w-full overflow-hidden rounded-chip bg-surface2 outline outline-1 outline-line"
          >
            <div
              className="h-full rounded-chip bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-small text-ink2">{meanwhile}</p>
          <p className="sr-only" aria-live="polite" data-testid="model-announcement">
            {announced > 0 ? s.announce(announced) : ''}
          </p>
        </div>
      )}

      {status.state === 'unavailable' && (
        <>
          <p className="text-body text-ink">{s.unavailable}</p>
          {status.reason && (
            <p className="text-small text-ink2">
              <span className="font-bold">{s.reason}</span> {status.reason}
            </p>
          )}
        </>
      )}
    </section>
  );
}
