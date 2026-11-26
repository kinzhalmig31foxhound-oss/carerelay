/**
 * Redaction Shield (MASTER_GUIDE 6.6), driven by shared/redaction/rules.json (v4).
 * Deterministic, pure, no network. The returned mapping must be kept in memory only
 * for the request and used with restore() on the response.
 *
 * Order: preprocess (strip invisible -> NFC -> fold fullwidth -> fold digits -> fold spaces
 * -> delimiter guard -> escape typed tokens), then the pattern/name pipeline.
 */
import rulesJson from '../../../shared/redaction/rules.json';
import type { RedactionContext, RedactionResult, TokenMapping } from './types';

interface PatternRule {
  id: string;
  type: string;
  regex: string;
  flags: string;
  group: number;
  accept?: {
    minDigits?: number;
    maxDigits?: number;
    requireOneOf?: string[];
    rejectIfWholeMatch?: string[];
    overflow?: { type: string };
    rejectIfEveryGroupIsTime?: { minGroups: number; groupRegex: string };
    luhn?: boolean;
    compactMinLength?: number;
    compactMaxLength?: number;
    requireAnyRegex?: string[];
    requireAnyFlags?: string;
  };
}

interface RulesFile {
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
      neutralize: { regex: string; flags: string; replacement: string }[];
    };
    escapeTokens: { regex: string; flags: string; replacement: string };
  };
  tokenRegex: string;
  escapedTokenRegex: string;
  pipeline: string[];
  names: { regexTemplate: string; flags: string };
  patterns: PatternRule[];
}

const RULES: RulesFile = rulesJson;
const PRE = RULES.preprocess;

/** Adds the flags we need for scanning: global + match indices (for group replacement). */
function scanner(source: string, flags: string): RegExp {
  let f = flags;
  if (!f.includes('g')) f += 'g';
  if (!f.includes('d')) f += 'd';
  return new RegExp(source, f);
}

// ---- preprocess -----------------------------------------------------------------------------

const INVISIBLE = new RegExp(PRE.stripInvisible.regex, PRE.stripInvisible.flags);
const INVISIBLE_RANGES: readonly (readonly [number, number])[] =
  PRE.stripInvisible.extraCodePointRanges.map(([a, b]) => [
    parseInt(a ?? '', 16),
    parseInt(b ?? '', 16),
  ]);

/** Step 1: removes format / invisible characters (Cf, CGJ, fillers, variation selectors, tags). */
export function stripInvisible(text: string): string {
  const t = text.replace(INVISIBLE, PRE.stripInvisible.replacement);
  let out = '';
  for (const ch of t) {
    const cp = ch.codePointAt(0) ?? 0;
    if (INVISIBLE_RANGES.some(([a, b]) => cp >= a && cp <= b)) continue;
    out += ch;
  }
  return out;
}

const FW_FROM = parseInt(PRE.foldFullwidth.range[0] ?? '', 16);
const FW_TO = parseInt(PRE.foldFullwidth.range[1] ?? '', 16);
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

const ZS = new RegExp(PRE.foldSpaces.spaceRegex, PRE.foldSpaces.flags);
const LINES = new RegExp(PRE.foldSpaces.lineRegex, PRE.foldSpaces.flags);

/** Step 5: Zs (NBSP, narrow NBSP, ...) -> U+0020; NEL/LS/PS -> U+000A. */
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
 * Step 6: removes <note ...>, </note>, <log ...>, </log> look-alikes until the text is stable,
 * then turns every remaining < and > into U+2039 / U+203A, so user data can never open or
 * close a prompt delimiter.
 */
export function guardDelimiters(text: string): string {
  let t = text;
  for (;;) {
    const next = t.replace(DELIMITER_TAG, PRE.delimiterGuard.tagReplacement);
    if (next === t) break;
    t = next;
  }
  for (const [re, rep] of NEUTRALIZE) t = t.replace(re, rep);
  return t;
}

const ESCAPE_TOKENS = new RegExp(PRE.escapeTokens.regex, PRE.escapeTokens.flags);

/** Step 7: token-shaped text typed by the user ([PERSON_1]) gets fullwidth brackets. */
export function escapeTypedTokens(text: string): string {
  return text.replace(ESCAPE_TOKENS, PRE.escapeTokens.replacement);
}

