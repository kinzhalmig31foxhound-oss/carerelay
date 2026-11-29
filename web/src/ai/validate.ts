/**
 * Deterministic validation of model output (MASTER_GUIDE 6.3; rules in
 * shared/test-vectors/injection.json validationRules). Strict JSON only: no code-fence
 * stripping, no lenient parsing. Output is plain data and must only ever be rendered
 * as text (never as HTML).
 */
import careSchema from '../../../shared/schemas/care-entry.schema.json';
import digestSchema from '../../../shared/schemas/digest.schema.json';
import labelSchema from '../../../shared/schemas/label.schema.json';
import { guardConditionalSymptoms } from './conditional-symptoms';
import { KINDS } from './types';
import type {
  CareEntryOutput,
  CareItem,
  DigestOutput,
  Kind,
  LabelOutput,
  ValidationResult,
} from './types';

/** The one retry on the same path appends this suffix (6.3). */
export const RETRY_SUFFIX = 'Return only valid JSON matching the schema.';

/** Length limits stated in 6.3 (schema `description`; enforced here). */
export const TEXT_MAX = 120;
export const DIGEST_SUMMARY_MAX = 600;
export const LABEL_PLAIN_MAX = 300;
/** Firestore rules: each digest patterns[i] / doctorQuestions[i] is 1-300 chars. */
export const DIGEST_ITEM_MAX = 300;

/**
 * Item text when the note itself is empty after trimming. Firestore rules require item
 * text of 1-120 chars, so an item can never carry empty text. (The composer blocks empty
 * notes; this is the last line of defence.)
 */
export const EMPTY_NOTE_TEXT = '(empty note)';

/** The single plain note item used when no valid item remains: never empty text. */
export function noteItem(note: string): CareItem {
  const text = clip(note);
  return { kind: 'note', text: text === '' ? EMPTY_NOTE_TEXT : text, value: '' };
}

export const MAX_ITEMS: number = careSchema.properties.items.maxItems;
export const MAX_FOLLOW_UPS: number = careSchema.properties.followUps.maxItems;
export const MAX_PATTERNS: number = digestSchema.properties.patterns.maxItems;
export const MAX_DOCTOR_QUESTIONS: number = digestSchema.properties.doctorQuestions.maxItems;
export const MAX_WARNINGS: number = labelSchema.properties.warnings.maxItems;

const KIND_ENUM: readonly string[] = careSchema.properties.items.items.properties.kind.enum;
if (KIND_ENUM.join() !== KINDS.join()) {
  throw new Error('care-entry.schema.json kind enum differs from KINDS');
}

function isKind(s: string): s is Kind {
  return KIND_ENUM.includes(s);
}

/**
 * Trim; if longer than `max` UTF-16 code units keep the first `max`
 * (dropping a dangling high surrogate) and trim the end.
 */
export function clip(s: string, max = TEXT_MAX): string {
  const t = s.trim();
  if (t.length <= max) return t;
  let cut = t.slice(0, max);
  const lastCode = cut.charCodeAt(cut.length - 1);
  if (lastCode >= 0xd800 && lastCode <= 0xdbff) cut = cut.slice(0, -1);
  return cut.trimEnd();
}

/** Strict parse: trim, JSON.parse, top-level must be a plain object. */
export function parseObject(raw: string): ValidationResult<Record<string, unknown>> {
  let value: unknown;
  try {
    value = JSON.parse(raw.trim());
  } catch (e) {
    return { parseOk: false, error: e instanceof Error ? e.message : 'invalid JSON' };
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { parseOk: false, error: 'top-level value is not an object' };
  }
  return { parseOk: true, value: value as Record<string, unknown> };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function stringList(v: unknown, maxCount: number, maxLen?: number): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const x of v) {
    if (out.length >= maxCount) break;
    if (typeof x !== 'string') continue;
    const s = maxLen === undefined ? x.trim() : clip(x, maxLen);
    if (s !== '') out.push(s);
  }
  return out;
}

function stringField(v: unknown, maxLen?: number): string {
  if (typeof v !== 'string') return '';
  return maxLen === undefined ? v.trim() : clip(v, maxLen);
}

