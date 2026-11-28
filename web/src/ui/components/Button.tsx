import type { ComponentPropsWithRef, MouseEvent, ReactNode } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner instead of the label; the width stays the same (9.4). */
  loading?: boolean;
  fullWidth?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
}

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-on-primary shadow-[var(--shadow-press)] hover:brightness-110',
  secondary: 'border border-primary bg-transparent text-primary hover:bg-primary-soft',
  ghost: 'bg-transparent text-primary hover:bg-primary-soft',
  danger: 'border border-danger bg-danger-soft text-danger hover:brightness-95',
};

/**
 * Button (9.3/9.4): pill shape, >= 44px touch target, press scale 0.98 for 90 ms, disabled at
 * 40% opacity. While loading it stays focusable (aria-disabled) and ignores clicks.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  icon: Icon,
  type = 'button',
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  const inactive = loading || rest['aria-disabled'] === true || rest['aria-disabled'] === 'true';
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (inactive) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }
  return (
    <button
      type={type}
      {...rest}
      aria-busy={loading || undefined}
      aria-disabled={inactive || undefined}
      onClick={handleClick}
      className={cx(
        'relative inline-flex min-h-11 min-w-11 select-none items-center justify-center gap-2 rounded-button font-bold tracking-[-0.005em]',
        'transition-[transform,filter,background-color,box-shadow] duration-[90ms] ease-out active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:active:scale-100',
        'aria-disabled:cursor-not-allowed aria-disabled:active:scale-100',
        !loading && 'aria-disabled:opacity-40',
        size === 'md' ? 'min-h-12 px-6 py-2.5 text-body' : 'px-4 py-1.5 text-small',
        fullWidth && 'w-full',
        VARIANT[variant],
        className,
      )}
    >
      <span className={cx('inline-flex items-center justify-center gap-2', loading && 'opacity-0')}>
        {Icon && <Icon size={size === 'md' ? 20 : 18} aria-hidden="true" className="shrink-0" />}
        <span>{children}</span>
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <LoaderCircle size={22} className="animate-spin motion-reduce:animate-none" />
        </span>
      )}
    </button>
  );
}
