/**
 * Redaction Shield (MASTER_GUIDE 6.6), driven by shared/redaction/rules.json (v5, shared VERSION 6).
 * Deterministic, pure, no network. The returned mapping must be kept in memory only
 * for the request and used with restore() on the response.
 *
 * Order: preprocess (strip invisible -> NFC -> fold fullwidth -> fold digits -> fold digit
 * look-alikes -> fold spaces -> delimiter guard -> escape typed tokens), then the
 * pattern/name pipeline. CARD and PHONE use the rules.json "candidates" algorithm (trim,
 * prefix/suffix retry, safety net).
 *
 * Fail closed (rules.json failClosed): redact()/redactAll() never throw. Over-cap input, too
 * deeply nested delimiter tags, or any internal error give { blocked: true, text: "" }.
 * Callers must check `blocked` and must never send that input to the cloud.
 */
import rulesJson from '../../../shared/redaction/rules.json';
import type {
  BlockedReason,
  RedactionContext,
  RedactionManyResult,
  RedactionResult,
  TokenMapping,
} from './types';

interface TimeGuard {
  minGroups: number;
  groupRegex: string;
  unlessLuhnValidGroupLengths?: number[];
}

interface Accept {
  minDigits?: number;
  maxDigits?: number;
  requireOneOf?: string[];
  rejectIfWholeMatch?: string[];
  overflow?: { type: string };
  rejectIfEveryGroupIsTime?: TimeGuard;
  rejectIfAllGroupsShort?: { maxGroupDigits: number };
  luhn?: boolean;
  compactMinLength?: number;
  compactMaxLength?: number;
  requireAnyRegex?: string[];
  requireAnyFlags?: string;
}

interface TrimRule {
  maxGroupDigits: number;
  minPrefixDigits: number;
  minPrefixDigitsForOneSingleDigit: number;
  separatorMustContain: string;
}

export interface PatternRule {
  id: string;
  type: string;
  regex: string;
  flags: string;
  group: number;
  accept?: Accept;
  retry?: { prefixes: boolean; suffixes: boolean };
  trimTrailingShortGroups?: TrimRule;
  safetyNet?: { type: string; minDigitsInFirstThreeGroups: number };
  vitalsGuard?: VitalsGuard;
}

interface VitalsGuard {
  keywordRegex: string;
  keywordFlags: string;
  sentenceBoundaryRegex: string;
  sentenceBoundaryFlags: string;
  vitalGroup: {
    minDigits: number;
    maxDigits: number;
    maxValue: number;
    leadingZeroIsPhone: boolean;
  };
  phoneWindow: {
    maxGroups: number;
    minDigits: number;
    minGroupDigits: number;
    maxGroupDigits: number;
    minLastGroupDigits: number;
  };
}

interface RulesFile {
  limits: { maxInputChars: number };
  preprocess: {
    stripInvisible: {
      regex: string;
      flags: string;
      replacement: string;
      extraCodePointRanges: string[][];
    };
    normalize: { form: string };
    foldFullwidth: { range: string[]; offset: number };
    foldDigits: { regex: string; flags: string };
    foldDigitLookalikes: {
      table: (string | number)[][];
      minRunLength: number;
      keepIfPrecededByRegex: string;
    };
    foldSpaces: {
      spaceRegex: string;
      spaceReplacement: string;
      lineRegex: string;
      lineReplacement: string;
      flags: string;
    };
    delimiterGuard: {
      tagRegex: string;
      tagFlags: string;
      tagReplacement: string;
      maxPasses: number;
      neutralize: { regex: string; flags: string; replacement: string }[];
    };
    escapeTokens: { regex: string; flags: string; replacement: string };
  };
  tokenRegex: string;
  escapedTokenRegex: string;
  pipeline: string[];
  names: {
    regexTemplate: string;
    flags: string;
    letterVariants: {
      groups: string[][];
      optionalMarks: { ranges: string[][]; appliesAfterRange: string[]; regex: string };
    };
  };
  patterns: PatternRule[];
}

const RULES = rulesJson as unknown as RulesFile;
const PRE = RULES.preprocess;
const MAX_INPUT_CHARS = RULES.limits.maxInputChars;

/** Thrown inside the engine when an input must be refused; turned into a blocked result. */
export class RedactionBlockedError extends Error {
  readonly reason: BlockedReason;
  constructor(reason: BlockedReason) {
    super(`redaction blocked: ${reason}`);
    this.name = 'RedactionBlockedError';
    this.reason = reason;
  }
}

/** Adds the flags we need for scanning: global + match indices (for group replacement). */
function scanner(source: string, flags: string): RegExp {
  let f = flags;
  if (!f.includes('g')) f += 'g';
  if (!f.includes('d')) f += 'd';
  return new RegExp(source, f);
}

const hex = (h: string | number | undefined): number => parseInt(String(h ?? ''), 16);
const inRanges = (cp: number, ranges: readonly (readonly [number, number])[]): boolean =>
  ranges.some(([a, b]) => cp >= a && cp <= b);

