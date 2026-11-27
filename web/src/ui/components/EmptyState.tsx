import type { ReactNode } from 'react';
import { NotebookPen, type LucideIcon } from 'lucide-react';

export interface EmptyStateProps {
  title: ReactNode;
  body?: ReactNode;
  icon?: LucideIcon;
  /** Buttons or example chips. */
  children?: ReactNode;
  /** Heading level for the title (default 2). */
  headingLevel?: 2 | 3;
}

/** Calm empty state: icon in a soft circle, one sentence, optional actions. */
export function EmptyState({
  title,
  body,
  icon: Icon = NotebookPen,
  children,
  headingLevel = 2,
}: EmptyStateProps) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line bg-surface px-6 py-10 text-center">
      <span
        className="inline-flex size-14 items-center justify-center rounded-chip bg-primary-soft text-primary"
        aria-hidden="true"
      >
        <Icon size={28} />
      </span>
      <Heading className="text-section font-bold text-ink">{title}</Heading>
      {body && <p className="max-w-prose text-body text-ink2">{body}</p>}
      {children && <div className="mt-1 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
