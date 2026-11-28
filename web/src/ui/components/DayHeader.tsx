import { strings } from '../../strings';
import { cx } from './cx';

export interface DayHeaderProps {
  /** "Today" / "Yesterday" / "Mon 23 Nov" (see groupByDay). */
  label: string;
  count?: number;
  id?: string;
  /** Heading level (default 2: screens own the single h1). */
  level?: 2 | 3;
  className?: string;
}

/** Timeline day group header (10.4). */
export function DayHeader({ label, count, id, level = 2, className }: DayHeaderProps) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <Heading
      id={id}
      className={cx(
        'flex items-baseline gap-2.5 pt-4 pb-1 text-section font-bold text-ink',
        className,
      )}
    >
      <span>{label}</span>
      {count !== undefined && (
        <span className="text-small font-normal text-ink2">
          <span className="sr-only">, </span>
          {strings.components.day.count(count)}
        </span>
      )}
    </Heading>
  );
}
