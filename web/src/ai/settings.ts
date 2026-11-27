/**
 * Settings > AI privacy (MASTER_GUIDE 5.2 F6). Stored locally per device in localStorage,
 * validated on every read (corrupt or missing -> defaults). Never synced.
 *
 * F6 reading (documented in the report / DECISIONS): "First cloud use on a device shows the consent
 * sheet with the exact text that will be sent" applies even when Cloud consent is "Always allow".
 * The device flag is set only after the user taps "Send with names hidden" (a real first cloud
 * use). "Save as plain note" leaves it unset, so the next cloud attempt asks again.
 *
 * Tiny subscribe/notify so React can re-render (useSyncExternalStore(subscribeSettings,
 * getSettings)); getSettings() returns the same object until the value changes.
 */
import type { CloudConsentPref, PrivacyMode, PrivacySettings } from '../model';

export const SETTINGS_KEY = 'carerelay.privacy.v1';
export const FIRST_CLOUD_USE_KEY = 'carerelay.firstCloudUse.v1';

/** Private words list limits (6.6 step 1). */
export const PRIVATE_WORDS_MAX = 100;
export const PRIVATE_WORD_MAX_CHARS = 100;

export const DEFAULT_SETTINGS: Readonly<PrivacySettings> = Object.freeze({
  mode: 'smart',
  cloudConsent: 'ask',
  privateWords: [],
});

const MODES: readonly PrivacyMode[] = ['smart', 'private'];
const CONSENTS: readonly CloudConsentPref[] = ['ask', 'always'];

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // access can throw when storage is disabled
  }
}

function read(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    const s = storage();
    if (!s) return;
    if (value === null) s.removeItem(key);
    else s.setItem(key, value);
  } catch {
    // quota / disabled storage: keep working with the in-memory value
  }
}

/** Trim, drop blanks/non-strings/over-long words, dedupe case-insensitively, cap the count. */
export function cleanPrivateWords(words: unknown): string[] {
  if (!Array.isArray(words)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    if (out.length >= PRIVATE_WORDS_MAX) break;
    if (typeof w !== 'string') continue;
    const t = w.trim();
    if (t === '' || t.length > PRIVATE_WORD_MAX_CHARS) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t);
  }
  return out;
}

/** Validates an unknown value; anything malformed falls back to the default per field. */
export function parseSettings(raw: string | null): PrivacySettings {
  if (raw === null) return { ...DEFAULT_SETTINGS, privateWords: [] };
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_SETTINGS, privateWords: [] };
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    return { ...DEFAULT_SETTINGS, privateWords: [] };
  }
  const o = v as Record<string, unknown>;
  return {
    mode: MODES.includes(o.mode as PrivacyMode) ? (o.mode as PrivacyMode) : DEFAULT_SETTINGS.mode,
    cloudConsent: CONSENTS.includes(o.cloudConsent as CloudConsentPref)
      ? (o.cloudConsent as CloudConsentPref)
      : DEFAULT_SETTINGS.cloudConsent,
    privateWords: cleanPrivateWords(o.privateWords),
  };
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: PrivacySettings | undefined;

function notify(): void {
  for (const l of listeners) l();
}

/** Current settings (validated). Same object identity while the stored value is unchanged. */
export function getSettings(): PrivacySettings {
  const raw = read(SETTINGS_KEY);
  if (cached && raw === cachedRaw) return cached;
  cachedRaw = raw;
  cached = parseSettings(raw);
  return cached;
}

/** Validates and stores the settings, then notifies subscribers. Returns what was stored. */
export function saveSettings(next: PrivacySettings): PrivacySettings {
  const clean = parseSettings(JSON.stringify(next));
  const raw = JSON.stringify(clean);
  write(SETTINGS_KEY, raw);
  cachedRaw = read(SETTINGS_KEY) ?? raw;
  cached = clean;
  notify();
  return clean;
}

export function updateSettings(patch: Partial<PrivacySettings>): PrivacySettings {
  return saveSettings({ ...getSettings(), ...patch });
}

function onStorage(e: StorageEvent): void {
  if (e.key === null || e.key === SETTINGS_KEY || e.key === FIRST_CLOUD_USE_KEY) notify();
}

/** Subscribe to changes (this tab and, via the storage event, other tabs). Returns unsubscribe. */
export function subscribeSettings(listener: () => void): () => void {
  if (listeners.size === 0 && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/** True once the user has accepted the consent sheet for a cloud call on this device. */
export function hasFirstCloudUse(): boolean {
  return read(FIRST_CLOUD_USE_KEY) === '1';
}

export function markFirstCloudUse(): void {
  write(FIRST_CLOUD_USE_KEY, '1');
  notify();
}

/** F6: ask when the preference is "Ask every time", or always on the first cloud use. */
export function needsCloudConsent(settings: PrivacySettings): boolean {
  return settings.cloudConsent === 'ask' || !hasFirstCloudUse();
}