/** Validates an already-parsed F1 object. `originalNote` is the unredacted local note. */
export function validateCareEntryObject(
  obj: Record<string, unknown>,
  originalNote: string,
): CareEntryOutput {
  const items: CareItem[] = [];
  const rawItems = Array.isArray(obj.items) ? (obj.items as unknown[]) : [];
  for (const it of rawItems) {
    if (items.length >= MAX_ITEMS) break;
    if (!isRecord(it)) continue;
    if (typeof it.kind !== 'string') continue;
    const kind = it.kind.trim().toLowerCase();
    if (!isKind(kind)) continue;
    if (typeof it.text !== 'string') continue;
    const text = clip(it.text);
    if (text === '') continue;
    const value = typeof it.value === 'string' ? clip(it.value) : '';
    items.push({ kind, text, value });
  }
  const followUps = stringList(obj.followUps, MAX_FOLLOW_UPS, TEXT_MAX);
  // M3: "call the clinic if he feels dizzy" is not a symptom that happened.
  const kept = guardConditionalSymptoms(items, followUps, originalNote);
  if (kept.length === 0) kept.push(noteItem(originalNote));
  return {
    items: kept,
    followUps,
    mentionsUrgentSymptom: obj.mentionsUrgentSymptom === true,
  };
}

/** Parse + validate a raw F1 model response. */
export function validateCareEntry(
  raw: string,
  originalNote: string,
): ValidationResult<CareEntryOutput> {
  const parsed = parseObject(raw);
  if (!parsed.parseOk) return parsed;
  return { parseOk: true, value: validateCareEntryObject(parsed.value, originalNote) };
}

/**
 * Parse + validate a raw F9 digest response: summary <= 600; patterns <= 5 and
 * questions <= 8, each clipped to 300 and dropped when empty after trimming.
 */
export function validateDigest(raw: string): ValidationResult<DigestOutput> {
  const parsed = parseObject(raw);
  if (!parsed.parseOk) return parsed;
  const o = parsed.value;
  return {
    parseOk: true,
    value: {
      summary: stringField(o.summary, DIGEST_SUMMARY_MAX),
      patterns: stringList(o.patterns, MAX_PATTERNS, DIGEST_ITEM_MAX),
      doctorQuestions: stringList(o.doctorQuestions, MAX_DOCTOR_QUESTIONS, DIGEST_ITEM_MAX),
    },
  };
}

/** Parse + validate a raw F10 label response (warnings <= 5, plainLanguage <= 300). */
export function validateLabel(raw: string): ValidationResult<LabelOutput> {
  const parsed = parseObject(raw);
  if (!parsed.parseOk) return parsed;
  const o = parsed.value;
  return {
    parseOk: true,
    value: {
      medicineName: stringField(o.medicineName),
      strength: stringField(o.strength),
      directions: stringField(o.directions),
      warnings: stringList(o.warnings, MAX_WARNINGS),
      plainLanguage: stringField(o.plainLanguage, LABEL_PLAIN_MAX),
    },
  };
}

/** The retry prompt: the same user prompt plus the 6.3 suffix on its own line. */
export function appendRetrySuffix(prompt: string): string {
  return `${prompt}\n${RETRY_SUFFIX}`;
}

export interface RetryOutcome<T> {
  result: ValidationResult<T>;
  /** 1 or 2 model calls were made. */
  attempts: 1 | 2;
}

/**
 * Runs one model call and, if the response fails to parse, exactly one retry on the
 * same path with RETRY_SUFFIX. If both fail the caller falls to the next ladder rung.
 * `generate` is injected (the router supplies the real SDK call); errors it throws propagate.
 */
export async function generateWithOneRetry<T>(
  generate: (prompt: string) => Promise<string>,
  prompt: string,
  check: (raw: string) => ValidationResult<T>,
): Promise<RetryOutcome<T>> {
  const first = check(await generate(prompt));
  if (first.parseOk) return { result: first, attempts: 1 };
  return { result: check(await generate(appendRetrySuffix(prompt))), attempts: 2 };
}
