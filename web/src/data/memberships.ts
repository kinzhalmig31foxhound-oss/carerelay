// Circle switcher: users/{uid}/memberships/{cid} mirror docs (guide 8.2, contract 4, 10).
import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  onSnapshot,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Membership } from '../model';
import type { DataCtx } from './ctx';
import { DataError, isPermissionDenied, MESSAGES, toDataError } from './errors';
import { toCircle, toMembership } from './convert';
import { LIMITS } from './sanitize';

export function membershipsRef(ctx: DataCtx) {
  return collection(ctx.db, 'users', ctx.uid, 'memberships');
}

function sortMemberships(list: Membership[]): Membership[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name) || (a.circleId < b.circleId ? -1 : 1));
}

/** Live list of the user's circles (mirror docs), sorted by name. Returns the unsubscribe function. */
export function subscribeMemberships(
  ctx: DataCtx,
  onData: (list: Membership[], meta: { fromCache: boolean }) => void,
  onError: (error: DataError) => void,
): Unsubscribe {
  return onSnapshot(
    membershipsRef(ctx),
    { includeMetadataChanges: true },
    (snap) => {
      const list: Membership[] = [];
      for (const d of snap.docs) {
        const m = toMembership(d.id, d.data());
        if (m) list.push(m);
      }
      onData(sortMemberships(list), { fromCache: snap.metadata.fromCache });
    },
    (e) => {
      onError(toDataError(e));
    },
  );
}

export async function listMemberships(ctx: DataCtx): Promise<Membership[]> {
  try {
    const snap = await getDocs(membershipsRef(ctx));
    const list: Membership[] = [];
    for (const d of snap.docs) {
      const m = toMembership(d.id, d.data());
      if (m) list.push(m);
    }
    return sortMemberships(list);
  } catch (e) {
    throw toDataError(e);
  }
}

/** Throws 'limit' when the user is already in 5 circles (guide 5.2 F4). */
export async function assertCircleRoom(ctx: DataCtx): Promise<void> {
  const list = await listMemberships(ctx);
  if (list.length >= LIMITS.maxCircles) throw new DataError('limit', MESSAGES.circleLimit);
}

/** Deletes own member doc (allowed for self, contract 6) and own mirror, in one batch. */
export async function removeOwnMembership(ctx: DataCtx, cid: string): Promise<void> {
  const b = writeBatch(ctx.db);
  b.delete(doc(ctx.db, 'circles', cid, 'members', ctx.uid));
  b.delete(doc(ctx.db, 'users', ctx.uid, 'memberships', cid));
  try {
    await b.commit();
  } catch (e) {
    throw toDataError(e);
  }
}

export type MirrorState = 'ok' | 'removed' | 'circle-deleted' | 'owner-deleting' | 'unknown';

/**
 * Checks one mirror against the server (contract 5 "After the batch", 9 "Other members' clients").
 * - member doc readable          -> 'ok' (or 'owner-deleting' when the owner's circle is tombstoned)
 * - circle tombstoned, I'm member -> 'circle-deleted'
 * - not a member any more         -> 'removed'
 * Offline or other errors -> 'unknown' (never prune on a guess).
 */
export async function checkMirror(ctx: DataCtx, cid: string): Promise<MirrorState> {
  try {
    const me = await getDocFromServer(doc(ctx.db, 'circles', cid, 'members', ctx.uid));
    if (me.exists()) {
      const c = toCircle(cid, (await getDocFromServer(doc(ctx.db, 'circles', cid))).data());
      return c?.deleted ? 'owner-deleting' : 'ok';
    }
  } catch (e) {
    if (!isPermissionDenied(e)) return 'unknown';
  }
  try {
    const c = toCircle(cid, (await getDocFromServer(doc(ctx.db, 'circles', cid))).data());
    if (c?.deleted) return 'circle-deleted';
    return c ? 'ok' : 'removed';
  } catch (e) {
    return isPermissionDenied(e) ? 'removed' : 'unknown';
  }
}

/**
 * Removes stale mirrors: circles the user was removed from, and circles deleted by their owner
 * (own member doc + mirror). Returns the circle ids that were cleaned up. Owner-tombstoned circles
 * are left to resumePendingDelete().
 */
export async function pruneMemberships(ctx: DataCtx): Promise<string[]> {
  const list = await listMemberships(ctx);
  const removed: string[] = [];
  for (const m of list) {
    const state = await checkMirror(ctx, m.circleId);
    if (state === 'removed' || state === 'circle-deleted') {
      try {
        await removeOwnMembership(ctx, m.circleId);
        removed.push(m.circleId);
      } catch {
        // offline or transient: try again next start
      }
    }
  }
  return removed;
}
