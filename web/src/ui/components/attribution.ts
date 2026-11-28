import flags from '../../../../shared/safety/red-flags.json';

/**
 * Author attribution helpers (docs/CLIENT_WRITE_CONTRACT.md section 7a): avatar colour and
 * initial from the uid (never from the name), and name-collision detection on normalised names.
 */

/**
 * Avatar palette: token pairs verified by shared/tests/contrast.test.ts (text >= 4.5:1 in light
 * and dark). Danger colours are left out so an avatar never reads as an alert.
 */
export const AVATAR_PALETTE: readonly string[] = [
  'bg-primary-soft text-primary',
  'bg-cloud-soft text-cloud',
  'bg-accent-soft text-accent',
  'bg-primary text-on-primary',
  'bg-neutral-chip text-neutral-chip-text',
  'bg-kind-mood text-surface',
];

/** FNV-1a 32-bit hash of a string's UTF-16 code units (stable on every platform). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function avatarColorIndex(uid: string): number {
  return hashString(uid) % AVATAR_PALETTE.length;
}

export function avatarClasses(uid: string): string {
  return AVATAR_PALETTE[avatarColorIndex(uid)] ?? 'bg-neutral-chip text-neutral-chip-text';
}

/** First letter or digit of the name, upper-cased ("?" when none). Skips invisible characters. */
export function avatarInitial(name: string): string {
  const match = /[\p{L}\p{N}]/u.exec(name.normalize('NFKC'));
  return match ? match[0].toLocaleUpperCase() : '?';
}

/** Same invisible-character definition as the red-flag detector and the Redaction Shield. */
const INVISIBLE = new RegExp(flags.stripInvisible.regex, flags.stripInvisible.flags);
const INVISIBLE_RANGES: readonly (readonly [number, number])[] =
  flags.stripInvisible.extraCodePointRanges.map(([a, b]) => [
    parseInt(a ?? '', 16),
    parseInt(b ?? '', 16),
  ]);

/** NFKC, case-fold, whitespace and invisible characters removed (contract 7a step 4). */
export function normalizeName(name: string): string {
  let out = '';
  for (const ch of name
    .normalize('NFKC')
    .toLowerCase()
    .replace(INVISIBLE, '')
    .replace(/\s/gu, '')) {
    const cp = ch.codePointAt(0) ?? 0;
    if (!INVISIBLE_RANGES.some(([a, b]) => cp >= a && cp <= b)) out += ch;
  }
  return out;
}

/** uids of members whose normalised display name equals another member's. */
export function findNameCollisions(
  members: readonly { uid: string; displayName: string }[],
): Set<string> {
  const byName = new Map<string, string[]>();
  for (const m of members) {
    const key = normalizeName(m.displayName);
    byName.set(key, [...(byName.get(key) ?? []), m.uid]);
  }
  const out = new Set<string>();
  for (const uids of byName.values()) {
    if (uids.length > 1) for (const uid of uids) out.add(uid);
  }
  return out;
}
