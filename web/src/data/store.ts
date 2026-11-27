// Small local key-value store for device-only state (contract 3 and 9): invite codes this device
// created, and circles whose delete is still pending. Uses window.localStorage when it works,
// otherwise an in-memory map (Node test runs, private-mode browsers that throw on access).
// Nothing secret is stored here: codes, expiry times and circle ids only.

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function detect(): KeyValueStore {
  try {
    const ls = (globalThis as { localStorage?: Partial<KeyValueStore> }).localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function') {
      const probe = '__carerelay_probe__';
      ls.setItem(probe, '1');
      (ls as KeyValueStore).removeItem(probe);
      return ls as KeyValueStore;
    }
  } catch {
    // fall through to memory
  }
  return memoryStore();
}

let store: KeyValueStore | undefined;

export function localStore(): KeyValueStore {
  store ??= detect();
  return store;
}

/** Tests only: swap the backing store (pass undefined to re-detect). */
export function setLocalStore(next: KeyValueStore | undefined): void {
  store = next;
}

export function readJson<T>(key: string, isValid: (v: unknown) => v is T, fallback: T): T {
  try {
    const raw = localStore().getItem(key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStore().setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: nothing else we can do; callers treat local state as best effort.
  }
}

export const STORE_KEYS = {
  invites: 'carerelay.invites.v1',
  pendingDelete: 'carerelay.pendingDelete.v1',
  activeCircle: 'carerelay.activeCircle.v1',
  demoSeeded: 'carerelay.demoSeeded.v1',
} as const;
