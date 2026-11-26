import { ArrowRightLeft, Ellipsis, ListChecks, NotebookPen, type LucideIcon } from 'lucide-react';
import { strings } from '../../strings';

export interface NavItem {
  to: string;
  label: string;
  Icon: LucideIcon;
  end?: boolean;
}

/** 9.5 primary destinations: Log, Timeline, Handoff, More (same order on tab bar and rail). */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: strings.nav.log, Icon: NotebookPen, end: true },
  { to: '/timeline', label: strings.nav.timeline, Icon: ListChecks },
  { to: '/handoff', label: strings.nav.handoff, Icon: ArrowRightLeft },
  { to: '/more', label: strings.nav.more, Icon: Ellipsis },
];
