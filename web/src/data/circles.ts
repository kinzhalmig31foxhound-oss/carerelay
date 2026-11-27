// Care circles (guide 5.2 F4, 8.4; contract 2, 5, 6, 9).
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocsFromServer,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { Circle, Member } from '../model';
import type { DataCtx } from './ctx';
import { DataError, isPermissionDenied, MESSAGES, requireOnline, toDataError } from './errors';
import { sortMembers, toCircle, toDate, toMember } from './convert';
import { deleteLocalInvitesForCircle } from './invites';
import { assertCircleRoom, removeOwnMembership } from './memberships';
import { forgetDisplayName, rememberDisplayName } from './names';
import { getLocalActiveCircleId, setActiveCircle } from './profile';
import { LIMITS, requiredText } from './sanitize';
import { readJson, STORE_KEYS, writeJson } from './store';
import { chunk } from './sync';

/** Cleanup batch size (contract 11). */
export const CLEANUP_BATCH = 6;
const CLEANUP_PAGE = 60;
const CHILD_COLLECTIONS = ['entries', 'handoffs', 'digests', 'bans'] as const;

export interface NewCircle {
  name: string;
  recipientAlias: string;
  /** The name this user will author entries under in this circle. */
  displayName: string;
  demo?: boolean;
}

/**
 * Create circle: ONE batch of exactly 3 writes (contract 2): circle doc, own owner member doc,
 * own mirror. Up to 5 circles per user.
 */
export async function createCircle(ctx: DataCtx, input: NewCircle): Promise<Circle> {
  requireOnline();
  const name = requiredText(input.name, LIMITS.circleName, 'Please enter a circle name.');
  const recipientAlias = requiredText(input.recipientAlias, LIMITS.recipientAlias, 'Please enter who you care for.');
  const displayName = requiredText(input.displayName, LIMITS.displayName, MESSAGES.nameRequired);
  const demo = input.demo === true;
  await assertCircleRoom(ctx);

  const cid = doc(collection(ctx.db, 'circles')).id;
  const b = writeBatch(ctx.db);
  b.set(doc(ctx.db, 'circles', cid), {
    name,
    recipientAlias,
    createdBy: ctx.uid,
    createdAt: serverTimestamp(),
    demo,
    schemaVersion: 1,
  });
  b.set(doc(ctx.db, 'circles', cid, 'members', ctx.uid), {
    role: 'owner',
    displayName,
    joinedAt: serverTimestamp(),
  });
  b.set(doc(ctx.db, 'users', ctx.uid, 'memberships', cid), { circleId: cid, name, role: 'owner' });
  try {
    await b.commit();
  } catch (e) {
    throw toDataError(e);
  }
  rememberDisplayName(ctx, cid, displayName);
  return { id: cid, name, recipientAlias, createdBy: ctx.uid, demo, deleted: false };
}

/** One-time read of circles/{cid} from the server (members only). */
export async function getCircle(ctx: DataCtx, cid: string): Promise<Circle | null> {
  try {
    return toCircle(cid, (await getDocFromServer(doc(ctx.db, 'circles', cid))).data());
  } catch (e) {
    throw toDataError(e, MESSAGES.notMember);
  }
}

/**
 * Live circle doc. `circle.deleted === true` means the owner deleted it: show
 * MESSAGES.circleDeleted and call cleanupDeletedCircle() (non-owners). A permission error means the
 * user is no longer a member (removed): call pruneMemberships().
 */
export function subscribeCircle(
  ctx: DataCtx,
  cid: string,
  onData: (circle: Circle | null) => void,
  onError: (error: DataError) => void,
): Unsubscribe {
  return onSnapshot(
    doc(ctx.db, 'circles', cid),
    (snap) => {
      onData(toCircle(cid, snap.data()));
    },
    (e) => {
      onError(toDataError(e, MESSAGES.notMember));
    },
  );
}

/** Live members list (owner first). Also refreshes the own-displayName cache. */
export function subscribeMembers(
  ctx: DataCtx,
  cid: string,
  onData: (members: Member[]) => void,
  onError: (error: DataError) => void,
): Unsubscribe {
  return onSnapshot(
    collection(ctx.db, 'circles', cid, 'members'),
    (snap) => {
      const list: Member[] = [];
      for (const d of snap.docs) {
        const m = toMember(d.id, d.data({ serverTimestamps: 'estimate' }));
        if (!m) continue;
        list.push(m);
        if (m.uid === ctx.uid && m.displayName) rememberDisplayName(ctx, cid, m.displayName);
      }
      onData(sortMembers(list));
    },
    (e) => {
      onError(toDataError(e, MESSAGES.notMember));
    },
  );
}

