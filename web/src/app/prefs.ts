/**
 * Small device-local preferences (never synced): "Keep my original note" (10.8, off by default).
 * React: useKeepOriginal() re-renders on change.
 */
import { useSyncExternalStore } from 'react';

export const KEEP_ORIGINAL_KEY = 'carerelay.keepOriginal.v1';

const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEEP_ORIGINAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function getKeepOriginal(): boolean {
  return read();
}

export function setKeepOriginal(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEEP_ORIGINAL_KEY, '1');
    else localStorage.removeItem(KEEP_ORIGINAL_KEY);
  } catch {
    // storage disabled: the preference simply stays off
  }
  listeners.forEach((l) => {
    l();
  });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useKeepOriginal(): boolean {
  return useSyncExternalStore(subscribe, read, () => false);
}
