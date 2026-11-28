import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { strings } from '../../strings';
import { cx } from './cx';
import { focusableWithin } from './focus';

export interface SheetProps {
  open: boolean;
  /** Escape, the close button and a backdrop click call this. */
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons. Stacked full width on compact; right-aligned row from 768px (first = primary). */
  footer?: ReactNode;
  /** Element focused on open. Default: the sheet itself, so its title is announced first. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  role?: 'dialog' | 'alertdialog';
  size?: 'md' | 'lg';
  /** Hide the X button (e.g. when the footer has an explicit cancel). Escape still closes. */
  hideCloseButton?: boolean;
}

/** Open sheets, topmost last: only the topmost one handles Escape, Tab and backdrop clicks. */
const openStack: HTMLElement[] = [];
let scrollLocks = 0;
let savedOverflow = '';

function lockScroll() {
  if (scrollLocks++ === 0) {
    savedOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
}

function unlockScroll() {
  if (--scrollLocks === 0) document.body.style.overflow = savedOverflow;
}

/**
 * Accessible sheet (9.3, 9.4): bottom sheet on mobile (top radius 20, safe-area padding),
 * centred dialog from 768px. role=dialog + aria-modal, labelled by its title, focus trap,
 * Escape closes, focus returns to the opener. Slide/fade respects prefers-reduced-motion.
 */
export function Sheet(props: SheetProps) {
  if (!props.open) return null;
  return createPortal(<SheetPanel {...props} />, document.body);
}

function SheetPanel({
  onClose,
  title,
  description,
  children,
  footer,
  initialFocusRef,
  role = 'dialog',
  size = 'md',
  hideCloseButton = false,
}: SheetProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    openStack.push(panel);
    lockScroll();
    (initialFocusRef?.current ?? panel).focus();

    const isTop = () => openStack[openStack.length - 1] === panel;

    function onKeyDown(event: KeyboardEvent) {
      if (!isTop() || !panel) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusableWithin(panel);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
      } else if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (!(active instanceof Node) || !panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    function onFocusIn(event: FocusEvent) {
      if (!isTop() || !panel) return;
      if (event.target instanceof Node && !panel.contains(event.target)) panel.focus();
    }

    function onBackdropClick() {
      if (isTop()) onCloseRef.current();
    }

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    backdrop.addEventListener('click', onBackdropClick);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      backdrop.removeEventListener('click', onBackdropClick);
      const index = openStack.indexOf(panel);
      if (index >= 0) openStack.splice(index, 1);
      unlockScroll();
      if (opener?.isConnected) opener.focus();
    };
    // initialFocusRef is read once on open by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
      <div
        ref={backdropRef}
        data-testid="sheet-backdrop"
        aria-hidden="true"
        className="absolute inset-0 bg-[rgba(23,17,25,0.42)] backdrop-blur-[3px] animate-[cr-fade-in_200ms_linear_both]"
      />
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-[92dvh] w-full flex-col bg-surface text-ink shadow-sheet',
          'rounded-t-sheet md:max-h-[85dvh] md:rounded-sheet',
          'pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]',
          'animate-[cr-rise_380ms_var(--ease-spring)_both] motion-reduce:animate-[cr-fade-in_150ms_linear_both]',
          'focus-visible:outline-offset-[-3px]',
          size === 'lg' ? 'md:max-w-2xl' : 'md:max-w-lg',
        )}
      >
        <div
          className="mx-auto mt-3 h-1.5 w-11 shrink-0 rounded-chip bg-line md:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start justify-between gap-3 px-5 pt-3 pb-2 md:px-6 md:pt-5">
          <div className="min-w-0 pt-2">
            <h2 id={titleId} className="text-section font-bold text-ink">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-small text-ink2">
                {description}
              </p>
            )}
          </div>
          {!hideCloseButton && (
            <button
              type="button"
              onClick={() => {
                onCloseRef.current();
              }}
              aria-label={strings.components.close}
              className="cr-touch -mr-2 inline-flex shrink-0 items-center justify-center rounded-chip text-ink2 hover:bg-surface2 hover:text-ink"
            >
              <X size={22} aria-hidden="true" />
            </button>
          )}
        </div>
        <div
          className={cx(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 md:px-6',
            footer ? 'pb-4' : 'pb-[max(1.25rem,env(safe-area-inset-bottom))]',
          )}
        >
          {children}
        </div>
        {footer && (
          <div className="flex flex-col gap-3 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-12px_24px_-18px_rgba(34,23,38,0.35)] *:w-full md:flex-row-reverse md:justify-start md:px-6 md:pb-5 md:*:w-auto">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