async function listMembersOnce(ctx: DataCtx, cid: string): Promise<Member[]> {
  const snap = await getDocsFromServer(collection(ctx.db, 'circles', cid, 'members'));
  const out: Member[] = [];
  for (const d of snap.docs) {
    const m = toMember(d.id, d.data());
    if (m) out.push(m);
  }
  return out;
}

function clearActiveIf(ctx: DataCtx, cid: string): void {
  if (getLocalActiveCircleId(ctx.uid) === cid) {
    // Best effort; the profile may not exist (e.g. tests) and the result is not awaited.
    void setActiveCircle(ctx, null).synced;
  }
}

/**
 * Leave (contract 6): delete own member doc and own mirror. The owner cannot leave (they delete
 * the circle instead): blocked client-side with a clear message.
 */
export async function leaveCircle(ctx: DataCtx, cid: string): Promise<void> {
  requireOnline();
  let members: Member[] | null = null;
  try {
    members = await listMembersOnce(ctx, cid);
  } catch (e) {
    // Not readable any more (removed, or circle deleted): just clean up our own docs below.
    if (!isPermissionDenied(e)) throw toDataError(e);
  }
  const me = members?.find((m) => m.uid === ctx.uid);
  if (members && me?.role === 'owner') {
    const others = members.filter((m) => m.uid !== ctx.uid).length;
    throw new DataError('invalid', others > 0 ? MESSAGES.ownerCannotLeave : MESSAGES.ownerAlone);
  }
  await removeOwnMembership(ctx, cid);
  forgetDisplayName(ctx, cid);
  clearActiveIf(ctx, cid);
}

/** After seeing `deleted: true` (non-owner): delete own member doc and mirror (contract 9). */
export async function cleanupDeletedCircle(ctx: DataCtx, cid: string): Promise<void> {
  await removeOwnMembership(ctx, cid);
  forgetDisplayName(ctx, cid);
  clearActiveIf(ctx, cid);
}

/**
 * Owner removes a member (contract 5): ONE batch of exactly 3 writes (member delete, ban, revocation
 * stamp), one member per batch. Then deletes this device's codes for the circle. Returns the
 * message to show the owner.
 */
export async function removeMember(ctx: DataCtx, cid: string, memberUid: string): Promise<string> {
  requireOnline();
  if (memberUid === ctx.uid) throw new DataError('invalid', MESSAGES.cannotRemoveSelf);
  const b = writeBatch(ctx.db);
  b.delete(doc(ctx.db, 'circles', cid, 'members', memberUid));
  b.set(doc(ctx.db, 'circles', cid, 'bans', memberUid), { bannedBy: ctx.uid, createdAt: serverTimestamp() });
  b.update(doc(ctx.db, 'circles', cid), { invitesValidAfter: serverTimestamp() });
  try {
    await b.commit();
  } catch (e) {
    throw toDataError(e);
  }
  await deleteLocalInvitesForCircle(ctx, cid).catch(() => undefined);
  return MESSAGES.invitesCancelled;
}

export interface Ban {
  uid: string;
  createdAt: Date | null;
}

/** Owner only: removed (banned) uids. */
export async function listBans(ctx: DataCtx, cid: string): Promise<Ban[]> {
  try {
    const snap = await getDocsFromServer(collection(ctx.db, 'circles', cid, 'bans'));
    return snap.docs.map((d) => ({ uid: d.id, createdAt: toDate(d.get('createdAt')) }));
  } catch (e) {
    throw toDataError(e);
  }
}

/** Owner only: "Allow to rejoin". They still need a code created after this. */
export async function unbanMember(ctx: DataCtx, cid: string, uid: string): Promise<void> {
  requireOnline();
  try {
    await deleteDoc(doc(ctx.db, 'circles', cid, 'bans', uid));
  } catch (e) {
    throw toDataError(e);
  }
}

/** Owner only: "Cancel all invite codes" (contract 5, revocation stamp alone). */
export async function revokeAllInvites(ctx: DataCtx, cid: string): Promise<string> {
  requireOnline();
  try {
    await updateDoc(doc(ctx.db, 'circles', cid), { invitesValidAfter: serverTimestamp() });
  } catch (e) {
    throw toDataError(e);
  }
  await deleteLocalInvitesForCircle(ctx, cid).catch(() => undefined);
  return MESSAGES.invitesCancelled;
}

/* ---------------- Delete circle (contract 9) ---------------- */

interface PendingDelete {
  cid: string;
  uid: string;
}
const isPendingList = (v: unknown): v is PendingDelete[] =>
  Array.isArray(v) &&
  v.every(
    (x: unknown) =>
      typeof x === 'object' &&
      x !== null &&
      typeof (x as PendingDelete).cid === 'string' &&
      typeof (x as PendingDelete).uid === 'string',
  );

