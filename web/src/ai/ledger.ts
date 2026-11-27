/**
 * F11 Privacy Ledger (MASTER_GUIDE 5.2 F11, 6.6 step 5). Local-only list of every cloud request:
 * time, feature, characters sent, redaction count, model name. Never synced, never contains note
 * text (LedgerRecord has no text field; records are rebuilt field by field on read and write).
 */
import type { AiFeature, LedgerRecord } from '../model';

export const LEDGER_KEY = 'carerelay.ledger.v1';
/** Keep the newest records only. */
export const LEDGER_MAX = 200;

const FEATURES: readonly AiFeature[] = ['structure', 'handoff', 'digest'];
const MODEL_MAX_CHARS = 80;

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;

/** Copies only the five allowed fields; returns null for anything malformed. */
export function cleanRecord(v: unknown): LedgerRecord | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.at !== 'number' || !Number.isFinite(o.at) || o.at < 0) return null;
  if (!FEATURES.includes(o.feature as AiFeature)) return null;
  if (!isCount(o.charsSent) || !isCount(o.redactions)) return null;
  if (typeof o.model !== 'string') return null;
  return {
    at: o.at,
    feature: o.feature as AiFeature,
    charsSent: o.charsSent,
    redactions: o.redactions,
    model: o.model.slice(0, MODEL_MAX_CHARS),
  };
}

function readAll(): LedgerRecord[] {
  let raw: string | null;
  try {
    raw = storage()?.getItem(LEDGER_KEY) ?? null;
  } catch {
    return [];
  }
  if (raw === null) return [];
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  const out: LedgerRecord[] = [];
  for (const r of v) {
    const c = cleanRecord(r);
    if (c) out.push(c);
  }
  return out.slice(-LEDGER_MAX);
}

function writeAll(records: readonly LedgerRecord[]): void {
  try {
    storage()?.setItem(LEDGER_KEY, JSON.stringify(records.slice(-LEDGER_MAX)));
  } catch {
    // storage full or disabled: the ledger is best effort, the call itself is not blocked
  }
}

const listeners = new Set<() => void>();
function notify(): void {
  for (const l of listeners) l();
}

/** Appends one record (oldest dropped beyond LEDGER_MAX). Invalid records are ignored. */
export function addLedgerRecord(record: LedgerRecord): void {
  const c = cleanRecord(record);
  if (!c) return;
  writeAll([...readAll(), c]);
  notify();
}

/** All records, newest first. */
export function listLedger(): LedgerRecord[] {
  return readAll().reverse();
}

/** "Clear ledger" button. */
export function clearLedger(): void {
  try {
    storage()?.removeItem(LEDGER_KEY);
  } catch {
    // ignore
  }
  notify();
}

export function subscribeLedger(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
