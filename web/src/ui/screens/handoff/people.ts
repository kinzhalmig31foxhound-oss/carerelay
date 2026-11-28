/**
 * "12 notes from Maya and Leo": author names for a list of entries, looked up by authorUid in the
 * circle's member docs (contract 7a), newest author first. Pure.
 */
import type { Entry, Member } from '../../../model';
import { strings } from '../../../strings';
import { findNameCollisions } from '../../components/attribution';
import { DEFAULT_LOCALE, formatShortDate } from '../../components/dates';

/** Names shown before "and N others". */
export const MAX_NAMES = 3;

export interface AuthorName {
  uid: string;
  name: string;
}

/** One name per author uid, in order of first appearance (entries are newest first). */
export function authorNames(
  entries: readonly Entry[],
  members: readonly Member[],
  locale = DEFAULT_LOCALE,
): AuthorName[] {
  const byUid = new Map(members.map((m) => [m.uid, m]));
  const collisions = findNameCollisions(members);
  const seen = new Set<string>();
  const out: AuthorName[] = [];
  for (const e of entries) {
    // Demo seed entries (F5) are written by personas (Maya, Leo, Aunt Rosa): key them by name.
    const key = e.source === 'seed' ? `seed:${e.authorName}` : e.authorUid;
    if (seen.has(key)) continue;
    seen.add(key);
    if (e.source === 'seed') {
      out.push({ uid: key, name: e.authorName || '?' });
      continue;
    }
    const m = byUid.get(e.authorUid);
    let name: string;
    if (!m) {
      // Not a member any more: the rules bound authorName to their member name when they wrote.
      name = `${e.authorName || '?'} ${strings.components.entry.formerMember}`;
    } else if (collisions.has(m.uid) && m.joinedAt) {
      name = `${m.displayName} ${strings.components.entry.joined(formatShortDate(m.joinedAt, locale))}`;
    } else {
      name = m.displayName || e.authorName || '?';
    }
    out.push({ uid: e.authorUid, name });
  }
  return out;
}

/** "Maya", "Maya and Leo", "Maya, Leo and Sam", "Maya, Leo and 2 others". */
export function formatNames(
  names: readonly string[],
  others: (n: number) => string,
  locale = DEFAULT_LOCALE,
): string {
  const list =
    names.length > MAX_NAMES
      ? [...names.slice(0, MAX_NAMES - 1), others(names.length - (MAX_NAMES - 1))]
      : [...names];
  return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(list);
}

/** Member doc for a uid (undefined = no longer a member). */
export function memberFor(members: readonly Member[], uid: string): Member | undefined {
  return members.find((m) => m.uid === uid);
}
