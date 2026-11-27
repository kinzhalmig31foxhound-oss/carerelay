// Demo circle (guide 5.2 F5; contract 7 seed source, 11 batch size). All data is fictional.
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import demoSeed from '../../../shared/demo-seed.json';
import type { Circle } from '../model';
import type { CareItem } from '../ai/types';
import { createCircle } from './circles';
import { getDataCtx, type DataCtx } from './ctx';
import { toCircle } from './convert';
import { toDataError } from './errors';
import { listMemberships } from './memberships';
import { ensureProfile, setActiveCircle } from './profile';
import { cleanItems, cleanStrings, LIMITS, MINUTE_MS } from './sanitize';
import { readJson, STORE_KEYS, writeJson } from './store';
import { chunk } from './sync';

/** At most 6 seed entries per batch (contract 7 and 11). */
export const SEED_BATCH = 6;
export const DEMO_BANNER = demoSeed.banner;
export const DEMO_CIRCLE_NAME = demoSeed.circle.name;
export const DEMO_DEFAULT_NAME = 'Guest';
const SEEDED_KEY = STORE_KEYS.demoSeeded;

export interface SeedEntry {
  id: string;
  minutesAgo: number;
  authorName: string;
  items: CareItem[];
  followUps: string[];
  redFlag: boolean;
}

/** The 18 seed entries with stable ids (seed-01..seed-18), validated and clipped. */
export function seedEntries(): SeedEntry[] {
  return demoSeed.entries.map((e, i) => ({
    id: `seed-${String(i + 1).padStart(2, '0')}`,
    minutesAgo: Math.max(0, Math.min(e.minutesAgo, 3 * 24 * 60)),
    authorName: e.authorName.slice(0, LIMITS.displayName),
    items: cleanItems(e.items),
    followUps: cleanStrings(e.followUps, LIMITS.followUp, LIMITS.followUps),
    redFlag: e.redFlag,
  }));
}

/** Seed entry doc (contract 7): authorUid = creator, persona authorName, source 'seed'. */
export function buildSeedDoc(uid: string, e: SeedEntry, now: number = Date.now()) {
  return {
    authorUid: uid,
    authorName: e.authorName,
    createdAt: serverTimestamp(),
    occurredAt: Timestamp.fromMillis(now - e.minutesAgo * MINUTE_MS),
    items: e.items,
    followUps: e.followUps,
    redFlag: e.redFlag,
    source: 'seed',
    modelVersion: '',
    edited: false,
  };
}

const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** The user's live demo circle (one they created), if any. */
export async function findDemoCircle(ctx: DataCtx): Promise<Circle | null> {
  for (const m of await listMemberships(ctx)) {
    if (m.role !== 'owner') continue;
    try {
      const c = toCircle(m.circleId, (await getDocFromServer(doc(ctx.db, 'circles', m.circleId))).data());
      if (c && c.demo && !c.deleted && c.createdBy === ctx.uid) return c;
    } catch {
      // not readable: skip
    }
  }
  return null;
}

/** Writes the seed entries that are missing (resume-safe), at most 6 per batch. */
async function writeSeed(ctx: DataCtx, cid: string): Promise<void> {
  const col = collection(ctx.db, 'circles', cid, 'entries');
  const existing = new Set((await getDocsFromServer(col)).docs.map((d) => d.id));
  const now = Date.now();
  const missing = seedEntries().filter((e) => !existing.has(e.id));
  await Promise.all(
    chunk(missing, SEED_BATCH).map((part) => {
      const b = writeBatch(ctx.db);
      for (const e of part) b.set(doc(col, e.id), buildSeedDoc(ctx.uid, e, now));
      return b.commit();
    }),
  );
  writeJson(SEEDED_KEY, [...readJson(SEEDED_KEY, isStringList, []), cid]);
}

/**
 * "Try the demo circle": signs in anonymously (if needed), creates "Demo -- Grandpa Joe
 * (fictional)" with demo: true, seeds 18 entries over the last 3 days and makes it active.
 * Idempotent: an existing demo circle of this user is returned (and finished if seeding was cut off).
 */
export async function seedDemoCircle(ctx?: DataCtx, displayName: string = DEMO_DEFAULT_NAME): Promise<Circle> {
  const c = ctx ?? (await getDataCtx());
  try {
    await ensureProfile(c, displayName);
    let circle = await findDemoCircle(c);
    if (!circle) {
      circle = await createCircle(c, {
        name: demoSeed.circle.name,
        recipientAlias: demoSeed.circle.recipientAlias,
        displayName,
        demo: true,
      });
      await writeSeed(c, circle.id);
    } else if (!readJson(SEEDED_KEY, isStringList, []).includes(circle.id)) {
      await writeSeed(c, circle.id);
    }
    void setActiveCircle(c, circle.id).synced;
    return circle;
  } catch (e) {
    throw toDataError(e);
  }
}
