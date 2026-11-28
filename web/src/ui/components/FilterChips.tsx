import { Check, LayoutList, ListTodo } from 'lucide-react';
import { strings } from '../../strings';
import { cx } from './cx';
import { ENTRY_FILTERS, type EntryFilter } from './filters';
import { KIND_ICON } from './kinds';

export interface FilterChipsProps {
  value: EntryFilter;
  onChange: (filter: EntryFilter) => void;
  className?: string;
}

function iconFor(filter: EntryFilter) {
  if (filter === 'all') return LayoutList;
  if (filter === 'followups') return ListTodo;
  return KIND_ICON[filter];
}

/**
 * Timeline filter chips (F2, 10.4): a labelled group of toggle buttons (aria-pressed), one active.
 * Selected chip shows a check mark + filled style (never colour only). Scrolls horizontally on
 * compact widths, wraps from 600px.
 */
export function FilterChips({ value, onChange, className }: FilterChipsProps) {
  return (
    <div
      role="group"
      aria-label={strings.components.filters.label}
      className={cx(
        '-mx-1 flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden medium:flex-wrap medium:overflow-visible',
        className,
      )}
    >
      {ENTRY_FILTERS.map((filter) => {
        const pressed = filter === value;
        const Icon = pressed ? Check : iconFor(filter);
        return (
          <button
            key={filter}
            type="button"
            aria-pressed={pressed}
            data-filter={filter}
            onClick={() => {
              onChange(filter);
            }}
            className={cx(
              'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-chip border px-4 text-small font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-200 active:scale-[0.97]',
              pressed
                ? 'border-primary bg-primary text-on-primary shadow-[var(--shadow-press)]'
                : 'border-line/70 bg-surface/80 text-ink backdrop-blur-md hover:bg-primary-soft',
            )}
          >
            <Icon size={16} aria-hidden="true" className="shrink-0" />
            {strings.components.filters[filter]}
          </button>
        );
      })}
    </div>
  );
}
