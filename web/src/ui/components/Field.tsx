import { useId, type ComponentPropsWithRef, type FocusEvent, type ReactNode } from 'react';
import { CircleExclamationPoint } from 'lucide-react';
import { cx } from './cx';
import { revealOnFocus } from './focus';

interface FieldFrameProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Shows "n / max" under the field when set. */
  count?: { value: number; max: number };
  /** Visually hide the label (still announced). */
  hideLabel?: boolean;
}

const CONTROL =
  'w-full rounded-input border border-line bg-surface px-4 py-3 text-body text-ink placeholder:text-ink2 transition-colors ' +
  'hover:border-ink2 focus:border-primary aria-invalid:border-2 aria-invalid:border-danger';

function useFieldIds(id: string | undefined) {
  const auto = useId();
  const base = id ?? auto;
  return { id: base, hintId: `${base}-hint`, errorId: `${base}-error`, countId: `${base}-count` };
}

function describedBy(pairs: [unknown, string][]): string | undefined {
  const list = pairs.filter(([shown]) => Boolean(shown)).map(([, id]) => id);
  return list.length ? list.join(' ') : undefined;
}

function Frame({
  id,
  hintId,
  errorId,
  countId,
  label,
  hint,
  error,
  count,
  hideLabel,
  children,
}: FieldFrameProps & {
  id: string;
  hintId: string;
  errorId: string;
  countId: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className={cx('text-small font-bold text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-small text-ink2">
          {hint}
        </p>
      )}
      {children}
      {(error || count) && (
        <div className="flex items-start justify-between gap-3">
          {error ? (
            <p id={errorId} className="flex items-start gap-1.5 text-small font-bold text-danger">
              <CircleExclamationPoint size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </p>
          ) : (
            <span />
          )}
          {count && (
            <p
              id={countId}
              className={cx(
                'shrink-0 text-small tabular-nums',
                count.value > count.max ? 'font-bold text-danger' : 'text-ink2',
              )}
            >
              {count.value} / {count.max}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function onFocusReveal<T extends HTMLElement>(
  handler: ((e: FocusEvent<T>) => void) | undefined,
): (e: FocusEvent<T>) => void {
  return (e) => {
    revealOnFocus(e.currentTarget);
    handler?.(e);
  };
}

export type TextFieldProps = FieldFrameProps & Omit<ComponentPropsWithRef<'input'>, 'children'>;

export function TextField({
  label,
  hint,
  error,
  count,
  hideLabel,
  id,
  className,
  onFocus,
  ...rest
}: TextFieldProps) {
  const ids = useFieldIds(id);
  return (
    <Frame {...ids} label={label} hint={hint} error={error} count={count} hideLabel={hideLabel}>
      <input
        id={ids.id}
        type="text"
        {...rest}
        onFocus={onFocusReveal(onFocus)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy([
          [hint, ids.hintId],
          [error, ids.errorId],
          [count, ids.countId],
        ])}
        className={cx(CONTROL, 'min-h-11', className)}
      />
    </Frame>
  );
}

export type TextAreaFieldProps = FieldFrameProps &
  Omit<ComponentPropsWithRef<'textarea'>, 'children'>;

export function TextAreaField({
  label,
  hint,
  error,
  count,
  hideLabel,
  id,
  className,
  onFocus,
  ...rest
}: TextAreaFieldProps) {
  const ids = useFieldIds(id);
  return (
    <Frame {...ids} label={label} hint={hint} error={error} count={count} hideLabel={hideLabel}>
      <textarea
        id={ids.id}
        rows={3}
        {...rest}
        onFocus={onFocusReveal(onFocus)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy([
          [hint, ids.hintId],
          [error, ids.errorId],
          [count, ids.countId],
        ])}
        className={cx(CONTROL, 'min-h-24 resize-y', className)}
      />
    </Frame>
  );
}

export type SelectFieldProps = FieldFrameProps &
  ComponentPropsWithRef<'select'> & { children: ReactNode };

export function SelectField({
  label,
  hint,
  error,
  hideLabel,
  id,
  className,
  children,
  ...rest
}: SelectFieldProps) {
  const ids = useFieldIds(id);
  return (
    <Frame {...ids} label={label} hint={hint} error={error} hideLabel={hideLabel}>
      <select
        id={ids.id}
        {...rest}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy([
          [hint, ids.hintId],
          [error, ids.errorId],
        ])}
        className={cx(CONTROL, 'min-h-11 cursor-pointer', className)}
      >
        {children}
      </select>
    </Frame>
  );
}
