// React hooks over the live subscriptions. Every hook unsubscribes on unmount or when its inputs
// change, and returns model types. State is keyed by the inputs so a stale list from the previous
// circle is never shown (no synchronous setState inside effects).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Unsubscribe } from 'firebase/firestore';
import type { Circle, Digest, Entry, Handoff, Member, Membership } from '../model';
import { getDataCtx, type DataCtx } from './ctx';
import { toDataError, type DataError } from './errors';
import { subscribeCircle, subscribeMembers } from './circles';
import { subscribeDigests } from './digests';
import { PAGE_SIZE, subscribeEntries, type EntriesSubscription } from './entries';
import { subscribeHandoffs } from './handoffs';
import { subscribeMemberships } from './memberships';

export interface LiveState<T> {
  data: T;
  /** true until the first snapshot (or error) for the current inputs arrives. */
  loading: boolean;
  error: DataError | null;
  /** true while the data comes from the local cache only (offline). */
  fromCache: boolean;
}

export type Starter<T> = (
  push: (data: T, fromCache: boolean) => void,
  fail: (error: DataError) => void,
) => Unsubscribe;

interface Keyed<T> {
  key: string | null;
  data: T;
  error: DataError | null;
  fromCache: boolean;
}

/**
 * Generic live hook. `key` identifies the inputs (null = idle). `initial` must be a stable value
 * (module constant). `start` must be memoised (useCallback) on the same inputs as `key`.
 */
export function useLive<T>(key: string | null, initial: T, start: Starter<T> | null): LiveState<T> {
  const [state, setState] = useState<Keyed<T>>({ key: null, data: initial, error: null, fromCache: false });
  useEffect(() => {
    if (key === null || !start) return undefined;
    return start(
      (data, fromCache) => {
        setState({ key, data, error: null, fromCache });
      },
      (error) => {
        setState((s) => ({ key, data: s.key === key ? s.data : initial, error, fromCache: s.fromCache }));
      },
    );
  }, [key, start, initial]);
  const current = key !== null && state.key === key;
  return {
    data: current ? state.data : initial,
    loading: key !== null && !current,
    error: current ? state.error : null,
    fromCache: current && state.fromCache,
  };
}

const NO_MEMBERSHIPS: Membership[] = [];
const NO_MEMBERS: Member[] = [];
const NO_HANDOFFS: Handoff[] = [];
const NO_DIGESTS: Digest[] = [];
const NO_ENTRIES: Entry[] = [];