// ---- preprocess -----------------------------------------------------------------------------

const INVISIBLE = new RegExp(PRE.stripInvisible.regex, PRE.stripInvisible.flags);
const INVISIBLE_RANGES: readonly (readonly [number, number])[] =
  PRE.stripInvisible.extraCodePointRanges.map(([a, b]) => [hex(a), hex(b)]);

/** Step 1: removes format / invisible characters (Cf, CGJ, fillers, variation selectors, tags). */
export function stripInvisible(text: string): string {
  const t = text.replace(INVISIBLE, PRE.stripInvisible.replacement);
  let out = '';
  for (const ch of t) {
    if (inRanges(ch.codePointAt(0) ?? 0, INVISIBLE_RANGES)) continue;
    out += ch;
  }
  return out;
}

const FW_FROM = hex(PRE.foldFullwidth.range[0]);
const FW_TO = hex(PRE.foldFullwidth.range[1]);
const FULLWIDTH = new RegExp(
  `[\\u${FW_FROM.toString(16).padStart(4, '0')}-\\u${FW_TO.toString(16).padStart(4, '0')}]`,
  'gu',
);

/** Step 3: fullwidth ASCII variants (U+FF01-U+FF5E) -> ASCII. */
export function foldFullwidth(text: string): string {
  return text.replace(FULLWIDTH, (c) =>
    String.fromCharCode(c.charCodeAt(0) + PRE.foldFullwidth.offset),
  );
}

const ND = new RegExp(PRE.foldDigits.regex, 'u');
const ND_ALL = new RegExp(PRE.foldDigits.regex, PRE.foldDigits.flags);
const digitCache = new Map<number, number>();

/** Numeric value of an Nd code point: offset from the start of its run of Nd code points, mod 10. */
export function decimalDigitValue(cp: number): number {
  const cached = digitCache.get(cp);
  if (cached !== undefined) return cached;
  let start = cp;
  while (start > 0 && ND.test(String.fromCodePoint(start - 1))) start--;
  const v = (cp - start) % 10;
  digitCache.set(cp, v);
  return v;
}

/** Step 4: every Unicode decimal digit (\p{Nd}) -> ASCII 0-9. */
export function foldDigits(text: string): string {
  return text.replace(ND_ALL, (c) => {
    const cp = c.codePointAt(0) ?? 0;
    return cp < 0x80 ? c : String(decimalDigitValue(cp));
  });
}

const LOOKALIKE = new Map<number, number>();
for (const [first, last, digit] of PRE.foldDigitLookalikes.table) {
  for (let cp = hex(first); cp <= hex(last); cp++)
    LOOKALIKE.set(cp, Number(digit) + cp - hex(first));
}
const EXPONENT_BASE = new RegExp(PRE.foldDigitLookalikes.keepIfPrecededByRegex, 'u');

/**
 * Step 5 (v5, review N10): superscript, subscript and circled digits -> ASCII, except a short
 * run directly after a letter, digit or closing bracket (an exponent or footnote: 10⁹/L, m²).
 */
export function foldDigitLookalikes(text: string): string {
  const cps = Array.from(text);
  let out = '';
  let i = 0;
  while (i < cps.length) {
    const ch = cps[i] ?? '';
    if (!LOOKALIKE.has(ch.codePointAt(0) ?? 0)) {
      out += ch;
      i++;
      continue;
    }
    let j = i;
    while (j < cps.length && LOOKALIKE.has(cps[j]?.codePointAt(0) ?? 0)) j++;
    const prev = i > 0 ? (cps[i - 1] ?? '') : '';
    const fold =
      j - i >= PRE.foldDigitLookalikes.minRunLength || prev === '' || !EXPONENT_BASE.test(prev);
    for (let k = i; k < j; k++) {
      const c = cps[k] ?? '';
      out += fold ? String(LOOKALIKE.get(c.codePointAt(0) ?? 0) ?? c) : c;
    }
    i = j;
  }
  return out;
}

const ZS = new RegExp(PRE.foldSpaces.spaceRegex, PRE.foldSpaces.flags);
const LINES = new RegExp(PRE.foldSpaces.lineRegex, PRE.foldSpaces.flags);

/** Step 6: Zs (NBSP, narrow NBSP, ...) -> U+0020; NEL/LS/PS -> U+000A. */
export function foldSpaces(text: string): string {
  return text
    .replace(ZS, PRE.foldSpaces.spaceReplacement)
    .replace(LINES, PRE.foldSpaces.lineReplacement);
}

const DELIMITER_TAG = new RegExp(PRE.delimiterGuard.tagRegex, PRE.delimiterGuard.tagFlags);
const NEUTRALIZE = PRE.delimiterGuard.neutralize.map(
  (n) => [new RegExp(n.regex, n.flags), n.replacement] as const,
);

