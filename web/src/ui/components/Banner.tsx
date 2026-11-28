import type { ReactNode } from 'react';
import {
  CircleCheck,
  CloudOff,
  FlaskConical,
  Info,
  TriangleExclamationPoint,
  X,
  type LucideIcon,
} from 'lucide-react';
import { strings } from '../../strings';
import { cx } from './cx';

export type BannerTone = 'info' | 'warning' | 'danger' | 'offline' | 'success' | 'demo';

export interface BannerProps {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Extra action(s), e.g. a Button. */
  action?: ReactNode;
  onDismiss?: () => void;
  /** Default: "alert" for danger, "status" for offline, none otherwise. */
  role?: 'alert' | 'status' | 'note';
  icon?: LucideIcon;
  className?: string;
}

const TONE: Record<BannerTone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: 'bg-cloud-soft text-ink', icon: 'text-cloud', Icon: Info },
  warning: { box: 'bg-accent-soft text-ink', icon: 'text-accent', Icon: TriangleExclamationPoint },
  danger: {
    box: 'border-2 border-danger bg-danger-soft text-ink',
    icon: 'text-danger',
    Icon: TriangleExclamationPoint,
  },
  offline: {
    box: 'bg-neutral-chip text-neutral-chip-text',
    icon: 'text-neutral-chip-text',
    Icon: CloudOff,
  },
  success: { box: 'bg-primary-soft text-ink', icon: 'text-primary', Icon: CircleCheck },
  demo: { box: 'bg-accent-soft text-ink', icon: 'text-accent', Icon: FlaskConical },
};

/** Inline banner: icon + text, never colour only. */
export function Banner({
  tone = 'info',
  title,
  children,
  action,
  onDismiss,
  role,
  icon,
  className,
}: BannerProps) {
  const t = TONE[tone];
  const Icon = icon ?? t.Icon;
  const liveRole =
    role ?? (tone === 'danger' ? 'alert' : tone === 'offline' ? 'status' : undefined);
  return (
    <div
      role={liveRole}
      className={cx('flex items-start gap-3 rounded-[20px] px-4 py-3 text-body', t.box, className)}
    >
      <Icon size={22} aria-hidden="true" className={cx('mt-0.5 shrink-0', t.icon)} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className="break-words">{children}</div>}
        {action && <div className="flex flex-wrap gap-2">{action}</div>}
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={strings.components.dismiss}
          className="cr-touch -my-2 -mr-2 inline-flex shrink-0 items-center justify-center rounded-chip hover:bg-surface2"
        >
          <X size={20} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** F2: "Offline — changes will sync". */
export function OfflineBanner({ className }: { className?: string }) {
  return (
    <Banner tone="offline" className={className}>
      {strings.components.offline}
    </Banner>
  );
}

/** F5: "Demo data is fictional." */
export function DemoBanner({ className, action }: { className?: string; action?: ReactNode }) {
  return (
    <Banner tone="demo" role="note" className={className} action={action}>
      {strings.components.demo}
    </Banner>
  );
}

/** Persistent footer on AI outputs (MASTER_GUIDE 4: not medical advice). */
export function Disclaimer({ className }: { className?: string }) {
  return (
    <p className={cx('flex items-start gap-2 text-small text-ink2', className)}>
      <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
      <span>{strings.components.disclaimer}</span>
    </p>
  );
}
