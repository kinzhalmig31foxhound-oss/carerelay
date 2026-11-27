// Shift handoffs (guide 5.2 F3, 8.2; contract 8). Create + delete only (no updates).
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Handoff, RouteSource } from '../model';
import type { DataCtx, WriteResult } from './ctx';
import { DataError, MESSAGES, toDataError } from './errors';
import { toHandoff } from './convert';
import { LIMITS, optionalText, requiredText } from './sanitize';
import { settle } from './sync';

export const HANDOFF_LIST_LIMIT = 10;
const ROUTE_SOURCES: readonly RouteSource[] = ['on_device', 'cloud', 'none'];

export interface NewHandoff {
  /** Start of the window. */
  fromTime: Date;
  /** End of the window; defaults to now and is never later than now. */
  toTime?: Date;
  text: string;
  source: RouteSource;
  modelVersion: string;
}

function handoffsRef(ctx: DataCtx, cid: string) {
  return collection(ctx.db, 'circles', cid, 'handoffs');
}

/** Exact handoff doc (contract 8): fromTime <= toTime <= now. Exported for tests. */
export function buildHandoffDoc(uid: string, input: NewHandoff, now: number = Date.now()) {
  if (!ROUTE_SOURCES.includes(input.source)) throw new DataError('invalid', MESSAGES.unknown);
  const text = requiredText(input.text, LIMITS.handoffText, MESSAGES.emptyText);
  const to = Math.min(input.toTime?.getTime() ?? now, now);
  const fromMs = input.fromTime.getTime();
  if (!Number.isFinite(fromMs) || !Number.isFinite(to)) throw new DataError('invalid', MESSAGES.unknown);
  const from = Math.min(fromMs, to);
  return {
    authorUid: uid,
    createdAt: serverTimestamp(),
    fromTime: Timestamp.fromMillis(from),
    toTime: Timestamp.fromMillis(to),
    text,
    source: input.source,
    modelVersion: optionalText(input.modelVersion, LIMITS.modelVersion),
  };
}

export function addHandoff(ctx: DataCtx, cid: string, input: NewHandoff): WriteResult {
  const ref = doc(handoffsRef(ctx, cid));
  return { id: ref.id, synced: settle(setDoc(ref, buildHandoffDoc(ctx.uid, input))) };
}

export function deleteHandoff(ctx: DataCtx, cid: string, hid: string): WriteResult {
  return { id: hid, synced: settle(deleteDoc(doc(handoffsRef(ctx, cid), hid))) };
}

/** Latest 10 handoffs, newest first (guide 8.2). */
export function subscribeHandoffs(
  ctx: DataCtx,
  cid: string,
  onData: (list: Handoff[], meta: { fromCache: boolean }) => void,
  onError: (error: DataError) => void,
): Unsubscribe {
  return onSnapshot(
    query(handoffsRef(ctx, cid), orderBy('createdAt', 'desc'), limit(HANDOFF_LIST_LIMIT)),
    { includeMetadataChanges: true },
    (snap) => {
      const list: Handoff[] = [];
      for (const d of snap.docs) {
        const h = toHandoff(d.id, d.data({ serverTimestamps: 'estimate' }));
        if (h) list.push(h);
      }
      onData(list, { fromCache: snap.metadata.fromCache });
    },
    (e) => {
      onError(toDataError(e, MESSAGES.notMember));
    },
  );
}

/** End of the latest handoff window (its toTime), or null when there is none yet (F3 default window). */
export async function lastHandoffTime(ctx: DataCtx, cid: string): Promise<Date | null> {
  try {
    const snap = await getDocs(query(handoffsRef(ctx, cid), orderBy('createdAt', 'desc'), limit(1)));
    const d = snap.docs[0];
    if (!d) return null;
    return toHandoff(d.id, d.data({ serverTimestamps: 'estimate' }))?.toTime ?? null;
  } catch (e) {
    throw toDataError(e, MESSAGES.notMember);
  }
}