/**
 * Step 7: removes <note ...>, </note>, <log ...>, </log> look-alikes until the text is stable
 * (at most maxPasses changing passes, else RedactionBlockedError 'delimiter-nesting'), then
 * turns every remaining < > or look-alike into U+2039 / U+203A, so user data can never open
 * or close a prompt delimiter.
 */
export function guardDelimiters(text: string): string {
  let t = text;
  let passes = 0;
  for (;;) {
    const next = t.replace(DELIMITER_TAG, PRE.delimiterGuard.tagReplacement);
    if (next === t) break;
    passes++;
    if (passes > PRE.delimiterGuard.maxPasses) throw new RedactionBlockedError('delimiter-nesting');
    t = next;
  }
  for (const [re, rep] of NEUTRALIZE) t = t.replace(re, rep);
  return t;
}

const ESCAPE_TOKENS = new RegExp(PRE.escapeTokens.regex, PRE.escapeTokens.flags);

/** Step 8: token-shaped text typed by the user ([PERSON_1]) gets fullwidth brackets. */
export function escapeTypedTokens(text: string): string {
  return text.replace(ESCAPE_TOKENS, PRE.escapeTokens.replacement);
}

/**
 * All preprocess steps of rules.json, in order. Applied to the text and to every name.
 * Throws RedactionBlockedError for too deeply nested delimiter tags.
 */
export function preprocess(text: string): string {
  let t = stripInvisible(text);
  t = t.normalize(PRE.normalize.form as 'NFC');
  t = foldFullwidth(t);
  t = foldDigits(t);
  t = foldDigitLookalikes(t);
  t = foldSpaces(t);
  t = guardDelimiters(t);
  return escapeTypedTokens(t);
}

// ---- tokens ---------------------------------------------------------------------------------

/** Global token regex ([TYPE_n]); case-sensitive by design. */
export function tokenRegex(): RegExp {
  return new RegExp(RULES.tokenRegex, 'gu');
}

const RESTORE = new RegExp(`${RULES.tokenRegex}|${RULES.escapedTokenRegex}`, 'gu');

// ---- names ----------------------------------------------------------------------------------

/** The only whitespace left after foldSpaces: TAB, LF, VT, FF, CR, SPACE. */
const WS_CHARS = new Set(['\t', '\n', '\v', '\f', '\r', ' ']);
const LETTER_OR_MARK = /[\p{L}\p{M}]/u;
const SYNTAX = /[\\^$.|?*+()[\]{}/]/;

const LV = RULES.names.letterVariants;
const VARIANT_GROUP = new Map<number, readonly number[]>();
for (const group of LV.groups) {
  const cps = group.map(hex);
  for (const cp of cps) VARIANT_GROUP.set(cp, cps);
}
const OPTIONAL_MARKS: readonly (readonly [number, number])[] = LV.optionalMarks.ranges.map(
  ([a, b]) => [hex(a), hex(b)],
);
const OPTIONAL_AFTER: readonly [number, number] = [
  hex(LV.optionalMarks.appliesAfterRange[0]),
  hex(LV.optionalMarks.appliesAfterRange[1]),
];
const uEscape = (cp: number): string => `\\u${cp.toString(16).toUpperCase().padStart(4, '0')}`;

/** Removes the optional Arabic-script marks (tatweel, harakat) of names.letterVariants. */
function stripOptionalMarks(name: string): string {
  let out = '';
  for (const ch of name) if (!inRanges(ch.codePointAt(0) ?? 0, OPTIONAL_MARKS)) out += ch;
  return out;
}

/** De-duplication key: variant letters folded to their group's first letter, marks removed. */
function nameKey(name: string): string {
  let out = '';
  for (const ch of stripOptionalMarks(name)) {
    const group = VARIANT_GROUP.get(ch.codePointAt(0) ?? 0);
    out += group ? String.fromCodePoint(group[0] ?? 0) : ch;
  }
  return out.toLowerCase();
}

/**
 * rules.json names.nameEscaping: whitespace runs, one-letter sets (Arabic-script letter
 * variants as one set), escaped syntax characters, optional tatweel/harakat after
 * Arabic-script code points.
 */
export function escapeName(rawName: string): string {
  const name = stripOptionalMarks(rawName);
  let out = '';
  let i = 0;
  while (i < name.length) {
    if (WS_CHARS.has(name.charAt(i))) {
      while (i < name.length && WS_CHARS.has(name.charAt(i))) i++;
      out += '[\\t\\n\\x0B\\f\\r ]+';
      continue;
    }
    const cp = name.codePointAt(i) ?? 0;
    const ch = String.fromCodePoint(cp);
    const group = VARIANT_GROUP.get(cp);
    if (group) out += `[${group.map(uEscape).join('')}]`;
    else if (LETTER_OR_MARK.test(ch)) out += `[${ch}]`;
    else if (SYNTAX.test(ch)) out += `\\${ch}`;
    else out += ch;
    if (cp >= OPTIONAL_AFTER[0] && cp <= OPTIONAL_AFTER[1]) out += LV.optionalMarks.regex;
    i += ch.length;
  }
  return out;
}

