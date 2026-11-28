/**
 * Entries in a time window for the count line ("12 notes from Maya and Leo"). One range read per
 * key (listEntriesBetween); the window is computed when the read starts, so "now" is fresh. State is
 * keyed by the inputs so a stale count for another window is never shown.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Entry } from '../../../model';
import type { DataCtx } from '../../../data/ctx';
import { toDataError, type DataError } from '../../../data/errors';
import { listEntriesBetween, type TimeWindow } from '../../../data/range';

const NONE: Entry[] = [];

export interface WindowEntries {
  entries: Entry[];
  /** The window of the last finished read (null while the first read runs). */
  window: TimeWindow | null;
  loading: boolean;
  error: DataError | null;
  /** Reads again with a fresh "now". */
  refresh: () => void;
}

interface Keyed {
  key: string | null;
  entries: Entry[];
  window: TimeWindow | null;
  error: DataError | null;
}

/**
 * `key` identifies the window choice (null = not ready, no read). `windowFor` must be memoised on
 * the same inputs as `key`.
 */
export function useWindowEntries(
  ctx: DataCtx | null,
  cid: string | null,
  key: string | null,
  windowFor: (now: Date) => TimeWindow,
): WindowEntries {
  const [nonce, setNonce] = useState(0);
  const fullKey = ctx && cid && key !== null ? `${ctx.uid}|${cid}|${key}|${nonce}` : null;
  const [state, setState] = useState<Keyed>({
    key: null,
    entries: NONE,
    window: null,
    error: null,
  });

  useEffect(() => {
    if (!ctx || !cid || fullKey === null) return undefined;
    let alive = true;
    const w = windowFor(new Date());
    listEntriesBetween(ctx, cid, w.from, w.to).then(
      (entries) => {
        if (alive) setState({ key: fullKey, entries, window: w, error: null });
      },
      (e: unknown) => {
        if (alive) setState({ key: fullKey, entries: NONE, window: w, error: toDataError(e) });
      },
    );
    return () => {
      alive = false;
    };
  }, [ctx, cid, fullKey, windowFor]);

  const refresh = useCallback(() => {
    setNonce((n) => n + 1);
  }, []);

  const current = fullKey !== null && state.key === fullKey;
  return {
    entries: current ? state.entries : NONE,
    window: current ? state.window : null,
    loading: fullKey !== null && !current,
    error: current ? state.error : null,
    refresh,
  };
}
