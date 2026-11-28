/**
 * Small building blocks shared by the More screen sections: section card, confirm sheet,
 * link styled as a button and a polite status line.
 */
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { LucideIcon } from 'lucide-react';
import { Banner, Button, Sheet, type ButtonVariant } from '../../components';
import { cx } from '../../components/cx';
import { strings } from '../../../strings';
import type { SectionId } from './helpers';

/** Leaves room for the sticky header when the page scrolls to a section anchor. */
const ANCHOR_OFFSET = 'scroll-mt-[calc(5rem+env(safe-area-inset-top))]';

export function SettingsSection({
  id,
  title,
  icon: Icon,
  description,
  children,
}: {
  id: SectionId;
  title: string;
  icon: LucideIcon;
  description?: ReactNode;
  children?: ReactNode;
}) {
  const headingId = `more-${id}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cx(
        'flex min-w-0 flex-col gap-5 rounded-card border border-line bg-surface p-4 medium:p-6',
        ANCHOR_OFFSET,
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-chip bg-primary-soft text-primary"
        >
          <Icon size={20} />
        </span>
        <div className="flex min-w-0 flex-col gap-1 pt-1.5">
          <h2
            id={headingId}
            tabIndex={-1}
            className="text-section font-bold text-ink focus-visible:outline-offset-4"
          >
            {title}
          </h2>
          {description && <div className="text-small text-ink2">{description}</div>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Wrapper for blocks that bring their own card and heading (ModelStatusCard). */
export function AnchorBlock({ id, children }: { id: SectionId; children: ReactNode }) {
  return (
    <div id={id} className={cx('min-w-0', ANCHOR_OFFSET)}>
      {children}
    </div>
  );
}

/** A sub-heading block inside a section, separated by a hairline. */
export function SubBlock({
  title,
  headingId,
  children,
  divider = true,
}: {
  title: string;
  headingId: string;
  children: ReactNode;
  /** Hairline above the block (off for the first block in a section). */
  divider?: boolean;
}) {
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className={cx('flex min-w-0 flex-col gap-3', divider && 'border-t border-line pt-5')}
    >
      <h3 id={headingId} className="text-body font-bold text-ink">
        {title}
      </h3>
      {children}
    </div>
  );
}

const LINK_VARIANT: Record<'primary' | 'secondary', string> = {
  primary: 'bg-primary text-on-primary hover:brightness-110',
  secondary: 'border border-primary bg-surface text-primary hover:bg-primary-soft',
};

/** Navigation that looks like a button (it is a real link: right semantics, opens in new tab). */
export function LinkButton({
  to,
  icon: Icon,
  children,
  variant = 'secondary',
  className,
}: {
  to: string;
  icon?: LucideIcon;
  children: ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
}) {
  return (
    <Link
      to={to}
      className={cx(
        'inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-button px-5 py-2 text-body font-bold',
        LINK_VARIANT[variant],
        className,
      )}
    >
      {Icon && <Icon size={20} aria-hidden="true" className="shrink-0" />}
      <span>{children}</span>
    </Link>
  );
}

export interface ConfirmSheetProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  confirmVariant?: ButtonVariant;
  confirmDisabled?: boolean;
  busy?: boolean;
  /** Shown while busy (specific progress text, 10.9). */
  busyText?: string;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

/** Confirmation as an alert dialog sheet. Escape and backdrop do nothing while busy. */
export function ConfirmSheet({
  open,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  confirmVariant = 'danger',
  confirmDisabled = false,
  busy = false,
  busyText,
  error,
  onConfirm,
  onClose,
}: ConfirmSheetProps) {
  return (
    <Sheet
      open={open}
      role="alertdialog"
      title={title}
      description={description}
      hideCloseButton
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button
            variant={confirmVariant}
            loading={busy}
            disabled={confirmDisabled}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {cancelLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 pt-2">
        {children}
        {busy && busyText && (
          <p role="status" className="text-small font-bold text-ink">
            {busyText}
          </p>
        )}
        {error && (
          <Banner tone="danger" title={strings.app.more.errorTitle}>
            {error}
          </Banner>
        )}
      </div>
    </Sheet>
  );
}

/** Polite live region for short confirmations ("Code copied"); stays mounted so it is heard. */
export function StatusLine({ message, className }: { message: string; className?: string }) {
  return (
    <p role="status" className={cx('min-h-5 text-small font-bold text-primary', className)}>
      {message}
    </p>
  );
}