function nameRegex(name: string): RegExp {
  return scanner(RULES.names.regexTemplate.replace('{NAME}', escapeName(name)), RULES.names.flags);
}

interface NameEntry {
  name: string;
  token: string;
  order: number;
  re: RegExp;
  /** A single word of a longer person name: it shares that person's token (see scanName). */
  part?: boolean;
}

/**
 * Words of a multi-word person name that are not hidden on their own: family words and titles
 * ("Grandpa", "Uncle", "Nani", "Dr"), and common English words that are also first names (so
 * "Grandpa Will" does not hide every "will"). Lower case, compared after nameKey().
 */
const NOT_A_NAME = new Set([
  'grandpa', 'grandma', 'grandad', 'granddad', 'grandfather', 'grandmother', 'granny', 'gran',
  'nana', 'nan', 'nanna', 'nani', 'nanu', 'dada', 'dadi', 'dadu', 'abba', 'abbu', 'abu', 'ammi',
  'amma', 'ammu', 'ami', 'baba', 'papa', 'pa', 'ma', 'mama', 'mamu', 'mamoon', 'mamun', 'mami',
  'mum', 'mom', 'mummy', 'mommy', 'dad', 'daddy', 'father', 'mother', 'uncle', 'aunt', 'auntie',
  'aunty', 'chacha', 'chachu', 'chachi', 'khala', 'khalu', 'phupho', 'phuppo', 'phuppi',
  'phupha', 'taya', 'tayi', 'tai', 'bhai', 'bhaiya', 'bhaijaan', 'baji', 'apa', 'appi', 'api',
  'behen', 'bahen', 'sister', 'brother', 'son', 'daughter', 'wife', 'husband', 'cousin', 'mr',
  'mrs', 'ms', 'miss', 'dr', 'doctor', 'nurse', 'prof', 'sir', 'madam', 'sahib', 'sahab', 'saab',
  'ji', 'jee', 'begum', 'bibi', 'haji', 'hajji', 'mian', 'the', 'of', 'and', 'my', 'our', 'dear',
  'old', 'little', 'big', 'baby', 'care', 'family',
  'will', 'may', 'june', 'april', 'august', 'mark', 'bill', 'rose', 'grace', 'hope', 'joy',
  'faith', 'dawn', 'summer', 'art', 'pat', 'sue', 'max', 'sunny', 'frank', 'guy', 'ray', 'rob',
  'rich',
]);

/** Leading/trailing characters that are not letters, marks or digits (quotes, dots, commas). */
const EDGE_PUNCT = /^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu;
const POSSESSIVE = /['’]s$/iu;

/** The words of a multi-word person name that are hidden on their own (user test 29 Nov, M4). */
function nameParts(raw: string): string[] {
  const words = preprocess(raw).trim().split(/\s+/u);
  if (words.length < 2) return [];
  const out: string[] = [];
  for (const w of words) {
    const word = w.replace(POSSESSIVE, '').replace(EDGE_PUNCT, '');
    if (word.length < 2) continue;
    if (NOT_A_NAME.has(nameKey(word))) continue;
    out.push(word);
  }
  return out;
}

/**
 * Names after a title that the circle does not know ("Dr Ruiz", "Nurse Priya", "Mrs. Khan"): one
 * or two capitalised words. Title case-insensitive, the name must start with a capital letter.
 * Only the short titles may end with a dot, so "a doctor. Recommend…" (a new sentence) is not a name.
 */
const TITLED_NAME =
  /(?<![\p{L}\p{N}])(?:(?:[Dd][Rr]|[Mm][Rr][Ss]?|[Mm][Ss]|[Pp]rof)\.?|[Dd]octor|[Nn]urse|[Mm]iss|[Pp]rofessor|[Ss]ister)[ \t]+(\p{Lu}[\p{L}\p{M}'’-]*(?:[ \t]+\p{Lu}[\p{L}\p{M}'’-]*)?)/gu;

function titledNames(texts: readonly string[]): string[] {
  const out: string[] = [];
  for (const text of texts) {
    for (const m of text.matchAll(TITLED_NAME)) {
      const words = (m[1] ?? '')
        .split(/[ \t]+/u)
        .map((w) => w.replace(POSSESSIVE, '').replace(EDGE_PUNCT, ''))
        .filter((w) => w.length >= 2 && !NOT_A_NAME.has(nameKey(w)));
      const name = words.join(' ');
      if (name !== '' && !out.includes(name)) out.push(name);
    }
  }
  return out;
}

