import { describe, expect, it } from 'vitest';
import { applyStoredTheme, getStoredTheme, setTheme } from './theme';

describe('theme toggle (data-theme)', () => {
  it('defaults to system (no data-theme attribute)', () => {
    expect(getStoredTheme()).toBe('system');
    applyStoredTheme();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('stores and applies dark / light, and system clears it', () => {
    setTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(getStoredTheme()).toBe('dark');
    setTheme('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    setTheme('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(getStoredTheme()).toBe('system');
  });

  it('ignores unknown stored values', () => {
    window.localStorage.setItem('carerelay.theme', 'neon');
    expect(getStoredTheme()).toBe('system');
  });
});
