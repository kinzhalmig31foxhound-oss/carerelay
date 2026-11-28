import { afterEach, describe, expect, it } from 'vitest';
import { strings } from '../../../strings';
import { publishTimeline } from './timeline-store';
import { isSameLocalDay, timeAgo } from './time';
import { aiModeFor } from './useAiMode';
import { entryHref } from './useEntryHost';

const ago = strings.app.log.ago;
const now = new Date(2026, 10, 28, 15, 0);
const minus = (ms: number) => new Date(now.getTime() - ms);

afterEach(() => {
  publishTimeline(null);
});

describe('timeAgo (10.2 last-handoff link)', () => {
  it.each([
    [minus(10_000), ago.justNow],
    [minus(5 * 60_000), ago.minutes(5)],
    [minus(2 * 3_600_000 - 1), ago.hours(1)],
    [minus(2 * 3_600_000), ago.hours(2)],
    [new Date(2026, 10, 27, 9, 0), ago.yesterday],
    [new Date(2026, 10, 25, 18, 0), ago.days(3)],
    [new Date(now.getTime() + 60_000), ago.justNow],
  ])('%s -> %s', (then, expected) => {
    expect(timeAgo(then, now)).toBe(expected);
  });

  it('isSameLocalDay compares local calendar days', () => {
    expect(isSameLocalDay(new Date(2026, 10, 28, 0, 0), new Date(2026, 10, 28, 23, 59))).toBe(true);
    expect(isSameLocalDay(new Date(2026, 10, 27, 23, 59), new Date(2026, 10, 28, 0, 0))).toBe(
      false,
    );
  });
});

describe('aiModeFor (10.2 AI mode chip, 6.2 order)', () => {
  it('on-device wins whenever the model is available', () => {
    expect(aiModeFor('available', 'smart')).toBe('on_device');
    expect(aiModeFor('available', 'private')).toBe('on_device');
  });
  it('otherwise cloud in Smart mode and no AI in Private mode', () => {
    for (const state of ['downloadable', 'downloading', 'unavailable'] as const) {
      expect(aiModeFor(state, 'smart')).toBe('cloud');
      expect(aiModeFor(state, 'private')).toBe('none');
    }
  });
});

describe('entryHref', () => {
  it('encodes the id into ?entry=', () => {
    expect(entryHref('a b&c')).toBe('/timeline?entry=a%20b%26c');
  });
});
