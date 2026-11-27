// Helpers for writes that apply locally first (persistent cache) and confirm later.
import { DataError, toDataError } from './errors';

/**
 * Wraps a commit promise so it never rejects: resolves null on server ack, or the mapped DataError.
 * The local cache already has the write, so the UI shows it at once (optimistic, works offline).
 */
export function settle(commit: Promise<unknown>, permissionMessage?: string): Promise<DataError | null> {
  return commit.then(
    () => null,
    (e: unknown) => toDataError(e, permissionMessage),
  );
}

/** Splits a list into chunks of at most `size`. */
export function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function isDataError(e: unknown): e is DataError {
  return e instanceof DataError;
}
