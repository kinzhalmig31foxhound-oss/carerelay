/**
 * The Gatekeeper (MASTER_GUIDE 6.2): routes F1 structure, F3 handoff and F9 digest.
 *
 *  0. F1: the red-flag detector runs on the RAW note first, always (6.7), also when AI fails.
 *  1. On-device availability check (ondevice.ts, LanguageModel.availability()).
 *  2. Available -> ONLY_ON_DEVICE with the raw (unredacted, local) text.
 *  3. Unavailable or the on-device call throws / is invalid twice ->
 *       Private mode: no cloud, deterministic result (plain note / 6.8 fallback).
 *       Smart mode: Redaction Shield (fail closed: blocked -> no cloud) -> consent (F6) ->
 *       ONLY_IN_CLOUD -> restore tokens locally -> ledger row per request (F11).
 *  F9 digest is "prefer cloud" (6.2 table): Smart + online goes cloud first (same shield and consent);
 *  offline, Private mode, or a failed/refused cloud call uses on-device over the last 48 h only
 *  (partial: true); else the 6.8 fallback. PREFER_* SDK modes are never used here (ONLY_* only),
 *  so the SDK can never send unredacted text to the cloud on its own.
 *
 * User data is always delimiter-guarded before it goes between <note>/<log> tags: redact() on the
 * cloud path (the guard is part of its preprocess), guardDelimiters() on device.
 * Never throws for AI failure, never logs or stores note text, model output is plain text/data only.
 */
import careSchemaJson from '../../../shared/schemas/care-entry.schema.json';
import digestSchemaJson from '../../../shared/schemas/digest.schema.json';
import type {
  AiFeature,
  ConsentFn,
  DigestResult,
  HandoffResult,
  PrivacySettings,
  RouteResult,
  RouteSource,
  RouteStage,
  StructuredNote,
} from '../model';
import {
  compact,
  CLOUD_DIGEST_BUDGET_TOKENS,
  ON_DEVICE_BUDGET_TOKENS,
  ON_DEVICE_DIGEST_HOURS,
} from './compaction';
import { FALLBACK_LABEL, fallbackDigest, fallbackHandoff } from './fallbacks';
import { addLedgerRecord } from './ledger';
import { getModelPort, type ModelPort, type ModelRequest, type PortSource } from './model-port';
import { isOnDeviceAvailable, ON_DEVICE_MODEL_ID } from './ondevice';
import { formatNowLocal, getAiConfig, logUserPrompt, structureUserPrompt } from './prompts';
import { guardDelimiters, prepareCloudNote, redactAll, restore } from './redaction';
import { detectRedFlags, isRedFlag } from './redflags';
import { markFirstCloudUse, needsCloudConsent } from './settings';
import type {
  CareEntryOutput,
  CompactEntry,
  DigestOutput,
  RedactionContext,
  TokenMapping,
  ValidationResult,
} from './types';
import {
  clip,
  DIGEST_SUMMARY_MAX,
  generateWithOneRetry,
  validateCareEntry,
  validateCareEntryObject,
  validateDigest,
} from './validate';

export interface RouterContext {
  settings: PrivacySettings;
  redaction: RedactionContext;
  consent: ConsentFn;
  onStage?: (stage: RouteStage) => void;
  /** IANA time zone for prompt times and compaction (invalid -> UTC). */
  timeZone: string;
  /** Injected in tests; default getModelPort(). */
  port?: ModelPort;
  now?: Date;
}

/** F3 step 4. */
export const EMPTY_HANDOFF_TEXT = 'Nothing logged since the last handoff.';
/** Firestore contract: handoff text 1-1500. */
export const HANDOFF_MAX_CHARS = 1500;
/** Firestore contract: modelVersion 0-80. */
const MODEL_VERSION_MAX = 80;

const CARE_SCHEMA = careSchemaJson as Record<string, unknown>;
const DIGEST_SCHEMA = digestSchemaJson as Record<string, unknown>;

// ---- small helpers ----------------------------------------------------------------------------

const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Measures routing time, excluding the time the consent sheet waits for the user. */
class Timer {
  private readonly start = clock();
  private paused = 0;
  async pause<T>(p: Promise<T>): Promise<T> {
    const t = clock();
    try {
      return await p;
    } finally {
      this.paused += clock() - t;
    }
  }
  elapsed(): number {
    return Math.max(0, Math.round(clock() - this.start - this.paused));
  }
}

