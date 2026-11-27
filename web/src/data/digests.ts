// Weekly digests (guide 5.2 F9, 8.2; contract 8). Create + delete only (no updates).
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Digest, RouteSource } from '../model';
import type { DataCtx, WriteResult } from './ctx';
import { DataError, MESSAGES, toDataError } from './errors';
import { toDigest } from './convert';
import { cleanStrings, LIMITS, optionalText, requiredText } from './sanitize';
import { settle } from './sync';

export const DIGEST_LIST_LIMIT = 10;
const ROUTE_SOURCES: readonly RouteSource[] = ['on_device', 'cloud', 'none'];

export interface NewDigest {
  weekStart: Date;
  summary: string;
  patterns: readonly string[];
  doctorQuestions: readonly string[];
  partial: boolean;
  source: RouteSource;
  modelVersion: string;
}

function digestsRef(ctx: DataCtx, cid: string) {
  return collection(ctx.db, 'circles', cid, 'digests');
}

/** Exact digest doc (contract 8). patterns/doctorQuestions clipped to 300 each. Exported for tests. */
export function buildDigestDoc(uid: string, input: NewDigest) {
  if (!ROUTE_SOURCES.includes(input.source)) throw new DataError('invalid', MESSAGES.unknown);
  const week = input.weekStart.getTime();
  if (!Number.isFinite(week)) throw new DataError('invalid', MESSAGES.unknown);
  return {
    authorUid: uid,
    createdAt: serverTimestamp(),
    weekStart: Timestamp.fromMillis(week),
    summary: requiredText(input.summary, LIMITS.digestSummary, MESSAGES.emptyText),
    patterns: cleanStrings(input.patterns, LIMITS.digestItem, LIMITS.patterns),
    doctorQuestions: cleanStrings(input.doctorQuestions, LIMITS.digestItem, LIMITS.doctorQuestions),
    partial: input.partial,
    source: input.source,
    modelVersion: optionalText(input.modelVersion, LIMITS.modelVersion),
  };
}

export function addDigest(ctx: DataCtx, cid: string, input: NewDigest): WriteResult {
  const ref = doc(digestsRef(ctx, cid));
  return { id: ref.id, synced: settle(setDoc(ref, buildDigestDoc(ctx.uid, input))) };
}

export function deleteDigest(ctx: DataCtx, cid: string, did: string): WriteResult {
  return { id: did, synced: settle(deleteDoc(doc(digestsRef(ctx, cid), did))) };
}

/** Latest 10 digests, newest first (guide 8.2). */
export function subscribeDigests(
  ctx: DataCtx,
  cid: string,
  onData: (list: Digest[], meta: { fromCache: boolean }) => void,
  onError: (error: DataError) => void,
): Unsubscribe {
  return onSnapshot(
    query(digestsRef(ctx, cid), orderBy('createdAt', 'desc'), limit(DIGEST_LIST_LIMIT)),
    { includeMetadataChanges: true },
    (snap) => {
      const list: Digest[] = [];
      for (const d of snap.docs) {
        const g = toDigest(d.id, d.data({ serverTimestamps: 'estimate' }));
        if (g) list.push(g);
      }
      onData(list, { fromCache: snap.metadata.fromCache });
    },
    (e) => {
      onError(toDataError(e, MESSAGES.notMember));
    },
  );
}
