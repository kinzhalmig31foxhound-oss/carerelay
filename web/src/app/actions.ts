/**
 * App actions that join the AI router (6.2) and the data layer (contract). Screens call these;
 * they never call the router or Firestore writes directly for these flows.
 */
import type { CompactEntry } from '../ai/types';
import { fallbackStructure } from '../ai/fallbacks';
import { plainNoteItems } from './plain-note';
import { makeDigest, makeHandoff, structureNote } from '../ai/router';
import type { RouterContext } from '../ai/router';
import { addEntry } from '../data/entries';
import { addHandoff } from '../data/handoffs';
import { addDigest } from '../data/digests';
import type { DataCtx, WriteResult } from '../data/ctx';
import type { DigestResult, Entry, HandoffResult, StructuredNote } from '../model';

export interface SavedNote {
  structured: StructuredNote;
  write: WriteResult;
}

/**
 * F1: red flags on the raw note, routed structuring, then the entry write. Never loses the note:
 * when AI is unavailable/refused/fails the entry is saved as a plain note (source 'none', 6.8).
 */
export async function saveNote(
  ctx: DataCtx,
  cid: string,
  note: string,
  occurredAt: Date,
  routerCtx: RouterContext,
  opts: { keepOriginal?: boolean; sentTexts?: Map<string, string> } = {},
): Promise<SavedNote> {
  const structured = await structureNote(note, routerCtx);
  const output = structured.output ?? fallbackStructure(note);
  // Without AI the note is kept whole: split into 120-character items, and if even 8 items cannot
  // hold it, the full text is stored as rawNote too (same text the user typed; rules allow 1200).
  const plain = structured.output === null ? plainNoteItems(note) : null;
  const items = plain && plain.items.length > 0 ? plain.items : output.items;
  const keepRaw = opts.keepOriginal === true || (plain !== null && !plain.complete);
  const write = await addEntry(ctx, cid, {
    occurredAt,
    items,
    followUps: output.followUps,
    redFlag: structured.redFlag.redFlag,
    source: structured.route.source,
    modelVersion: structured.route.modelVersion,
    ...(keepRaw ? { rawNote: note } : {}),
  });
  if (structured.route.sentText) opts.sentTexts?.set(write.id, structured.route.sentText);
  return { structured, write };
}

export function toCompact(entries: readonly Entry[]): CompactEntry[] {
  return entries.map((e) => ({
    occurredAt: e.occurredAt,
    authorName: e.authorName,
    items: e.items,
    followUps: e.followUps,
    redFlag: e.redFlag,
  }));
}

export interface MadeHandoff {
  result: HandoffResult;
  /** null when the window was empty (nothing saved, no AI call). */
  write: WriteResult | null;
}

/** F3: routed handoff over the window, saved to handoffs unless the window was empty. */
export async function createHandoff(
  ctx: DataCtx,
  cid: string,
  entries: readonly Entry[],
  window: { from: Date; to: Date },
  routerCtx: RouterContext,
  sentTexts?: Map<string, string>,
): Promise<MadeHandoff> {
  const result = await makeHandoff(toCompact(entries), window, routerCtx);
  if (result.empty) return { result, write: null };
  const write = addHandoff(ctx, cid, {
    fromTime: window.from,
    toTime: window.to,
    text: result.text,
    source: result.route.source,
    modelVersion: result.route.modelVersion,
  });
  if (result.route.sentText) sentTexts?.set(write.id, result.route.sentText);
  return { result, write };
}

export interface MadeDigest {
  result: DigestResult;
  write: WriteResult;
}

/** F9: routed weekly digest over the given entries, saved to digests. */
export async function createDigest(
  ctx: DataCtx,
  cid: string,
  entries: readonly Entry[],
  weekStart: Date,
  routerCtx: RouterContext,
  offline: boolean,
  sentTexts?: Map<string, string>,
): Promise<MadeDigest> {
  const result = await makeDigest(toCompact(entries), routerCtx, { offline });
  const write = addDigest(ctx, cid, {
    weekStart,
    summary: result.output.summary,
    patterns: result.output.patterns,
    doctorQuestions: result.output.doctorQuestions,
    partial: result.partial,
    source: result.route.source,
    modelVersion: result.route.modelVersion,
  });
  if (result.route.sentText) sentTexts?.set(write.id, result.route.sentText);
  return { result, write };
}
