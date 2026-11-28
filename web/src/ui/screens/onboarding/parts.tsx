import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, LoaderCircle, RotateCw } from 'lucide-react';
import { Banner, Button } from '../../components';
import { cx } from '../../components/cx';

/** Text-style link with a 44px target (Join with a code, Back). */
export const LINK_CLASS =
  'cr-touch inline-flex items-center gap-2 rounded-button px-2 font-bold text-primary ' +
  'underline decoration-2 underline-offset-4 hover:decoration-primary hover:no-underline';

/** "Back" link at the top of a full-screen page. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className={cx(LINK_CLASS, '-ml-2 no-underline hover:underline')}>
      <ArrowLeft size={20} aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

/**
 * Polite live region that always exists (so changes are announced), with a spinner while busy.
 * Text only: never markup from data.
 */
export function StatusLine({ text, className }: { text: string; className?: string }) {
  return (
    <p
      role="status"
      className={cx('flex min-h-6 items-center gap-2 text-small text-ink2', className)}
    >
      {text && (
        <>
          <LoaderCircle
            size={18}
            aria-hidden="true"
            className="shrink-0 animate-spin text-primary motion-reduce:animate-none"
          />
          <span>{text}</span>
        </>
      )}
    </p>
  );
}

/** Firebase / sign-in could not start: calm message plus one action (reload). */
export function StartErrorBanner({
  title,
  message,
  retryLabel,
}: {
  title: string;
  message: string;
  retryLabel: string;
}) {
  return (
    <Banner
      tone="danger"
      title={title}
      action={
        <Button
          variant="secondary"
          size="sm"
          icon={RotateCw}
          onClick={() => {
            window.location.reload();
          }}
        >
          {retryLabel}
        </Button>
      }
    >
      {message}
    </Banner>
  );
}

/** Centred column for the full-screen pages; vertically centred on tall screens. */
export function PageColumn({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6">{children}</div>;
}
