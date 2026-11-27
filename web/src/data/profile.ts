// User profile users/{uid} (contract 1): { displayName 1-40, createdAt (server), activeCircleId? }.
import { deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { DataCtx } from './ctx';
import { MESSAGES, toDataError, type DataError } from './errors';
import { LIMITS, requiredText } from './sanitize';
import { readJson, STORE_KEYS, writeJson } from './store';
import { settle } from './sync';

export interface Profile {
  displayName: string;
  activeCircleId: string | null;
}

function toProfile(d: Record<string, unknown> | undefined): Profile | null {
  if (!d || typeof d.displayName !== 'string') return null;
  const active = d.activeCircleId;
  return {
    displayName: d.displayName,
    activeCircleId: typeof active === 'string' && active !== '' ? active : null,
  };
}

/** Reads users/{uid}; null when it does not exist yet. */
export async function getProfile(ctx: DataCtx): Promise<Profile | null> {
  try {
    const snap = await getDoc(doc(ctx.db, 'users', ctx.uid));
    return toProfile(snap.data());
  } catch (e) {
    throw toDataError(e);
  }
}

/** Creates users/{uid} if missing (createdAt = server time). Returns the stored profile. */
export async function ensureProfile(ctx: DataCtx, displayName: string): Promise<Profile> {
  const existing = await getProfile(ctx);
  if (existing) return existing;
  const name = requiredText(displayName, LIMITS.displayName, MESSAGES.nameRequired);
  try {
    await setDoc(doc(ctx.db, 'users', ctx.uid), { displayName: name, createdAt: serverTimestamp() });
  } catch (e) {
    throw toDataError(e);
  }
  return { displayName: name, activeCircleId: null };
}

type ActiveMap = Record<string, string>;
const isActiveMap = (v: unknown): v is ActiveMap =>
  typeof v === 'object' && v !== null && !Array.isArray(v) &&
  Object.values(v).every((x) => typeof x === 'string');

/** Device copy of the active circle (instant start, offline). */
export function getLocalActiveCircleId(uid: string): string | null {
  return readJson(STORE_KEYS.activeCircle, isActiveMap, {})[uid] ?? null;
}

function setLocalActiveCircleId(uid: string, cid: string | null): void {
  const others = Object.entries(readJson(STORE_KEYS.activeCircle, isActiveMap, {})).filter(([k]) => k !== uid);
  writeJson(STORE_KEYS.activeCircle, Object.fromEntries(cid ? [...others, [uid, cid]] : others));
}

/** Active circle id: device copy first, then the profile doc. */
export async function getActiveCircleId(ctx: DataCtx): Promise<string | null> {
  const local = getLocalActiveCircleId(ctx.uid);
  if (local) return local;
  const profile = await getProfile(ctx);
  return profile?.activeCircleId ?? null;
}

/**
 * Sets (or clears with null) the active circle on this device at once and in users/{uid}.
 * The profile must exist (ensureProfile). `synced` never rejects.
 */
export function setActiveCircle(ctx: DataCtx, cid: string | null): { synced: Promise<DataError | null> } {
  setLocalActiveCircleId(ctx.uid, cid);
  const ref = doc(ctx.db, 'users', ctx.uid);
  const write = cid
    ? updateDoc(ref, { activeCircleId: cid.slice(0, 40) })
    : updateDoc(ref, { activeCircleId: deleteField() });
  return { synced: settle(write) };
}
