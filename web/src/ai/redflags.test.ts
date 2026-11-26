import { describe, expect, it } from 'vitest';
import redFlagVectors from '../../../shared/test-vectors/red-flags.json';
import flagsJson from '../../../shared/safety/red-flags.json';
import { detectRedFlags, isRedFlag, normalizeForFlags, RED_FLAG_BANNER } from './redflags';
import type { RedFlagResult } from './types';

interface RedFlagCase {
  id: string;
  text: string;
  expected: RedFlagResult;
}
const V = redFlagVectors as unknown as { cases: RedFlagCase[]; extraCases: RedFlagCase[] };

describe('red-flag vectors (shared/test-vectors/red-flags.json)', () => {
  it('has 30 cases', () => {
    expect(V.cases).toHaveLength(30);
  });
  it.each([...V.cases, ...V.extraCases].map((c) => [c.id, c] as const))('%s', (_id, c) => {
    expect(detectRedFlags(c.text)).toEqual(c.expected);
  });
});

describe('red-flag details', () => {
  it('normalises apostrophes, punctuation and spacing', () => {
    expect(normalizeForFlags('  He CAN’T   breathe!!\n')).toBe('he cant breathe');
  });
  it('bare "fit" never matches; "had a fit" does', () => {
    expect(detectRedFlags('He is fit and well').redFlag).toBe(false);
    expect(detectRedFlags('He had a fit.').matched).toEqual(['had a fit']);
  });
  it('whole words only', () => {
    expect(detectRedFlags('strokes of the brush').redFlag).toBe(false);
  });
  it('mentionsUrgentSymptom also triggers', () => {
    expect(isRedFlag('ate soup', true)).toBe(true);
    expect(isRedFlag('ate soup')).toBe(false);
    expect(isRedFlag('chest pain')).toBe(true);
  });
  it('banner text comes from shared/safety/red-flags.json', () => {
    expect(RED_FLAG_BANNER).toEqual(flagsJson.banner);
    expect(RED_FLAG_BANNER.buttonEnabledAfterSeconds).toBe(5);
  });
});