/** App data context (initFirebase + anonymous sign-in). */
export function useDataCtx(): { ctx: DataCtx | null; error: DataError | null } {
  const [state, setState] = useState<{ ctx: DataCtx | null; error: DataError | null }>({ ctx: null, error: null });
  useEffect(() => {
    let alive = true;
    getDataCtx().then(
      (ctx) => {
        if (alive) setState({ ctx, error: null });
      },
      (e: unknown) => {
        if (alive) setState({ ctx: null, error: toDataError(e) });
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** The user's circles (switcher). */
export function useMemberships(ctx: DataCtx | null): LiveState<Membership[]> {
  const start = useCallback<Starter<Membership[]>>(
    (push, fail) => {
      if (!ctx) return () => undefined;
      return subscribeMemberships(ctx, (list, meta) => { push(list, meta.fromCache); }, fail);
    },
    [ctx],
  );
  return useLive(ctx ? `m|${ctx.uid}` : null, NO_MEMBERSHIPS, ctx ? start : null);
}

/** The circle doc. data.deleted === true -> "This circle was deleted by its owner". */
export function useCircle(ctx: DataCtx | null, cid: string | null): LiveState<Circle | null> {
  const start = useCallback<Starter<Circle | null>>(
    (push, fail) => {
      if (!ctx || !cid) return () => undefined;
      return subscribeCircle(ctx, cid, (c) => { push(c, false); }, fail);
    },
    [ctx, cid],
  );
  return useLive(ctx && cid ? `c|${ctx.uid}|${cid}` : null, null, ctx && cid ? start : null);
}

export function useMembers(ctx: DataCtx | null, cid: string | null): LiveState<Member[]> {
  const start = useCallback<Starter<Member[]>>(
    (push, fail) => {
      if (!ctx || !cid) return () => undefined;
      return subscribeMembers(ctx, cid, (list) => { push(list, false); }, fail);
    },
    [ctx, cid],
  );
  return useLive(ctx && cid ? `mm|${ctx.uid}|${cid}` : null, NO_MEMBERS, ctx && cid ? start : null);
}

export function useHandoffs(ctx: DataCtx | null, cid: string | null): LiveState<Handoff[]> {
  const start = useCallback<Starter<Handoff[]>>(
    (push, fail) => {
      if (!ctx || !cid) return () => undefined;
      return subscribeHandoffs(ctx, cid, (list, meta) => { push(list, meta.fromCache); }, fail);
    },
    [ctx, cid],
  );
  return useLive(ctx && cid ? `h|${ctx.uid}|${cid}` : null, NO_HANDOFFS, ctx && cid ? start : null);
}

export function useDigests(ctx: DataCtx | null, cid: string | null): LiveState<Digest[]> {
  const start = useCallback<Starter<Digest[]>>(
    (push, fail) => {
      if (!ctx || !cid) return () => undefined;
      return subscribeDigests(ctx, cid, (list, meta) => { push(list, meta.fromCache); }, fail);
    },
    [ctx, cid],
  );
  return useLive(ctx && cid ? `d|${ctx.uid}|${cid}` : null, NO_DIGESTS, ctx && cid ? start : null);
}

export interface EntriesHookState extends LiveState<Entry[]> {
  hasMore: boolean;
  loadingEarlier: boolean;
  /** Loads the next 50 older entries. Resolves to whether more may exist. */
  loadEarlier: () => Promise<boolean>;
}

interface EntriesKeyed {
  key: string | null;
  entries: Entry[];
  fromCache: boolean;
  hasMore: boolean;
  error: DataError | null;
}

/** Live timeline for a circle, newest first, 50 per page with "Load earlier" (F2). */
export function useEntries(ctx: DataCtx | null, cid: string | null, pageSize: number = PAGE_SIZE): EntriesHookState {
  const key = ctx && cid ? `e|${ctx.uid}|${cid}|${pageSize}` : null;
  const [state, setState] = useState<EntriesKeyed>({
    key: null,
    entries: NO_ENTRIES,
    fromCache: false,
    hasMore: false,
    error: null,
  });
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const subRef = useRef<EntriesSubscription | null>(null);

  useEffect(() => {
    if (!ctx || !cid) return undefined;
    const k = `e|${ctx.uid}|${cid}|${pageSize}`;
    const sub = subscribeEntries(
      ctx,
      cid,
      (s) => {
        setState({ key: k, entries: s.entries, fromCache: s.fromCache, hasMore: s.hasMore, error: null });
      },
      (error) => {
        setState((prev) => ({
          key: k,
          entries: prev.key === k ? prev.entries : NO_ENTRIES,
          fromCache: prev.fromCache,
          hasMore: false,
          error,
        }));
      },
      pageSize,
    );
    subRef.current = sub;
    return () => {
      sub.unsubscribe();
      if (subRef.current === sub) subRef.current = null;
    };
  }, [ctx, cid, pageSize]);

  const loadEarlier = useCallback(async (): Promise<boolean> => {
    const sub = subRef.current;
    if (!sub) return false;
    setLoadingEarlier(true);
    try {
      return await sub.loadEarlier();
    } finally {
      setLoadingEarlier(false);
    }
  }, []);

  const current = key !== null && state.key === key;
  return {
    data: current ? state.entries : NO_ENTRIES,
    loading: key !== null && !current,
    error: current ? state.error : null,
    fromCache: current && state.fromCache,
    hasMore: current && state.hasMore,
    loadingEarlier,
    loadEarlier,
  };
}

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

/** Browser online flag for the "Offline -- changes will sync" banner (F2). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}
