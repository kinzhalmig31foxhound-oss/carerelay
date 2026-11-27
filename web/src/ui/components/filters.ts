/** Timeline filter chips (F2): All, Meds, Symptoms, Meals, Mood, Vitals, Activity, Notes, Follow-ups. */
import type { Kind } from '../../ai/types';
import type { Entry } from '../../model';
import { KIND_ORDER } from './kinds';

export type EntryFilter = 'all' | Kind | 'followups';

export const ENTRY_FILTERS: readonly EntryFilter[] = ['all', ...KIND_ORDER, 'followups'];

export function matchesFilter(
  entry: Pick<Entry, 'items' | 'followUps'>,
  filter: EntryFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'followups') return entry.followUps.length > 0;
  return entry.items.some((item) => item.kind === filter);
}