/** Builds the known-name list with tokens fixed by role (rules.json numbering). */
function buildNames(ctx: RedactionContext, found: readonly string[] = []): NameEntry[] {
  const seen = new Map<string, string>(); // nameKey -> token
  const out: NameEntry[] = [];
  const add = (raw: string, token: () => string, part = false): string | null => {
    const name = preprocess(raw).trim();
    if (stripOptionalMarks(name).trim() === '') return null;
    const key = nameKey(name);
    const existing = seen.get(key);
    if (existing !== undefined) return existing; // reuses the earlier token, consumes no number
    const tok = token();
    seen.set(key, tok);
    out.push({ name, token: tok, order: out.length, re: nameRegex(name), ...(part && { part }) });
    return tok;
  };

  const people: { raw: string; token: string }[] = [];
  const alias = add(ctx.recipientAlias, () => '[PERSON_1]');
  if (alias) people.push({ raw: ctx.recipientAlias, token: alias });
  let person = 2;
  for (const m of ctx.memberNames) {
    const tok = add(m, () => `[PERSON_${String(person++)}]`);
    if (tok) people.push({ raw: m, token: tok });
  }
  let priv = 1;
  for (const w of [...ctx.privateWords, ...(ctx.extraNames ?? [])]) {
    add(w, () => `[PRIVATE_${String(priv++)}]`);
  }
  // M4: "Joe" alone is the same person as "Grandpa Joe"; "Rosa" the same as "Aunt Rosa".
  for (const p of people) {
    for (const word of nameParts(p.raw)) add(word, () => p.token, true);
  }
  // M4: "Dr Ruiz", "Nurse Priya": names the circle does not know, found next to a title.
  for (const n of found) add(n, () => `[PRIVATE_${String(priv++)}]`);
  // Longer names first (ties: list order) so 'Aunt Rosa' wins over 'Rosa'.
  return out.sort((a, b) => b.name.length - a.name.length || a.order - b.order);
}

// ---- accept rules ---------------------------------------------------------------------------

const SEPARATOR_OR_PAREN = /[ \-.()]/;

interface Group {
  start: number;
  end: number;
}