/** All preprocess steps of rules.json, in order. Applied to the text and to every name. */
export function preprocess(text: string): string {
  let t = stripInvisible(text);
  t = t.normalize(PRE.normalize.form as 'NFC');
  t = foldFullwidth(t);
  t = foldDigits(t);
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

/** rules.json names.nameEscaping: whitespace runs, one-letter sets, escaped syntax characters. */
export function escapeName(name: string): string {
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
    if (LETTER_OR_MARK.test(ch)) out += `[${ch}]`;
    else if (SYNTAX.test(ch)) out += `\\${ch}`;
    else out += ch;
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
}

/** Builds the known-name list with tokens fixed by role (rules.json numbering). */
function buildNames(ctx: RedactionContext): NameEntry[] {
  const seen = new Set<string>();
  const out: NameEntry[] = [];
  const add = (raw: string, token: () => string): void => {
    const name = preprocess(raw).trim();
    if (name === '') return;
    const key = name.toLowerCase();
    if (seen.has(key)) return; // reuses the earlier token, consumes no number
    seen.add(key);
    out.push({ name, token: token(), order: out.length });
  };

  add(ctx.recipientAlias, () => '[PERSON_1]');
  let person = 2;
  for (const m of ctx.memberNames) add(m, () => `[PERSON_${String(person++)}]`);
  let priv = 1;
  for (const w of [...ctx.privateWords, ...(ctx.extraNames ?? [])]) {
    add(w, () => `[PRIVATE_${String(priv++)}]`);
  }
  // Longer names first (ties: list order) so 'Aunt Rosa' wins over 'Rosa'.
  return out.sort((a, b) => b.name.length - a.name.length || a.order - b.order);
}

// ---- accept rules ---------------------------------------------------------------------------

type Accept = NonNullable<PatternRule['accept']>;
const SEPARATOR_OR_PAREN = /[ \-.()]/;

function digitsOf(s: string): string {
  return s.replace(/[^0-9]/g, '');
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

/**
 * Applies a rule's accept block. Returns the token TYPE to use, or null to leave the
 * match unchanged.
 */
function acceptMatch(match: string, type: string, accept: Accept | undefined): string | null {
  if (!accept) return type;
  if (accept.requireAnyRegex) {
    const flags = accept.requireAnyFlags ?? 'u';
    if (!accept.requireAnyRegex.some((r) => new RegExp(r, flags).test(match))) return null;
  }
  if (accept.compactMinLength !== undefined || accept.compactMaxLength !== undefined) {
    const len = match.replace(/ /g, '').length;
    if (len < (accept.compactMinLength ?? 0)) return null;
    if (len > (accept.compactMaxLength ?? Infinity)) return null;
  }
  const digits = digitsOf(match);
  if (accept.minDigits !== undefined && digits.length < accept.minDigits) return null;
  const groups = match.match(/[0-9]+/g) ?? [];
  const timeGuard = accept.rejectIfEveryGroupIsTime;
  if (timeGuard && groups.length >= timeGuard.minGroups) {
    const time = new RegExp(timeGuard.groupRegex, 'u');
    if (groups.every((g) => time.test(g))) return null;
  }
  if (accept.maxDigits !== undefined && digits.length > accept.maxDigits) {
    if (!accept.overflow) return null;
    return groups.slice(1).every((g) => g.length >= 3) ? accept.overflow.type : null;
  }
  if (accept.luhn && !luhnOk(digits)) return null;
  for (const r of accept.rejectIfWholeMatch ?? []) if (new RegExp(r, 'u').test(match)) return null;
  if (accept.requireOneOf) {
    const ok =
      match.startsWith('+') ||
      match.startsWith('(') ||
      SEPARATOR_OR_PAREN.test(match) ||
      digits.startsWith('0');
    if (!ok) return null;
  }
  return type;
}

/**
 * Replaces group `group` of every match with the token returned by `decide`
 * (null = leave this match unchanged and continue scanning after it).
 */
function replaceAll(
  text: string,
  re: RegExp,
  group: number,
  decide: (original: string) => string | null,
): { text: string; count: number } {
  let out = '';
  let last = 0;
  let count = 0;
  for (const m of text.matchAll(re)) {
    const span = m.indices?.[group];
    if (!span) continue;
    const original = text.slice(span[0], span[1]);
    const token = decide(original);
    if (token === null) continue;
    out += text.slice(last, span[0]) + token;
    last = span[1];
    count++;
  }
  return { text: out + text.slice(last), count };
}

const PATTERNS = new Map(RULES.patterns.map((p) => [p.id, p]));

/** Applies the Redaction Shield. The result mapping is token -> original. */
export function redact(input: string, ctx: RedactionContext): RedactionResult {
  let text = preprocess(input);
  let redactions = 0;
  const mapping: TokenMapping = {};
  const counters = new Map<string, number>();
  const byValue = new Map<string, string>(); // `${type}\u0000${value}` -> token

  const patternToken = (type: string, value: string): string => {
    const key = `${type}\u0000${value}`;
    const existing = byValue.get(key);
    if (existing) return existing;
    const n = (counters.get(type) ?? 0) + 1;
    counters.set(type, n);
    const token = `[${type}_${String(n)}]`;
    byValue.set(key, token);
    mapping[token] = value;
    return token;
  };

  for (const step of RULES.pipeline) {
    if (step === 'NAMES') {
      for (const entry of buildNames(ctx)) {
        const r = replaceAll(text, nameRegex(entry.name), 0, () => {
          mapping[entry.token] = entry.name;
          return entry.token;
        });
        text = r.text;
        redactions += r.count;
      }
      continue;
    }
    const rule = PATTERNS.get(step);
    if (!rule) throw new Error(`rules.json pipeline step without pattern: ${step}`);
    const r = replaceAll(text, scanner(rule.regex, rule.flags), rule.group, (original) => {
      const type = acceptMatch(original, rule.type, rule.accept);
      return type === null ? null : patternToken(type, original);
    });
    text = r.text;
    redactions += r.count;
  }

  return { text, redactions, mapping };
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
 * preprocess (it runs before redaction), so this is redact(note).
 */
export function prepareCloudNote(note: string, ctx: RedactionContext): RedactionResult {
  return redact(note, ctx);
}
