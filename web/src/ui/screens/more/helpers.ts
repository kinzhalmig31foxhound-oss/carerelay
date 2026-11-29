/**
 * Pure helpers for the More screen (MASTER_GUIDE 10.8). No React, no Firebase.
 */
import type { Member } from '../../../model';
import { DEFAULT_LOCALE, normalizeName } from '../../components';

/** App version shown in About (MASTER_GUIDE 10.8). */
export const APP_VERSION = '1.0.0';

/** Public source repository. Empty until the repo is public: the About link is hidden. */
export const REPO_URL: string = 'https://github.com/kinzhalmig31foxhound-oss/carerelay';

/** Section anchors: /more#ledger scrolls to and focuses that section's heading. */
export const SECTION_IDS = ['circle', 'privacy', 'ondevice', 'ledger', 'about'] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export function isSectionId(id: string): id is SectionId {
  return (SECTION_IDS as readonly string[]).includes(id);
}

/** "ABCDEFGHJK" -> "ABCDE FGHJK" (groups of 5 are easier to read aloud and copy by hand). */
export function groupCode(code: string): string {
  return code.replace(/(.{5})(?=.)/g, '$1 ');
}

/** "ABCDEFGHJK" -> "A B C D E, F G H J K" so screen readers spell it one character at a time. */
export function spellCode(code: string): string {
  return groupCode(code)
    .split(' ')
    .map((group) => group.split('').join(' '))
    .join(', ');
}

/** "Sat 5 Dec, 14:29" (local time). */
export function formatDateTime(d: Date, locale = DEFAULT_LOCALE): string {
  const day = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(d);
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(d);
  return `${day.replace(',', '')}, ${time}`;
}

/** Link that opens the join screen with the code filled in (route /join/:code). */
export function joinLink(code: string, origin: string = window.location.origin): string {
  return `${origin}/join/${encodeURIComponent(code)}`;
}

/** Owner first, then by join date (pending joins last), then by uid for a stable order. */
export function sortMembers(members: readonly Member[]): Member[] {
  const t = (m: Member) => m.joinedAt?.getTime() ?? Number.POSITIVE_INFINITY;
  return [...members].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
    const dt = t(a) - t(b);
    if (dt !== 0) return dt;
    return a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0;
  });
}

export interface SameNameWarning {
  /** The member who joined later with a colliding name. */
  newcomer: Member;
  /** The earliest member with that normalised name. */
  existing: Member;
}

/**
 * Contract 7a step 5: within each group of members whose normalised names collide, everyone who
 * joined after the first one is flagged, naming the earlier member.
 */
export function findSameNameWarnings(members: readonly Member[]): SameNameWarning[] {
  const groups = new Map<string, Member[]>();
  for (const m of members) {
    const key = normalizeName(m.displayName);
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const out: SameNameWarning[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const [existing, ...rest] = sortMembers(group);
    if (!existing) continue;
    for (const newcomer of rest) out.push({ newcomer, existing });
  }
  return out;
}

export type PrivateWordProblem = 'empty' | 'long' | 'duplicate' | 'full';

/** Mirrors cleanPrivateWords() in ai/settings.ts so the user sees why a word was not added. */
export function checkPrivateWord(
  word: string,
  list: readonly string[],
  limits: { maxWords: number; maxChars: number },
): PrivateWordProblem | null {
  const t = word.trim();
  if (t === '') return 'empty';
  if (t.length > limits.maxChars) return 'long';
  if (list.some((w) => w.toLowerCase() === t.toLowerCase())) return 'duplicate';
  if (list.length >= limits.maxWords) return 'full';
  return null;
}

/** Copies text with the async Clipboard API. Resolves false when it is missing or refused. */
export async function copyText(text: string): Promise<boolean> {
  const clipboard = (navigator as { clipboard?: Pick<Clipboard, 'writeText'> }).clipboard;
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export type ShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

/** OS share sheet when available (Web Share API), otherwise copies the link. */
export async function shareOrCopy(data: {
  title: string;
  text: string;
  url: string;
}): Promise<ShareOutcome> {
  const share = (navigator as { share?: (d: ShareData) => Promise<void> }).share;
  if (typeof share === 'function') {
    try {
      await share.call(navigator, data);
      return 'shared';
    } catch (e) {
      // AbortError = the user closed the share sheet: not an error.
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(data.url)) ? 'copied' : 'failed';
}

/** "12,345" */
export function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}
