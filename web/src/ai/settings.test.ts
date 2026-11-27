import { describe, expect, it, vi } from 'vitest';
import {
  cleanPrivateWords,
  DEFAULT_SETTINGS,
  FIRST_CLOUD_USE_KEY,
  getSettings,
  hasFirstCloudUse,
  markFirstCloudUse,
  needsCloudConsent,
  parseSettings,
  PRIVATE_WORDS_MAX,
  saveSettings,
  SETTINGS_KEY,
  subscribeSettings,
  updateSettings,
} from './settings';

// localStorage is cleared after every test by src/test/setup.ts.

describe('PrivacySettings in localStorage (F6)', () => {
  it('defaults: smart, ask, no private words', () => {
    expect(DEFAULT_SETTINGS).toEqual({ mode: 'smart', cloudConsent: 'ask', privateWords: [] });
    expect(getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('corrupt storage -> defaults', () => {
    for (const raw of ['{not json', 'null', '[]', '42', '"smart"']) {
      localStorage.setItem(SETTINGS_KEY, raw);
      expect(getSettings()).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('invalid fields fall back one by one', () => {
    expect(
      parseSettings(JSON.stringify({ mode: 'cloud', cloudConsent: 'always', privateWords: 'x' })),
    ).toEqual({ mode: 'smart', cloudConsent: 'always', privateWords: [] });
    expect(parseSettings(JSON.stringify({ mode: 'private', cloudConsent: 'never' }))).toEqual({
      mode: 'private',
      cloudConsent: 'ask',
      privateWords: [],
    });
  });

  it('private words: trimmed, deduped (case-insensitive), blanks/non-strings/over-long dropped, capped', () => {
    expect(
      cleanPrivateWords([' Ward 7 ', 'ward 7', '', 3, null, 'x'.repeat(101), 'Dr Khan']),
    ).toEqual(['Ward 7', 'Dr Khan']);
    const many = Array.from({ length: 150 }, (_, i) => `w${String(i)}`);
    expect(cleanPrivateWords(many)).toHaveLength(PRIVATE_WORDS_MAX);
  });

  it('save/get round trip, update patch, stable identity for useSyncExternalStore', () => {
    const saved = saveSettings({
      mode: 'private',
      cloudConsent: 'always',
      privateWords: ['Ward 7'],
    });
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '')).toEqual(saved);
    expect(getSettings()).toEqual(saved);
    expect(getSettings()).toBe(getSettings());
    expect(updateSettings({ mode: 'smart' })).toEqual({ ...saved, mode: 'smart' });
  });

  it('subscribers are notified on save and on the storage event; unsubscribe works', () => {
    const fn = vi.fn();
    const off = subscribeSettings(fn);
    updateSettings({ cloudConsent: 'always' });
    expect(fn).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new StorageEvent('storage', { key: SETTINGS_KEY }));
    expect(fn).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new StorageEvent('storage', { key: 'other' }));
    expect(fn).toHaveBeenCalledTimes(2);
    off();
    updateSettings({ cloudConsent: 'ask' });
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('first cloud use on this device (F6)', () => {
  it('starts unset; markFirstCloudUse sets it', () => {
    expect(hasFirstCloudUse()).toBe(false);
    markFirstCloudUse();
    expect(hasFirstCloudUse()).toBe(true);
    expect(localStorage.getItem(FIRST_CLOUD_USE_KEY)).toBe('1');
  });

  it('consent is needed for "ask" always, and for "always" until the first cloud use', () => {
    const ask = { ...DEFAULT_SETTINGS, cloudConsent: 'ask' as const };
    const always = { ...DEFAULT_SETTINGS, cloudConsent: 'always' as const };
    expect(needsCloudConsent(ask)).toBe(true);
    expect(needsCloudConsent(always)).toBe(true);
    markFirstCloudUse();
    expect(needsCloudConsent(ask)).toBe(true);
    expect(needsCloudConsent(always)).toBe(false);
  });
});
