/**
 * Redaction Shield (MASTER_GUIDE 6.6), driven by shared/redaction/rules.json.
 * Deterministic, pure, no network. The returned mapping must be kept in memory only
 * for the request and used with restore() on the response.
 */
import rulesJson from '../../../shared/redaction/rules.json';
import type { RedactionContext, RedactionResult, TokenMapping } from './types';

interface RegexRule {
  regex: string;
  flags: string;
  replacement: string;
}

interface PatternRule {
  id: string;
  type: string;
  regex: string;
  flags: string;
  group: number;
  accept?: {
    minDigits: number;
    maxDigits: number;
    requireOneOf: string[];
    rejectIfWholeMatch: string[];
  };
}

interface RulesFile {
  preprocess: { stripInvisible: RegexRule };
  tokenRegex: string;
  pipeline: string[];
  names: { regexTemplate: string; flags: string };
  patterns: PatternRule[];
  delimiterGuard: RegexRule;
}

const RULES: RulesFile = rulesJson;

/** Adds the flags we need for scanning: global + match indices (for group replacement). */
function scanner(source: string, flags: string): RegExp {
  let f = flags;
  if (!f.includes('g')) f += 'g';
  if (!f.includes('d')) f += 'd';
  return new RegExp(source, f);
}

const INVISIBLE = new RegExp(
  RULES.preprocess.stripInvisible.regex,
  RULES.preprocess.stripInvisible.flags,
);

/** Removes invisible format characters (U+200B-D, U+2060, U+FEFF, U+00AD). */
export function stripInvisible(text: string): string {
  return text.replace(INVISIBLE, RULES.preprocess.stripInvisible.replacement);
}

const DELIMITER = new RegExp(RULES.delimiterGuard.regex, RULES.delimiterGuard.flags);

/** Removes <note>, </note>, <log>, </log> look-alikes from text placed inside prompt delimiters. */
export function guardDelimiters(text: string): string {
  return text.replace(DELIMITER, RULES.delimiterGuard.replacement);
}

/** Global token regex ([TYPE_n]); case-sensitive by design. */
export function tokenRegex(): RegExp {
  return new RegExp(RULES.tokenRegex, 'g');
}

function escapeRegex(s: string): string {
  // Only SyntaxCharacters and '/' may be escaped in 'u' mode ('\-' would be a SyntaxError).
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function nameRegex(name: string): RegExp {
  const body = escapeRegex(name).replace(/\s+/g, '\\s+');
  return scanner(RULES.names.regexTemplate.replace('{NAME}', body), RULES.names.flags);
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
    const name = stripInvisible(raw).trim();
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

const SEPARATOR_OR_PAREN = /[ \-.()]/;

function acceptPhone(match: string, accept: NonNullable<PatternRule['accept']>): boolean {
  const digits = match.replace(/\D/g, '');
  if (digits.length < accept.minDigits || digits.length > accept.maxDigits) return false;
  for (const r of accept.rejectIfWholeMatch) if (new RegExp(r, 'u').test(match)) return false;
  const ok =
    match.startsWith('+') ||
    match.startsWith('(') ||
    SEPARATOR_OR_PAREN.test(match) ||
    digits.startsWith('0');
  return ok;
}

/**
 * Replaces group `group` of every match with the token returned by `decide`
 * (null = leave this match unchanged and continue scanning after it).
 */
function replaceAll(
  text: string,
  re: RegExp,
  group: number,
  decide: (original: string, whole: string) => string | null,
): { text: string; count: number } {
  let out = '';
  let last = 0;
  let count = 0;
  for (const m of text.matchAll(re)) {
    const span = m.indices?.[group];
    if (!span) continue;
    const original = text.slice(span[0], span[1]);
    const token = decide(original, m[0]);
    if (token === null) continue;
    out += text.slice(last, span[0]) + token;
    last = span[1];
    count++;
  }
  return { text: out + text.slice(last), count };
}

/** Applies the Redaction Shield. The result mapping is token -> original. */
export function redact(input: string, ctx: RedactionContext): RedactionResult {
  let text = stripInvisible(input);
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
    const rule = RULES.patterns.find((p) => p.id === step);
    if (!rule) throw new Error(`rules.json pipeline step without pattern: ${step}`);
    const accept = rule.accept;
    const r = replaceAll(text, scanner(rule.regex, rule.flags), rule.group, (original) => {
      if (accept && !acceptPhone(original, accept)) return null;
      return patternToken(rule.type, original);
    });
    text = r.text;
    redactions += r.count;
  }

  return { text, redactions, mapping };
}

/** Replaces every token present in the mapping with its original; unknown tokens stay as-is. */
export function restore(text: string, mapping: TokenMapping): string {
  return text.replace(tokenRegex(), (token) =>
    Object.hasOwn(mapping, token) ? (mapping[token] ?? token) : token,
  );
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

/** Text placed inside <note>...</note> on the cloud path: delimiterGuard(redact(note).text). */
export function prepareCloudNote(note: string, ctx: RedactionContext): RedactionResult {
  const r = redact(note, ctx);
  return { ...r, text: guardDelimiters(r.text) };
}
