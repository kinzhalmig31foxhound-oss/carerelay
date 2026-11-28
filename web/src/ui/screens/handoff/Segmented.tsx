import { useId } from 'react';
import { Check } from 'lucide-react';
import { cx } from '../../components/cx';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string | number> {
  legend: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Grid columns for the segments (Tailwind class). */
  columns: string;
  className?: string;
}

/**
 * Segmented control (10.5 window selector, 10.6 week picker): native radio buttons in a fieldset,
 * so arrow keys, labels and screen readers work without extra code. Each segment is >= 44px tall;
 * the selected one is filled and shows a check mark (never colour only). Labels may wrap at 320px.
 */
export function Segmented<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  columns,
  className,
}: SegmentedProps<T>) {
  const name = useId();
  return (
    <fieldset className={cx('m-0 min-w-0 border-0 p-0', className)}>
      <legend className="mb-2 p-0 text-small font-semibold text-ink2">{legend}</legend>
      <div className={cx('grid gap-1 rounded-button bg-surface2 p-1', columns)}>
        {options.map((o) => {
          const checked = o.value === value;
          return (
            <label
              key={String(o.value)}
              className={cx(
                'relative flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-input px-2 py-1.5 text-center text-small font-semibold leading-tight',
                'transition-colors duration-150 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary',
                checked ? 'bg-primary text-on-primary' : 'text-ink hover:bg-surface',
              )}
            >
              <input
                type="radio"
                name={name}
                value={String(o.value)}
                checked={checked}
                onChange={() => {
                  onChange(o.value);
                }}
                className="sr-only"
              />
              {checked && <Check size={16} aria-hidden="true" className="shrink-0" />}
              <span>{o.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
