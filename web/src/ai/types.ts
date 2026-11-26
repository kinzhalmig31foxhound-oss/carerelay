/**
 * Shared types for the CareRelay reference engine (MASTER_GUIDE 6.3-6.8).
 * Pure data shapes only: no Firebase, no network.
 */

/** Care-entry item kinds, in schema enum order (shared/schemas/care-entry.schema.json). */
export const KINDS = ['med', 'symptom', 'meal', 'mood', 'vitals', 'activity', 'note'] as const;
export type Kind = (typeof KINDS)[number];

export interface CareItem {
  kind: Kind;
  text: string;
  value: string;
}

/** Validated F1 structuring output (6.3). */
export interface CareEntryOutput {
  items: CareItem[];
  followUps: string[];
  mentionsUrgentSymptom: boolean;
}

/** Validated F9 digest output (6.3). */
export interface DigestOutput {
  summary: string;
  patterns: string[];
  doctorQuestions: string[];
}

/** Validated F10 label output (6.3). */
export interface LabelOutput {
  medicineName: string;
  strength: string;
  directions: string;
  warnings: string[];
  plainLanguage: string;
}

/** Outcome of a strict parse + validation of one raw model response. */
export type ValidationResult<T> = { parseOk: true; value: T } | { parseOk: false; error: string };

/** Names known to the Redaction Shield for one request (6.6 step 1). */
export interface RedactionContext {
  /** Circle recipient alias, tokenised as [PERSON_1]. */
  recipientAlias: string;
  /** Member display names, tokenised as [PERSON_2..n]. */
  memberNames: readonly string[];
  /** The user's on-device Private words list, tokenised as [PRIVATE_1..n]. */
  privateWords: readonly string[];
  /**
   * Optional AI-assist names (6.6 step 3), already accepted by acceptAssistNames().
   * Tokenised as PRIVATE_n continuing after privateWords (CareRelay interpretation).
   */
  extraNames?: readonly string[];
}

/** Token -> original. Lives in memory only for one request (6.6 step 4). */
export type TokenMapping = Record<string, string>;

/** Why the Redaction Shield refused an input (shared/redaction/rules.json failClosed). */
export type BlockedReason = 'input-too-long' | 'delimiter-nesting' | 'internal-error';

export interface RedactionResult {
  /** Redacted text (after preprocessing). Empty when blocked. */
  text: string;
  /** Number of occurrences replaced (all types). */
  redactions: number;
  mapping: TokenMapping;
  /**
   * Fail closed (rules.json failClosed): true when the input was over the cap, had too
   * deeply nested delimiter tags, or the engine failed. Then text is "" and NOTHING derived
   * from the input may be sent to the cloud (use on-device or the 6.8 fallback instead).
   */
  blocked: boolean;
  /** Present only when blocked. */
  blockedReason?: BlockedReason;
}

/** redactAll(): one shared mapping and numbering for several texts (e.g. compaction lines). */
export interface RedactionManyResult {
  /** One redacted text per input, same order. All "" when blocked. */
  texts: string[];
  redactions: number;
  mapping: TokenMapping;
  blocked: boolean;
  blockedReason?: BlockedReason;
}

export interface RedFlagResult {
  redFlag: boolean;
  /** Matching phrases, as written in shared/safety/red-flags.json, in file order. */
  matched: string[];
}

/** One care-log entry as input to compaction (6.5). */
export interface CompactEntry {
  /** ISO string, epoch milliseconds or Date. */
  occurredAt: string | number | Date;
  authorName: string;
  items: readonly CareItem[];
  followUps: readonly string[];
  redFlag: boolean;
}

export interface CompactOptions {
  /** IANA time zone used for "{ddd HH:mm}". */
  timeZone: string;
  /** Reference time for sinceHours (defaults to the current time). */
  now?: string | number | Date;
  /** Keep only entries with occurredAt >= now - sinceHours (inclusive). */
  sinceHours?: number;
  /** Drop oldest lines until ceil(chars / 4) <= budgetTokens. */
  budgetTokens?: number;
}

export interface CompactResult {
  lines: string[];
  text: string;
  estimatedTokens: number;
  droppedLines: number;
}
