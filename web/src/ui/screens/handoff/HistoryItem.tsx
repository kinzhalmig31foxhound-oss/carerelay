import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RouteSource } from '../../../model';
import { Avatar, OwnerBadge } from '../../components/Avatar';
import { SourceChip } from '../../components/SourceChip';
import { cx } from '../../components/cx';

export interface HistoryItemProps {
  /** Main line, e.g. "Today 17:30" or "Week of 21 Nov to 28 Nov". */
  title: string;
  /** Second line, e.g. "by Maya". */
  subtitle: string;
  authorUid: string;
  authorName: string;
  /** From the member doc role only (contract 7a). */
  authorIsOwner: boolean;
  source: RouteSource;
  onSource: () => void;
  /** Extra badges next to the source chip (e.g. "Partial (48 hours)"). */
  badges?: ReactNode;
  /** The saved text, shown when expanded. */
  children: ReactNode;
}

/**
 * One saved handoff or digest: a disclosure button (time + author) that expands the text, and the
 * source chip that opens the privacy sheet. The panel stays in the DOM (hidden) so aria-controls
 * always points at an element.
 */
export function HistoryItem({
  title,
  subtitle,
  authorUid,
  authorName,
  authorIsOwner,
  source,
  onSource,
  badges,
  children,
}: HistoryItemProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <li className="rounded-[22px] bg-surface2 transition-colors hover:bg-primary-soft/60">
      <div className="flex flex-col gap-1 p-1.5 medium:flex-row medium:items-center medium:gap-2 medium:pr-3">
        <h3 className="m-0 min-w-0 flex-1 text-body">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => {
              setOpen((o) => !o);
            }}
            className="flex min-h-11 w-full items-center gap-3 rounded-button px-2 py-1.5 text-left hover:bg-surface2"
          >
            <Avatar uid={authorUid} name={authorName} />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="break-words font-semibold text-ink">{title}</span>
              <span className="break-words text-small font-normal text-ink2">{subtitle}</span>
            </span>
            <ChevronDown
              size={20}
              aria-hidden="true"
              className={cx(
                'shrink-0 text-ink2 transition-transform duration-200 motion-reduce:transition-none',
                open && 'rotate-180',
              )}
            />
          </button>
        </h3>
        <div className="flex flex-wrap items-center gap-2 pl-13 medium:pl-0">
          {authorIsOwner && <OwnerBadge />}
          {badges}
          <SourceChip source={source} onClick={onSource} />
        </div>
      </div>
      <div id={panelId} hidden={!open} className="border-t border-line px-4 py-4 medium:px-5">
        {children}
      </div>
    </li>
  );
}