/** Circle ids whose delete was started by this user on this device and not finished. */
export function listPendingDeletes(uid: string): string[] {
  return readJson(STORE_KEYS.pendingDelete, isPendingList, [])
    .filter((p) => p.uid === uid)
    .map((p) => p.cid);
}

export function markPendingDelete(uid: string, cid: string): void {
  const list = readJson(STORE_KEYS.pendingDelete, isPendingList, []);
  if (!list.some((p) => p.uid === uid && p.cid === cid)) writeJson(STORE_KEYS.pendingDelete, [...list, { uid, cid }]);
}

function clearPendingDelete(uid: string, cid: string): void {
  writeJson(
    STORE_KEYS.pendingDelete,
    readJson(STORE_KEYS.pendingDelete, isPendingList, []).filter((p) => !(p.uid === uid && p.cid === cid)),
  );
}

/** Lists and deletes a child collection in batches of <= 6 until a list returns 0 docs (step 3/4). */
async function drain(
  ctx: DataCtx,
  cid: string,
  sub: string,
  keep: (d: QueryDocumentSnapshot) => boolean = () => false,
): Promise<number> {
  let deleted = 0;
  for (;;) {
    const snap = await getDocsFromServer(query(collection(ctx.db, 'circles', cid, sub), limit(CLEANUP_PAGE)));
    const docs = snap.docs.filter((d) => !keep(d));
    if (docs.length === 0) return deleted;
    await Promise.all(
      chunk(docs, CLEANUP_BATCH).map((part) => {
        const b = writeBatch(ctx.db);
        for (const d of part) b.delete(d.ref);
        return b.commit();
      }),
    );
    deleted += docs.length;
  }
}

/** Steps 1 (if not done yet) to 6. Idempotent; safe to re-run after an interruption. */
async function runDelete(ctx: DataCtx, cid: string): Promise<void> {
  const circleRef = doc(ctx.db, 'circles', cid);
  let circle: Circle | null;
  try {
    circle = toCircle(cid, (await getDocFromServer(circleRef)).data());
  } catch (e) {
    if (!isPermissionDenied(e)) throw e;
    // Own member doc already gone (step 6 done): only the mirror may be left.
    await deleteDoc(doc(ctx.db, 'users', ctx.uid, 'memberships', cid));
    return;
  }
  if (!circle) {
    await deleteDoc(doc(ctx.db, 'users', ctx.uid, 'memberships', cid));
    return;
  }
  // 1. Tombstone (only once; a tombstoned circle can't be updated again).
  if (!circle.deleted) {
    await updateDoc(circleRef, { deleted: true, deletedAt: serverTimestamp(), name: '', recipientAlias: '' });
  }
  // 2. Invites this device holds.
  await deleteLocalInvitesForCircle(ctx, cid);
  // 3. Children.
  for (const sub of CHILD_COLLECTIONS) await drain(ctx, cid, sub);
  // 4. Other members (no ban needed once tombstoned).
  await drain(ctx, cid, 'members', (d) => d.id === ctx.uid);
  // 5. Own mirror.
  await deleteDoc(doc(ctx.db, 'users', ctx.uid, 'memberships', cid));
  // 6. Own member doc, last.
  await deleteDoc(doc(ctx.db, 'circles', cid, 'members', ctx.uid));
}

/**
 * Owner deletes a circle (contract 9): pendingDelete is stored BEFORE the tombstone, then steps
 * 1-6 in the exact order. If interrupted, resumePendingDelete() on the next start finishes it.
 */
export async function deleteCircle(ctx: DataCtx, cid: string): Promise<void> {
  requireOnline();
  let me: Member | null;
  try {
    me = toMember(ctx.uid, (await getDocFromServer(doc(ctx.db, 'circles', cid, 'members', ctx.uid))).data());
  } catch (e) {
    throw toDataError(e, MESSAGES.notMember);
  }
  if (me?.role !== 'owner') throw new DataError('permission', MESSAGES.permission);
  markPendingDelete(ctx.uid, cid);
  try {
    await runDelete(ctx, cid);
  } catch (e) {
    throw toDataError(e);
  }
  clearPendingDelete(ctx.uid, cid);
  forgetDisplayName(ctx, cid);
  clearActiveIf(ctx, cid);
}

/** Call on app start: finishes every interrupted delete. Returns the circle ids finished. */
export async function resumePendingDelete(ctx: DataCtx): Promise<string[]> {
  const done: string[] = [];
  for (const cid of listPendingDeletes(ctx.uid)) {
    try {
      await runDelete(ctx, cid);
    } catch (e) {
      throw toDataError(e);
    }
    clearPendingDelete(ctx.uid, cid);
    forgetDisplayName(ctx, cid);
    clearActiveIf(ctx, cid);
    done.push(cid);
  }
  return done;
}
