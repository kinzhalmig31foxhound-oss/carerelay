// Care entries and the shared timeline (guide 5.2 F2, 8.2; contract 7, 7a).
// Writes apply to the local cache at once (optimistic, offline) and report the server result via
// WriteResult.synced. The timeline is live and paginated with document cursors.
import {
  collection,
  deleteDoc,
  doc,
  endAt,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { CareItem } from '../ai/types';
import type { Entry, Source } from '../model';
import type { DataCtx, WriteResult } from './ctx';
import { DataError, MESSAGES, toDataError } from './errors';
import { toEntry } from './convert';
import { getOwnDisplayName } from './names';
import { checkOccurredAt, cleanItems, cleanStrings, LIMITS, optionalText } from './sanitize';
import { settle } from './sync';

export const PAGE_SIZE = 50;
/** Offline: an older page shows what the cache has after this long. */
export const OLDER_PAGE_TIMEOUT_MS = 8000;

export type EntrySource = Exclude<Source, 'seed'>;

export interface NewEntry {
  occurredAt: Date;
  items: readonly CareItem[];
  followUps: readonly string[];
  redFlag: boolean;
  source: EntrySource;
  modelVersion: string;
  /** Only when "Keep my original note" is on. */
  rawNote?: string;
}

export interface EntryEdit {
  items: readonly CareItem[];
  followUps: readonly string[];
  redFlag: boolean;
}

const ENTRY_SOURCES: readonly EntrySource[] = ['on_device', 'cloud', 'none'];

function entriesRef(ctx: DataCtx, cid: string) {
  return collection(ctx.db, 'circles', cid, 'entries');
}

/** Clipped lists; throws 'invalid' when nothing is left to save. */
export function cleanEntryContent(items: unknown, followUps: unknown): { items: CareItem[]; followUps: string[] } {
  const cleanI = cleanItems(items);
  const cleanF = cleanStrings(followUps, LIMITS.followUp, LIMITS.followUps);
  if (cleanI.length === 0 && cleanF.length === 0) throw new DataError('invalid', MESSAGES.emptyEntry);
  return { items: cleanI, followUps: cleanF };
}

/**
 * Builds the exact entry doc (contract 7). Pure apart from serverTimestamp(); exported for tests.
 * authorName must be the author's own member displayName.
 */
export function buildEntryDoc(uid: string, authorName: string, input: NewEntry, now: number = Date.now()) {
  if (!ENTRY_SOURCES.includes(input.source)) throw new DataError('invalid', MESSAGES.unknown);
  checkOccurredAt(input.occurredAt, now);
  const { items, followUps } = cleanEntryContent(input.items, input.followUps);
  const data: Record<string, unknown> = {
    authorUid: uid,
    authorName,
    createdAt: serverTimestamp(),
    occurredAt: Timestamp.fromDate(input.occurredAt),
    items,
    followUps,
    redFlag: input.redFlag,
    source: input.source,
    modelVersion: optionalText(input.modelVersion, LIMITS.modelVersion),
    edited: false,
  };
  if (input.rawNote !== undefined) data.rawNote = optionalText(input.rawNote, LIMITS.rawNote);
  return data;
}

/** Adds an entry as the signed-in user. Visible in the timeline at once (pending: true). */
export async function addEntry(ctx: DataCtx, cid: string, input: NewEntry): Promise<WriteResult> {
  const authorName = await getOwnDisplayName(ctx, cid);
  const data = buildEntryDoc(ctx.uid, authorName, input);
  const ref = doc(entriesRef(ctx, cid));
  return { id: ref.id, synced: settle(setDoc(ref, data)) };
}

/** Author only: replaces items, followUps and redFlag, sets edited: true (nothing else). */
export function updateEntry(ctx: DataCtx, cid: string, eid: string, edit: EntryEdit): WriteResult {
  const { items, followUps } = cleanEntryContent(edit.items, edit.followUps);
  const write = updateDoc(doc(entriesRef(ctx, cid), eid), {
    items,
    followUps,
    redFlag: edit.redFlag,
    edited: true,
  });
  return { id: eid, synced: settle(write, MESSAGES.editOwnOnly) };
}

/** Author or owner. */
export function deleteEntry(ctx: DataCtx, cid: string, eid: string): WriteResult {
  return { id: eid, synced: settle(deleteDoc(doc(entriesRef(ctx, cid), eid)), MESSAGES.editOwnOnly) };
}

/* ---------------- Timeline subscription ---------------- */

export interface EntriesState {
  /** Newest first (occurredAt desc). */
  entries: Entry[];
  /** true while any part of the list comes from the local cache only (offline banner). */
  fromCache: boolean;
  /** true when "Load earlier" may return more. */
  hasMore: boolean;
}

export interface EntriesSubscription {
  unsubscribe: Unsubscribe;
  /** Loads the next older page. Resolves to whether even older entries may exist. */
  loadEarlier: () => Promise<boolean>;
}

interface Segment {
  /** startAfter cursor (null = from the newest). */
  start: QueryDocumentSnapshot | null;
  /** endAt cursor (null = open page with limit(pageSize)). */
  end: QueryDocumentSnapshot | null;
  unsub: Unsubscribe | null;
  docs: QueryDocumentSnapshot[];
  fromCache: boolean;
  ready: boolean;
}

/**
 * Live timeline: orderBy(occurredAt desc) + limit(pageSize) (guide 8.2). "Load earlier" pins the
 * current oldest page with endAt(<its last doc>) and opens the next page with startAfter(<that doc>),
 * so pages never gap or overlap while new entries arrive, and every page stays live.
 */
export function subscribeEntries(
  ctx: DataCtx,
  cid: string,
  onData: (state: EntriesState) => void,
  onError: (error: DataError) => void,
  pageSize: number = PAGE_SIZE,
): EntriesSubscription {
  const col = entriesRef(ctx, cid);
  const segments: Segment[] = [];
  let closed = false;
  let loading: Promise<boolean> | null = null;

  const buildQuery = (seg: Segment) => {
    const cs: QueryConstraint[] = [orderBy('occurredAt', 'desc')];
    if (seg.start) cs.push(startAfter(seg.start));
    cs.push(seg.end ? endAt(seg.end) : limit(pageSize));
    return query(col, ...cs);
  };

  const hasMore = () => {
    const last = segments[segments.length - 1];
    return !!last && last.ready && last.end === null && last.docs.length >= pageSize;
  };

  const emit = () => {
    if (closed || !segments.every((s) => s.ready)) return;
    const seen = new Set<string>();
    const entries: Entry[] = [];
    for (const seg of segments) {
      for (const d of seg.docs) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        const e = toEntry(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites);
        if (e) entries.push(e);
      }
    }
    onData({ entries, fromCache: segments.some((s) => s.fromCache), hasMore: hasMore() });
  };

  const timers = new Set<ReturnType<typeof setTimeout>>();

  /**
   * `waitForServer` (older pages only): a cache-only first snapshot may hold just part of the page
   * (the cache only has what was listened to before), so the page counts as loaded when the server
   * answered, the cache already had a full page, or after OLDER_PAGE_TIMEOUT_MS (offline).
   */
  const listen = (seg: Segment, waitForServer: boolean, onFirst?: () => void) => {
    let first = true;
    const markReady = () => {
      if (!first) return;
      first = false;
      seg.ready = true;
      onFirst?.();
    };
    const previous = seg.unsub;
    if (waitForServer) {
      const t = setTimeout(() => {
        timers.delete(t);
        markReady();
        emit();
      }, OLDER_PAGE_TIMEOUT_MS);
      timers.add(t);
    }
    seg.unsub = onSnapshot(
      buildQuery(seg),
      { includeMetadataChanges: true },
      (snap) => {
        seg.docs = snap.docs;
        seg.fromCache = snap.metadata.fromCache;
        if (!waitForServer || !snap.metadata.fromCache || snap.docs.length >= pageSize) markReady();
        emit();
      },
      (e) => {
        if (!closed) onError(toDataError(e, MESSAGES.notMember));
        markReady();
      },
    );
    // Keep the old docs on screen until the replacement listener delivers.
    previous?.();
  };

  const head: Segment = { start: null, end: null, unsub: null, docs: [], fromCache: true, ready: false };
  segments.push(head);
  listen(head, false);

  const loadEarlier = (): Promise<boolean> => {
    if (loading) return loading;
    const last = segments[segments.length - 1];
    if (closed || !last || !hasMore()) return Promise.resolve(false);
    const anchor = last.docs[last.docs.length - 1];
    if (!anchor) return Promise.resolve(false);
    loading = new Promise<boolean>((resolve) => {
      last.end = anchor;
      listen(last, false);
      const next: Segment = { start: anchor, end: null, unsub: null, docs: [], fromCache: true, ready: false };
      segments.push(next);
      listen(next, true, () => {
        loading = null;
        resolve(hasMore());
      });
    });
    return loading;
  };

  return {
    unsubscribe: () => {
      closed = true;
      for (const t of timers) clearTimeout(t);
      timers.clear();
      for (const s of segments) s.unsub?.();
    },
    loadEarlier,
  };
}
