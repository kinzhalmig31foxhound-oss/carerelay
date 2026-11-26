/**
 * Manual theme toggle (MASTER_GUIDE 11.1): 'system' follows prefers-color-scheme;
 * 'light' / 'dark' set <html data-theme>. The choice is stored only on this device.
 */
export type ThemePreference = 'system' | 'light' | 'dark';

const STORAGE_KEY = 'carerelay.theme';

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function getStoredTheme(): ThemePreference {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return isThemePreference(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function applyTheme(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
) {
  if (preference === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', preference);
}

export function setTheme(preference: ThemePreference) {
  try {
    if (preference === 'system') window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Storage unavailable (private mode): still apply for this session.
  }
  applyTheme(preference);
}

export function applyStoredTheme() {
  applyTheme(getStoredTheme());
}