function digitGroups(s: string): Group[] {
  const out: Group[] = [];
  for (const m of s.matchAll(/[0-9]+/g)) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

function luhnOk(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

type RejectReason =
  'any' | 'compact' | 'min' | 'short' | 'time' | 'overflow' | 'luhn' | 'date' | 'oneOf';
type Verdict = { ok: true; type: string } | { ok: false; reason: RejectReason };

const regexCache = new Map<string, RegExp>();
function cached(source: string, flags: string): RegExp {
  const key = `${flags}\u0000${source}`;
  let re = regexCache.get(key);
  if (!re) {
    re = new RegExp(source, flags);
    regexCache.set(key, re);
  }
  return re;
}

/** Applies a rule's accept block (order documented in rules.json PHONE.note). */
function acceptMatch(match: string, type: string, accept: Accept | undefined): Verdict {
  if (!accept) return { ok: true, type };
  if (accept.requireAnyRegex) {
    const flags = accept.requireAnyFlags ?? 'u';
    if (!accept.requireAnyRegex.some((r) => cached(r, flags).test(match))) {
      return { ok: false, reason: 'any' };
    }
  }
  if (accept.compactMinLength !== undefined || accept.compactMaxLength !== undefined) {
    const len = match.replace(/ /g, '').length;
    if (len < (accept.compactMinLength ?? 0) || len > (accept.compactMaxLength ?? Infinity)) {
      return { ok: false, reason: 'compact' };
    }
  }
  const groups = (match.match(/[0-9]+/g) ?? []) as string[];
  const digits = groups.join('');
  if (accept.minDigits !== undefined && digits.length < accept.minDigits) {
    return { ok: false, reason: 'min' };
  }
  const short = accept.rejectIfAllGroupsShort;
  if (short && groups.every((g) => g.length <= short.maxGroupDigits)) {
    const first = groups[0] ?? '';
    const exempt =
      match.startsWith('+') ||
      match.startsWith('(') ||
      (first.length === 2 && first.startsWith('0'));
    if (!exempt) return { ok: false, reason: 'short' };
  }
  const timeGuard = accept.rejectIfEveryGroupIsTime;
  if (timeGuard && groups.length >= timeGuard.minGroups) {
    const time = cached(timeGuard.groupRegex, 'u');
    if (groups.every((g) => time.test(g))) {
      const lengths = timeGuard.unlessLuhnValidGroupLengths;
      const cardLike =
        lengths !== undefined &&
        groups.length === lengths.length &&
        groups.every((g, i) => g.length === lengths[i]) &&
        luhnOk(digits);
      if (!cardLike) return { ok: false, reason: 'time' };
    }
  }
  if (accept.maxDigits !== undefined && digits.length > accept.maxDigits) {
    if (accept.overflow && groups.slice(1).every((g) => g.length >= 3)) {
      return { ok: true, type: accept.overflow.type };
    }
    return { ok: false, reason: 'overflow' };
  }
  if (accept.luhn && !luhnOk(digits)) return { ok: false, reason: 'luhn' };
  for (const r of accept.rejectIfWholeMatch ?? []) {
    if (cached(r, 'u').test(match)) return { ok: false, reason: 'date' };
  }
  if (accept.requireOneOf) {
    const ok =
      match.startsWith('+') ||
      match.startsWith('(') ||
      SEPARATOR_OR_PAREN.test(match) ||
      digits.startsWith('0');
    if (!ok) return { ok: false, reason: 'oneOf' };
  }
  return { ok: true, type };
}

/**
 * rules.json PHONE.trimTrailingShortGroups: returns the length of `s` after cutting off a
 * trailing run of 1-2 digit groups that follows a complete number (doses, readings).
 */
export function trimTrailingShortGroups(s: string, rule: TrimRule | undefined): number {
  if (!rule) return s.length;
  const groups = digitGroups(s);
  let k = groups.length;
  while (k > 0 && (groups[k - 1]?.end ?? 0) - (groups[k - 1]?.start ?? 0) <= rule.maxGroupDigits) {
    k--;
  }
  if (k === 0 || k === groups.length) return s.length;
  const lastKept = groups[k - 1];
  const firstCut = groups[k];
  if (!lastKept || !firstCut) return s.length;
  if (!s.slice(lastKept.end, firstCut.start).includes(rule.separatorMustContain)) return s.length;
  const prefixDigits = groups.slice(0, k).reduce((n, g) => n + g.end - g.start, 0);
  const oneSingle = groups.length - k === 1 && firstCut.end - firstCut.start === 1;
  const need = oneSingle ? rule.minPrefixDigitsForOneSingleDigit : rule.minPrefixDigits;
  return prefixDigits >= need ? lastKept.end : s.length;
}

// ---- pipeline -------------------------------------------------------------------------------

interface State {
  redactions: number;
  mapping: TokenMapping;
  counters: Map<string, number>;
  byValue: Map<string, string>; // `${type}\u0000${value}` -> token
}

function patternToken(state: State, type: string, value: string): string {
  const key = `${type}\u0000${value}`;
  const existing = state.byValue.get(key);
  if (existing) return existing;
  const n = (state.counters.get(type) ?? 0) + 1;
  state.counters.set(type, n);
  const token = `[${type}_${String(n)}]`;
  state.byValue.set(key, token);
  state.mapping[token] = value;
  return token;
}

/** Collects replacements (non-overlapping, left to right) and builds the output text. */
class Rewriter {
  private out = '';
  private last = 0;
  private readonly text: string;
  count = 0;
  constructor(text: string) {
    this.text = text;
  }
  replace(start: number, end: number, token: string): void {
    this.out += this.text.slice(this.last, start) + token;
    this.last = end;
    this.count++;
  }
  finish(): string {
    return this.out + this.text.slice(this.last);
  }
}

/**
 * rules.json "candidates" for CARD/PHONE. C = text[cs, ce). Calls emit() for every replaced span
 * and returns the resume position. Exported for tests.
 */
export function processCandidate(
  text: string,
  cs: number,
  ce: number,
  rule: PatternRule,
  emit: (start: number, end: number, type: string) => void,
  inVitalsSentence: (pos: number) => boolean = () => false,
): number {
  const guard = rule.vitalsGuard;
  if (guard && inVitalsSentence(cs)) {
    const c = text.slice(cs, ce);
    if (!c.startsWith('+') && !c.startsWith('(')) {
      const core = vitalsCore(c, guard, (rel) => inVitalsSentence(cs + rel));
      if (!core) return ce; // every group is a vital-sign value: unchanged
      if (core[0] > 0 || core[1] < c.length) {
        return processSpan(text, cs + core[0], cs + core[1], rule, emit);
      }
    }
  }
  return processSpan(text, cs, ce, rule, emit);
}

/**
 * rules.json PHONE.vitalsGuard: the [start, end) of the phone-like core of candidate c (from the
 * first to the last non-vital digit group), or null when every group is a vital-sign value.
 */
export function vitalsCore(
  c: string,
  guard: VitalsGuard,
  inVitalsSentence: (pos: number) => boolean = () => true,
): [number, number] | null {
  const groups = digitGroups(c);
  const v = guard.vitalGroup;
  const phone = groups.map((g) => {
    const d = c.slice(g.start, g.end);
    const vital =
      inVitalsSentence(g.start) &&
      d.length >= v.minDigits &&
      d.length <= v.maxDigits &&
      Number(d) <= v.maxValue &&
      !(v.leadingZeroIsPhone && d.length >= 2 && d.startsWith('0'));
    return !vital;
  });
  const w = guard.phoneWindow;
  for (let i = 0; i < groups.length; i++) {
    let digits = 0;
    for (let k = i; k < Math.min(groups.length, i + w.maxGroups); k++) {
      const g = groups[k];
      const len = g ? g.end - g.start : 0;
      if (len < w.minGroupDigits || len > w.maxGroupDigits) break;
      digits += len;
      if (digits >= w.minDigits && len >= w.minLastGroupDigits) {
        for (let x = i; x <= k; x++) phone[x] = true;
      }
    }
  }
  const first = phone.indexOf(true);
  const last = phone.lastIndexOf(true);
  const a = groups[first];
  const b = groups[last];
  if (first < 0 || !a || !b) return null;
  let start = a.start;
  if (start > 0 && (c[start - 1] === '+' || c[start - 1] === '(')) start--;
  return [start, b.end];
}

/** Steps 2-6 of rules.json "candidates" on text[cs, ce). */
function processSpan(
  text: string,
  cs: number,
  ce: number,
  rule: PatternRule,
  emit: (start: number, end: number, type: string) => void,
): number {
  const c = text.slice(cs, ce);
  const tryAt = (from: number, to: number): { end: number; verdict: Verdict } => {
    const end = from + trimTrailingShortGroups(c.slice(from, to), rule.trimTrailingShortGroups);
    return { end, verdict: acceptMatch(c.slice(from, end), rule.type, rule.accept) };
  };
  const net = rule.safetyNet;
  const netOk = (from: number, end: number, verdict: Verdict): boolean => {
    if (!net || verdict.ok || verdict.reason !== 'overflow') return false;
    const first3 = digitGroups(c.slice(from, end)).slice(0, 3);
    return first3.reduce((n, g) => n + g.end - g.start, 0) >= net.minDigitsInFirstThreeGroups;
  };

  const whole = tryAt(0, c.length);
  if (whole.verdict.ok) {
    emit(cs, cs + whole.end, whole.verdict.type);
    return cs + whole.end;
  }
  // Pruning that never changes the result (rules.json candidates.pruning): a span with fewer
  // digits than minDigits is always rejected, and when every group is short only a suffix
  // that starts like an exempt number ('+', '(' or a 2-digit group starting with 0) can pass.
  if (whole.verdict.reason === 'min') return ce;
  const allShort = whole.verdict.reason === 'short';
  const groups = digitGroups(c);
  const minDigits = rule.accept?.minDigits ?? 0;
  const digitsIn = (from: number, to: number): number =>
    groups.reduce((n, g) => (g.start >= from && g.end <= to ? n + g.end - g.start : n), 0);
  if (rule.retry?.prefixes && !allShort) {
    for (let j = groups.length - 2; j >= 0; j--) {
      const to = groups[j]?.end ?? 0;
      if (digitsIn(0, to) < minDigits) break;
      const p = tryAt(0, to);
      if (p.verdict.ok) {
        emit(cs, cs + p.end, p.verdict.type);
        return cs + p.end;
      }
    }
  }
  if (rule.retry?.suffixes) {
    for (let i = 1; i < groups.length; i++) {
      let from = groups[i]?.start ?? 0;
      if (digitsIn(from, c.length) < minDigits) break;
      const lead = c[from - 1];
      if (from > 0 && (lead === '+' || lead === '(')) from--;
      if (allShort) {
        const g = c.slice(groups[i]?.start ?? 0, groups[i]?.end ?? 0);
        const exempt = lead === '+' || lead === '(' || (g.length === 2 && g.startsWith('0'));
        if (!exempt) continue;
      }
      const s = tryAt(from, c.length);
      if (s.verdict.ok) {
        const lead = tryAt(0, groups[i - 1]?.end ?? 0);
        if (net && netOk(0, lead.end, lead.verdict)) emit(cs, cs + lead.end, net.type);
        emit(cs + from, cs + s.end, s.verdict.type);
        return cs + s.end;
      }
    }
  }
  if (net && netOk(0, whole.end, whole.verdict)) {
    emit(cs, cs + whole.end, net.type);
    return cs + whole.end;
  }
  return ce;
}

/**
 * rules.json PHONE.vitalsGuard.context: returns a function telling whether position cs is in a
 * vitals sentence (a keyword match ends at or before cs, with no sentence boundary after it).
 */
function vitalsContext(text: string, guard: VitalsGuard): (cs: number) => boolean {
  const ends = (source: string, flags: string): number[] =>
    Array.from(
      text.matchAll(new RegExp(source, flags.includes('g') ? flags : `${flags}g`)),
      (m) => m.index + m[0].length,
    );
  const keywords = ends(guard.keywordRegex, guard.keywordFlags);
  const boundaries = ends(guard.sentenceBoundaryRegex, guard.sentenceBoundaryFlags);
  const lastAtOrBefore = (list: number[], cs: number): number => {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((list[mid] ?? 0) <= cs) lo = mid + 1;
      else hi = mid;
    }
    return lo > 0 ? (list[lo - 1] ?? -1) : -1;
  };
  return (cs) => {
    const k = lastAtOrBefore(keywords, cs);
    return k >= 0 && lastAtOrBefore(boundaries, cs) <= k;
  };
}

function scanRule(text: string, rule: PatternRule, state: State): string {
  const re = scanner(rule.regex, rule.flags);
  const w = new Rewriter(text);
  const emit = (start: number, end: number, type: string): void => {
    w.replace(start, end, patternToken(state, type, text.slice(start, end)));
  };
  const vitals = rule.vitalsGuard ? vitalsContext(text, rule.vitalsGuard) : null;
  let pos = 0;
  while (pos <= text.length) {
    re.lastIndex = pos;
    const m = re.exec(text);
    if (!m) break;
    const end = m.index + m[0].length;
    if (end === m.index) {
      pos = end + 1; // never happens with rules.json patterns; guards against an empty match loop
      continue;
    }
    if (rule.retry) {
      pos = processCandidate(text, m.index, end, rule, emit, vitals ?? undefined);
      continue;
    }
    const span = m.indices?.[rule.group];
    if (span) {
      const verdict = acceptMatch(text.slice(span[0], span[1]), rule.type, rule.accept);
      if (verdict.ok) emit(span[0], span[1], verdict.type);
    }
    pos = end;
  }
  state.redactions += w.count;
  return w.finish();
}

function scanName(text: string, entry: NameEntry, state: State): string {
  const w = new Rewriter(text);
  entry.re.lastIndex = 0;
  for (const m of text.matchAll(entry.re)) {
    if (m[0] === '') continue;
    w.replace(m.index, m.index + m[0].length, entry.token);
    // A name part ("Joe") never replaces the full name ("Grandpa Joe") already mapped to the token.
    if (!entry.part || !Object.hasOwn(state.mapping, entry.token)) {
      state.mapping[entry.token] = entry.name;
    }
  }
  state.redactions += w.count;
  return w.finish();
}

const PATTERNS = new Map(RULES.patterns.map((p) => [p.id, p]));

function runPipeline(input: string, names: readonly NameEntry[], state: State): string {
  let text = input;
  for (const step of RULES.pipeline) {
    if (step === 'NAMES') {
      for (const entry of names) text = scanName(text, entry, state);
      continue;
    }
    const rule = PATTERNS.get(step);
    if (!rule) throw new Error(`rules.json pipeline step without pattern: ${step}`);
    text = scanRule(text, rule, state);
  }
  return text;
}

function blockedMany(count: number, reason: BlockedReason): RedactionManyResult {
  return {
    texts: Array.from({ length: count }, () => ''),
    redactions: 0,
    mapping: {},
    blocked: true,
    blockedReason: reason,
  };
}

/**
 * Redacts several texts with ONE mapping and numbering (the same value gets the same token
 * in every text). Use it for compaction lines: each line is checked against the input cap on
 * its own. Never throws; see rules.json failClosed.
 */
export function redactAll(inputs: readonly string[], ctx: RedactionContext): RedactionManyResult {
  try {
    if (inputs.some((s) => s.length > MAX_INPUT_CHARS)) {
      return blockedMany(inputs.length, 'input-too-long');
    }
    const state: State = { redactions: 0, mapping: {}, counters: new Map(), byValue: new Map() };
    const pres = inputs.map((input) => preprocess(input));
    if (pres.some((pre) => pre.length > MAX_INPUT_CHARS)) {
      return blockedMany(inputs.length, 'input-too-long');
    }
    const names = buildNames(ctx, titledNames(pres));
    const texts: string[] = [];
    for (const pre of pres) texts.push(runPipeline(pre, names, state));
    return { texts, redactions: state.redactions, mapping: state.mapping, blocked: false };
  } catch (e) {
    return blockedMany(
      inputs.length,
      e instanceof RedactionBlockedError ? e.reason : 'internal-error',
    );
  }
}

/** Applies the Redaction Shield. The result mapping is token -> original. Never throws. */
export function redact(input: string, ctx: RedactionContext): RedactionResult {
  const r = redactAll([input], ctx);
  const result: RedactionResult = {
    text: r.texts[0] ?? '',
    redactions: r.redactions,
    mapping: r.mapping,
    blocked: r.blocked,
  };
  if (r.blockedReason) result.blockedReason = r.blockedReason;
  return result;
}

/**
 * One pass: tokens present in the mapping -> originals; escaped typed tokens
 * (fullwidth brackets) -> the literal ASCII text the user typed; unknown tokens stay as-is.
 */
export function restore(text: string, mapping: TokenMapping): string {
  return text.replace(RESTORE, (token) => {
    if (token.startsWith('[')) {
      return Object.hasOwn(mapping, token) ? (mapping[token] ?? token) : token;
    }
    return `[${token.slice(1, -1)}]`;
  });
}

/**
 * 6.6 step 3: filters names proposed by the on-device model. Only strings that occur
 * verbatim in the text and are 2-60 characters long (after trimming) are accepted.
 */
export function acceptAssistNames(text: string, candidates: unknown): string[] {
  if (!Array.isArray(candidates)) return [];
  const out: string[] = [];
  for (const c of candidates) {
    if (typeof c !== 'string') continue;
    const s = c.trim();
    if (s.length < 2 || s.length > 60) continue;
    if (!text.includes(s)) continue;
    if (!out.includes(s)) out.push(s);
  }
  return out;
}

/**
 * Text placed inside <note>...</note> on the cloud path. The delimiter guard is part of
 * preprocess (it runs before redaction), so this is redact(note). If the result is
 * blocked, the note must not go to the cloud.
 */
export function prepareCloudNote(note: string, ctx: RedactionContext): RedactionResult {
  return redact(note, ctx);
}
