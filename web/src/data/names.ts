// Own member displayName per circle (contract 7 / L2: authorName must be EXACTLY this value).
// Read once per circle and cached in memory; also filled by create/join and the members listener.
import { doc, getDoc } from 'firebase/firestore';
import type { DataCtx } from './ctx';
import { DataError, MESSAGES, toDataError } from './errors';
import { toMember } from './convert';

const cache = new Map<string, string>();
const key = (ctx: DataCtx, cid: string) => `${ctx.uid}|${cid}`;

export function rememberDisplayName(ctx: DataCtx, cid: string, displayName: string): void {
  cache.set(key(ctx, cid), displayName);
}

export function forgetDisplayName(ctx: DataCtx, cid: string): void {
  cache.delete(key(ctx, cid));
}

/** Tests only. */
export function clearDisplayNameCache(): void {
  cache.clear();
}

/** Own displayName in circles/{cid}/members/{uid}. Uses the local cache when offline. */
export async function getOwnDisplayName(ctx: DataCtx, cid: string): Promise<string> {
  const hit = cache.get(key(ctx, cid));
  if (hit !== undefined) return hit;
  let name: string | undefined;
  try {
    name = toMember(ctx.uid, (await getDoc(doc(ctx.db, 'circles', cid, 'members', ctx.uid))).data())
      ?.displayName;
  } catch (e) {
    throw toDataError(e, MESSAGES.notMember);
  }
  if (!name) throw new DataError('permission', MESSAGES.notMember);
  cache.set(key(ctx, cid), name);
  return name;
}