function safeTimeZone(tz: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

function millisOf(t: CompactEntry['occurredAt']): number | null {
  const ms = t instanceof Date ? t.getTime() : typeof t === 'number' ? t : Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}

/** Entries with a valid time only (compaction throws on invalid times). */
function validEntries(entries: readonly CompactEntry[]): CompactEntry[] {
  return entries.filter((e) => millisOf(e.occurredAt) !== null);
}

/** Delimiter guard for on-device prompts; null if the text has too deeply nested tags. */
function guardAll(texts: readonly string[]): string[] | null {
  try {
    return texts.map((t) => guardDelimiters(t));
  } catch {
    return null;
  }
}

function noneRoute(timer: Timer): RouteResult {
  return { text: '', source: 'none', modelVersion: '', redactions: 0, latencyMs: timer.elapsed() };
}

function modelVersionFor(source: PortSource, cloudModel: string): string {
  return (source === 'on_device' ? ON_DEVICE_MODEL_ID : cloudModel).slice(0, MODEL_VERSION_MAX);
}

function makeRoute(
  text: string,
  source: RouteSource,
  modelVersion: string,
  redactions: number,
  timer: Timer,
  sentText?: string,
): RouteResult {
  const r: RouteResult = { text, source, modelVersion, redactions, latencyMs: timer.elapsed() };
  if (sentText !== undefined) r.sentText = sentText;
  return r;
}

/**
 * Handoff and digest log lines carry "[by Name]" for each note's author (compaction.ts). Hide every
 * author name like a member name, also for people who have since left the circle and are no longer
 * in ctx.redaction.memberNames.
 */
function withAuthorNames(
  redaction: RedactionContext,
  entries: readonly CompactEntry[],
): RedactionContext {
  const names = new Set(redaction.memberNames);
  for (const e of entries) {
    const name = typeof e.authorName === 'string' ? e.authorName.trim() : '';
    if (name !== '') names.add(name);
  }
  return names.size === redaction.memberNames.length
    ? redaction
    : { ...redaction, memberNames: [...names] };
}

/** F6 consent. Resolves true when allowed by settings or accepted; a throwing sheet = refused. */
async function askConsent(
  ctx: RouterContext,
  feature: AiFeature,
  redactedText: string,
  redactions: number,
  timer: Timer,
): Promise<boolean> {
  if (!needsCloudConsent(ctx.settings)) return true;
  let ok: boolean;
  try {
    ok = await timer.pause(ctx.consent({ feature, redactedText, redactions }));
  } catch {
    ok = false;
  }
  if (ok) markFirstCloudUse();
  return ok;
}

/** One ledger row per cloud request (F11): no text, only counts and the model name. */
function ledgerHook(feature: AiFeature, redactions: number, model: string) {
  return (prompt: string): void => {
    addLedgerRecord({ at: Date.now(), feature, charsSent: prompt.length, redactions, model });
  };
}

interface Called<T> {
  value: T;
  source: PortSource;
}

/**
 * JSON features: one call + exactly one retry with RETRY_SUFFIX on parse failure (6.3).
 * null = invalid twice (next ladder rung). Port errors propagate to the caller.
 */
async function callJson<T>(
  port: ModelPort,
  base: Omit<ModelRequest, 'prompt'>,
  prompt: string,
  check: (raw: string) => ValidationResult<T>,
  beforeSend?: (prompt: string) => void,
): Promise<Called<T> | null> {
  let source: PortSource | undefined;
  const outcome = await generateWithOneRetry(
    async (p) => {
      beforeSend?.(p);
      const res = await port.generate({ ...base, prompt: p });
      source = res.inferenceSource;
      return res.text;
    },
    prompt,
    check,
  );
  if (!outcome.result.parseOk || source === undefined) return null;
  return { value: outcome.result.value, source };
}

/** Plain-text feature (handoff): one call, no JSON retry suffix. Empty text = failure (null). */
async function callText(
  port: ModelPort,
  base: Omit<ModelRequest, 'prompt'>,
  prompt: string,
  beforeSend?: (prompt: string) => void,
): Promise<Called<string> | null> {
  beforeSend?.(prompt);
  const res = await port.generate({ ...base, prompt });
  return res.text.trim() === '' ? null : { value: res.text, source: res.inferenceSource };
}

/** Adds [PERSON_1] -> alias when the alias did not occur in the text (the prompt names it). */
function withRecipient(mapping: TokenMapping, alias: string): TokenMapping {
  const a = alias.trim();
  if (a === '' || Object.hasOwn(mapping, '[PERSON_1]')) return mapping;
  return { ...mapping, '[PERSON_1]': a };
}

/** Restores tokens in every string, then re-validates (re-clips to 120 after names expand). */
function restoreCareEntry(
  v: CareEntryOutput,
  mapping: TokenMapping,
  note: string,
): CareEntryOutput {
  return validateCareEntryObject(
    {
      items: v.items.map((i) => ({
        kind: i.kind,
        text: restore(i.text, mapping),
        value: restore(i.value, mapping),
      })),
      followUps: v.followUps.map((f) => restore(f, mapping)),
      mentionsUrgentSymptom: v.mentionsUrgentSymptom,
    },
    note,
  );
}

/** validateDigest + summary must be non-empty (Firestore: summary 1-600). */
function checkDigest(raw: string): ValidationResult<DigestOutput> {
  const r = validateDigest(raw);
  if (r.parseOk && r.value.summary === '') return { parseOk: false, error: 'empty summary' };
  return r;
}

/** Restores tokens, then re-validates so every string is clipped again (600 / 300). */
function restoreDigest(v: DigestOutput, mapping: TokenMapping): DigestOutput {
  const restored = {
    summary: restore(v.summary, mapping),
    patterns: v.patterns.map((p) => restore(p, mapping)),
    doctorQuestions: v.doctorQuestions.map((q) => restore(q, mapping)),
  };
  const r = validateDigest(JSON.stringify(restored));
  return r.parseOk ? r.value : v;
}

function clipHandoff(text: string): string {
  return clip(text, HANDOFF_MAX_CHARS);
}

/** 6.8 F3 fallback, labelled "Made without AI". */
function fallbackHandoffText(entries: readonly CompactEntry[], timeZone: string): string {
  return clipHandoff(`${FALLBACK_LABEL}\n${fallbackHandoff(entries, { timeZone }).text}`);
}

/** 6.8 F9 fallback (counts per kind per day + follow-ups) as a DigestOutput, labelled. */
export function fallbackDigestOutput(
  entries: readonly CompactEntry[],
  timeZone: string,
): DigestOutput {
  const fb = fallbackDigest(validEntries(entries), { timeZone: safeTimeZone(timeZone) });
  return {
    summary: clip(`${FALLBACK_LABEL}.\n${fb.text}`, DIGEST_SUMMARY_MAX),
    patterns: [],
    doctorQuestions: [],
  };
}

// ---- F1 structure -----------------------------------------------------------------------------

/** F1 Quick Log. Never throws; output null = save as plain note (source 'none'). */
export async function structureNote(note: string, ctx: RouterContext): Promise<StructuredNote> {
  const timer = new Timer();
  const flags = detectRedFlags(note); // raw note, first, always
  const finish = (output: CareEntryOutput | null, route: RouteResult): StructuredNote => ({
    output,
    route,
    redFlag: {
      redFlag: isRedFlag(note, output?.mentionsUrgentSymptom ?? false),
      matched: flags.matched,
    },
  });
  try {
    const port = ctx.port ?? getModelPort();
    const cfg = getAiConfig();
    const nowLocal = formatNowLocal(ctx.now ?? new Date(), safeTimeZone(ctx.timeZone));
    const check = (raw: string): ValidationResult<CareEntryOutput> => validateCareEntry(raw, note);
    const base = {
      systemInstruction: cfg.prompts.structure,
      maxOutputTokens: cfg.maxTokens.structure,
      responseSchema: CARE_SCHEMA,
    };

    // Steps 1-2: on device, raw text (delimiter-guarded only).
    if (await isOnDeviceAvailable()) {
      const guarded = guardAll([note, ctx.redaction.recipientAlias.trim()]);
      if (guarded) {
        try {
          ctx.onStage?.('on_device');
          const prompt = structureUserPrompt(nowLocal, guarded[1] ?? '', guarded[0] ?? '');
          const r = await callJson(
            port,
            { ...base, mode: 'only_on_device', model: cfg.modelFast },
            prompt,
            check,
          );
          if (r) {
            const mv = modelVersionFor(r.source, cfg.modelFast);
            return finish(r.value, makeRoute(JSON.stringify(r.value), r.source, mv, 0, timer));
          }
        } catch {
          // on-device error: next rung
        }
      }
    }

    // Step 3.
    if (ctx.settings.mode === 'private') return finish(null, noneRoute(timer));
    const red = prepareCloudNote(note, ctx.redaction);
    if (red.blocked) return finish(null, noneRoute(timer)); // fail closed: nothing goes to the cloud
    const mapping = withRecipient(red.mapping, ctx.redaction.recipientAlias);
    const recipientToken = Object.hasOwn(mapping, '[PERSON_1]') ? '[PERSON_1]' : '';
    const prompt = structureUserPrompt(nowLocal, recipientToken, red.text);
    if (!(await askConsent(ctx, 'structure', prompt, red.redactions, timer))) {
      return finish(null, noneRoute(timer));
    }
    try {
      ctx.onStage?.('cloud');
      const r = await callJson(
        port,
        { ...base, mode: 'only_in_cloud', model: cfg.modelFast },
        prompt,
        check,
        ledgerHook('structure', red.redactions, cfg.modelFast),
      );
      if (r) {
        const out = restoreCareEntry(r.value, mapping, note);
        const mv = modelVersionFor(r.source, cfg.modelFast);
        return finish(
          out,
          makeRoute(JSON.stringify(out), r.source, mv, red.redactions, timer, prompt),
        );
      }
    } catch {
      // cloud error: plain note
    }
    return finish(null, noneRoute(timer));
  } catch {
    return finish(null, noneRoute(timer));
  }
}

// ---- F3 handoff -------------------------------------------------------------------------------

/** F3 Shift Handoff over entries with from <= occurredAt <= to. Never throws. */
export async function makeHandoff(
  entries: readonly CompactEntry[],
  window: { from: Date; to: Date },
  ctx: RouterContext,
): Promise<HandoffResult> {
  const timer = new Timer();
  const timeZone = safeTimeZone(ctx.timeZone);
  const fromMs = window.from.getTime();
  const toMs = window.to.getTime();
  const inWindow = validEntries(entries).filter((e) => {
    const ms = millisOf(e.occurredAt) ?? NaN;
    return ms >= fromMs && ms <= toMs;
  });
  if (inWindow.length === 0)
    return { text: EMPTY_HANDOFF_TEXT, route: noneRoute(timer), empty: true };
  const fallback = (): HandoffResult => ({
    text: fallbackHandoffText(inWindow, timeZone),
    route: noneRoute(timer),
    empty: false,
  });
  try {
    const port = ctx.port ?? getModelPort();
    const cfg = getAiConfig();
    const base = { systemInstruction: cfg.prompts.handoff, maxOutputTokens: cfg.maxTokens.handoff };

    if (await isOnDeviceAvailable()) {
      const lines = guardAll(
        compact(inWindow, { timeZone, budgetTokens: ON_DEVICE_BUDGET_TOKENS }).lines,
      );
      if (lines) {
        try {
          ctx.onStage?.('on_device');
          const r = await callText(
            port,
            { ...base, mode: 'only_on_device', model: cfg.modelFast },
            logUserPrompt(lines),
          );
          const text = r ? clipHandoff(r.value) : '';
          if (r && text !== '') {
            const mv = modelVersionFor(r.source, cfg.modelFast);
            return { text, route: makeRoute(text, r.source, mv, 0, timer), empty: false };
          }
        } catch {
          // next rung
        }
      }
    }

    if (ctx.settings.mode === 'private') return fallback();
    const lines = compact(inWindow, { timeZone, budgetTokens: CLOUD_DIGEST_BUDGET_TOKENS }).lines;
    const red = redactAll(lines, withAuthorNames(ctx.redaction, inWindow));
    if (red.blocked) return fallback();
    const prompt = logUserPrompt(red.texts);
    if (!(await askConsent(ctx, 'handoff', prompt, red.redactions, timer))) return fallback();
    try {
      ctx.onStage?.('cloud');
      const r = await callText(
        port,
        { ...base, mode: 'only_in_cloud', model: cfg.modelFast },
        prompt,
        ledgerHook('handoff', red.redactions, cfg.modelFast),
      );
      const text = r ? clipHandoff(restore(r.value, red.mapping)) : '';
      if (r && text !== '') {
        const mv = modelVersionFor(r.source, cfg.modelFast);
        return {
          text,
          route: makeRoute(text, r.source, mv, red.redactions, timer, prompt),
          empty: false,
        };
      }
    } catch {
      // cloud error: fallback
    }
    return fallback();
  } catch {
    return fallback();
  }
}

// ---- F9 digest --------------------------------------------------------------------------------

/** F9 Weekly Digest over the given entries (the caller passes the last 7 days). Never throws. */
export async function makeDigest(
  entries: readonly CompactEntry[],
  ctx: RouterContext,
  opts: { offline: boolean },
): Promise<DigestResult> {
  const timer = new Timer();
  const timeZone = safeTimeZone(ctx.timeZone);
  const valid = validEntries(entries);
  const now = ctx.now ?? new Date();
  const fallback = (): DigestResult => ({
    output: fallbackDigestOutput(valid, timeZone),
    route: noneRoute(timer),
    partial: false,
  });
  if (valid.length === 0) return fallback();

  try {
    const port = ctx.port ?? getModelPort();
    const cfg = getAiConfig();
    const base = {
      systemInstruction: cfg.prompts.digest,
      maxOutputTokens: cfg.maxTokens.digest,
      responseSchema: DIGEST_SCHEMA,
    };

    /** On device, last 48 h only, partial (6.2 F9 / 6.5). null = not possible or failed. */
    const onDevicePartial = async (): Promise<DigestResult | null> => {
      if (!(await isOnDeviceAvailable())) return null;
      const c = compact(valid, {
        timeZone,
        now,
        sinceHours: ON_DEVICE_DIGEST_HOURS,
        budgetTokens: ON_DEVICE_BUDGET_TOKENS,
      });
      const lines = c.lines.length > 0 ? guardAll(c.lines) : null;
      if (!lines) return null;
      try {
        ctx.onStage?.('on_device');
        const r = await callJson(
          port,
          { ...base, mode: 'only_on_device', model: cfg.modelSmart },
          logUserPrompt(lines),
          checkDigest,
        );
        if (!r) return null;
        const mv = modelVersionFor(r.source, cfg.modelSmart);
        return {
          output: r.value,
          route: makeRoute(JSON.stringify(r.value), r.source, mv, 0, timer),
          partial: true,
        };
      } catch {
        return null;
      }
    };

    if (ctx.settings.mode === 'private' || opts.offline)
      return (await onDevicePartial()) ?? fallback();

    // Smart + online: prefer cloud, with the shield and consent.
    const lines = compact(valid, { timeZone, now, budgetTokens: CLOUD_DIGEST_BUDGET_TOKENS }).lines;
    const red = redactAll(lines, withAuthorNames(ctx.redaction, valid));
    if (!red.blocked) {
      const prompt = logUserPrompt(red.texts);
      if (await askConsent(ctx, 'digest', prompt, red.redactions, timer)) {
        // cr_model_smart first, then (if different and the call throws) the same redacted prompt once
        // to cr_model_fast. Invalid JSON does not switch models. Since 29 Nov the default for
        // cr_model_smart is gemini-3.5-flash-lite: on the dev project gemini-3.8-flash ran past the
        // 30 s timeout at its default thinking level and again at LOW, and its free tier allows only
        // 20 requests a day. If Remote Config sets a different smart model, it thinks at LOW and the
        // fast model stays the fallback.
        const models = [...new Set([cfg.modelSmart, cfg.modelFast])];
        for (const model of models) {
          try {
            ctx.onStage?.('cloud');
            const thinking =
              model === cfg.modelSmart && model !== cfg.modelFast
                ? { thinkingLevel: 'LOW' as const }
                : {};
            const r = await callJson(
              port,
              { ...base, mode: 'only_in_cloud', model, ...thinking },
              prompt,
              checkDigest,
              ledgerHook('digest', red.redactions, model),
            );
            if (r) {
              const output = restoreDigest(r.value, red.mapping);
              const mv = modelVersionFor(r.source, model);
              return {
                output,
                route: makeRoute(
                  JSON.stringify(output),
                  r.source,
                  mv,
                  red.redactions,
                  timer,
                  prompt,
                ),
                partial: false,
              };
            }
            break; // invalid twice: next ladder rung, not another model
          } catch {
            // cloud error: try the next model, then on device (partial) or fallback
          }
        }
      }
    }
    return (await onDevicePartial()) ?? fallback();
  } catch {
    return fallback();
  }
}
