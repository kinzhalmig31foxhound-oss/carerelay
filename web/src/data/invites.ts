// Invite codes and joining (guide 5.2 F4, 8.4; contract 3 and 4).
import {
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import type { Membership } from '../model';
import type { DataCtx } from './ctx';
import { DataError, isPermissionDenied, MESSAGES, requireOnline, toDataError } from './errors';
import { generateInviteCode, isValidInviteCode, normaliseInviteCode } from './codes';
import { toCircle, toMember } from './convert';
import { assertCircleRoom } from './memberships';
import { LIMITS, MINUTE_MS, DAY_MS, requiredText } from './sanitize';
import { readJson, STORE_KEYS, writeJson } from './store';
import { rememberDisplayName } from './names';

/** Invite lifetime: 7 days minus 1 minute for clock skew (contract 3). */
export const INVITE_TTL_MS = 7 * DAY_MS - MINUTE_MS;

/** A code this device created (kept locally: invites cannot be listed). */
export interface LocalInvite {
  code: string;
  circleId: string;
  /** epoch ms */
  expiresAt: number;
  /** creator uid, so another account on this device never tries to delete it */
  uid: string;
}

export interface CreatedInvite {
  code: string;
  circleId: string;
  circleName: string;
  expiresAt: Date;
}

export interface InvitePreview {
  code: string;
  circleId: string;
  circleName: string;
}

const isLocalInvites = (v: unknown): v is LocalInvite[] =>
  Array.isArray(v) &&
  v.every(
    (x: unknown) =>
      typeof x === 'object' &&
      x !== null &&
      typeof (x as LocalInvite).code === 'string' &&
      typeof (x as LocalInvite).circleId === 'string' &&
      typeof (x as LocalInvite).expiresAt === 'number' &&
      typeof (x as LocalInvite).uid === 'string',
  );

function readInvites(): LocalInvite[] {
  return readJson(STORE_KEYS.invites, isLocalInvites, []);
}

function writeInvites(list: LocalInvite[]): void {
  writeJson(STORE_KEYS.invites, list);
}

/** Unexpired codes this device created for the circle, newest first. */
export function listLocalInvites(ctx: DataCtx, cid: string, now: number = Date.now()): LocalInvite[] {
  return readInvites()
    .filter((i) => i.uid === ctx.uid && i.circleId === cid && i.expiresAt > now)
    .sort((a, b) => b.expiresAt - a.expiresAt);
}

/**
 * Owner creates a fresh code for a live, non-demo circle. circleName is read from circles/{cid}
 * (must equal the current name). The code is remembered on this device.
 */
export async function createInvite(ctx: DataCtx, cid: string): Promise<CreatedInvite> {
  requireOnline();
  let circleName: string;
  try {
    const [circleSnap, meSnap] = await Promise.all([
      getDocFromServer(doc(ctx.db, 'circles', cid)),
      getDocFromServer(doc(ctx.db, 'circles', cid, 'members', ctx.uid)),
    ]);
    const circle = toCircle(cid, circleSnap.data());
    const me = toMember(ctx.uid, meSnap.data());
    if (!circle || !me) throw new DataError('permission', MESSAGES.notMember);
    if (circle.deleted) throw new DataError('invalid', MESSAGES.circleDeleted);
    if (circle.demo) throw new DataError('invalid', MESSAGES.demoNoInvite);
    if (me.role !== 'owner') throw new DataError('permission', MESSAGES.permission);
    circleName = circle.name;
  } catch (e) {
    throw toDataError(e);
  }

  // A clash with an existing code (another circle's) is denied (no invite updates); try a new code.
  for (let attempt = 0; ; attempt++) {
    const code = generateInviteCode();
    const expiresMs = Date.now() + INVITE_TTL_MS;
    try {
      await setDoc(doc(ctx.db, 'invites', code), {
        circleId: cid,
        circleName,
        createdBy: ctx.uid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromMillis(expiresMs),
      });
    } catch (e) {
      if (isPermissionDenied(e) && attempt < 2) continue;
      throw toDataError(e);
    }
    const now = Date.now();
    writeInvites([
      ...readInvites().filter((i) => i.expiresAt > now),
      { code, circleId: cid, expiresAt: expiresMs, uid: ctx.uid },
    ]);
    return { code, circleId: cid, circleName, expiresAt: new Date(expiresMs) };
  }
}

/** Revoke = delete invites/{code} (creator only). Forgets it locally even if already gone. */
export async function revokeInvite(ctx: DataCtx, code: string): Promise<void> {
  const c = normaliseInviteCode(code);
  try {
    await deleteDoc(doc(ctx.db, 'invites', c));
  } catch (e) {
    // A missing doc is denied (rules read resource.data): already gone, nothing to revoke.
    if (!isPermissionDenied(e)) throw toDataError(e);
  }
  writeInvites(readInvites().filter((i) => !(i.code === c && i.uid === ctx.uid)));
}

/** Deletes every code this device created for the circle (contract 5 after-batch, 9 step 2). */
export async function deleteLocalInvitesForCircle(ctx: DataCtx, cid: string): Promise<void> {
  const mine = readInvites().filter((i) => i.uid === ctx.uid && i.circleId === cid);
  for (const inv of mine) await revokeInvite(ctx, inv.code);
}

/**
 * Step 1 of joining (contract 4): read the invite by exact code. Expired, revoked, demo,
 * deleted-circle (permission-denied) and unknown (missing) codes give the same 'not-valid-code'.
 */
export async function lookupInvite(ctx: DataCtx, rawCode: string): Promise<InvitePreview> {
  const code = normaliseInviteCode(rawCode);
  const notValid = () => new DataError('not-valid-code', MESSAGES.codeNotValid);
  if (!isValidInviteCode(code)) throw notValid();
  requireOnline();
  let data: Record<string, unknown> | undefined;
  try {
    data = (await getDocFromServer(doc(ctx.db, 'invites', code))).data();
  } catch (e) {
    if (isPermissionDenied(e)) throw notValid();
    throw toDataError(e);
  }
  const circleId = data?.circleId;
  const circleName = data?.circleName;
  if (typeof circleId !== 'string' || typeof circleName !== 'string' || circleId === '' || circleName === '')
    throw notValid();
  return { code, circleId, circleName };
}

/**
 * Join with a code (contract 4): get the invite, then ONE batch with the member doc and the mirror.
 * Pass the preview from lookupInvite() to skip the second read ("Join <circleName>?" flow).
 * Already a member -> returns the existing membership (re-creates a lost mirror).
 */
export async function joinWithCode(
  ctx: DataCtx,
  rawCode: string,
  displayName: string,
  preview?: InvitePreview,
): Promise<Membership> {
  const name = requiredText(displayName, LIMITS.displayName, MESSAGES.nameRequired);
  const code = normaliseInviteCode(rawCode);
  const inv = preview?.code === code ? preview : await lookupInvite(ctx, code);
  const memberRef = doc(ctx.db, 'circles', inv.circleId, 'members', ctx.uid);
  const mirrorRef = doc(ctx.db, 'users', ctx.uid, 'memberships', inv.circleId);

  // Already a member? Members can read the circle doc; others are denied.
  try {
    const circle = toCircle(inv.circleId, (await getDocFromServer(doc(ctx.db, 'circles', inv.circleId))).data());
    const me = toMember(ctx.uid, (await getDocFromServer(memberRef)).data());
    if (circle && me) {
      if (circle.deleted) throw new DataError('not-valid-code', MESSAGES.codeNotValid);
      const mirror = { circleId: inv.circleId, name: circle.name, role: me.role };
      if (!(await getDoc(mirrorRef)).exists()) await setDoc(mirrorRef, mirror);
      rememberDisplayName(ctx, inv.circleId, me.displayName);
      return mirror;
    }
  } catch (e) {
    if (!isPermissionDenied(e)) throw toDataError(e);
  }

  await assertCircleRoom(ctx);
  const b = writeBatch(ctx.db);
  b.set(memberRef, { role: 'member', displayName: name, joinedAt: serverTimestamp(), inviteCode: code });
  b.set(mirrorRef, { circleId: inv.circleId, name: inv.circleName, role: 'member' });
  try {
    await b.commit();
  } catch (e) {
    // The invite read just succeeded, so a denial here is almost always a ban (contract 4).
    throw toDataError(e, MESSAGES.banned);
  }
  rememberDisplayName(ctx, inv.circleId, name);
  return { circleId: inv.circleId, name: inv.circleName, role: 'member' };
}
