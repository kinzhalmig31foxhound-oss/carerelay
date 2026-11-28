import { describe, expect, it } from 'vitest';
import { nameErrors, nearLimit, suggestedCircleName, textError } from './validate';
import { strings } from '../../../strings';

const n = strings.app.onboarding.name;
const tooLong = strings.app.onboarding.tooLong;

describe('onboarding validation', () => {
  it('textError: trimmed 1..max', () => {
    expect(textError('   ', 5, 'req', tooLong)).toBe('req');
    expect(textError(' abcde ', 5, 'req', tooLong)).toBeNull();
    expect(textError('abcdef', 5, 'req', tooLong)).toBe(tooLong(5));
  });

  it('nameErrors uses the data-layer limits 40 / 30 / 60', () => {
    expect(nameErrors({ displayName: '', alias: '', circleName: '' })).toEqual({
      displayName: n.displayNameRequired,
      alias: n.aliasRequired,
      circleName: n.circleNameRequired,
    });
    expect(
      nameErrors({
        displayName: 'a'.repeat(40),
        alias: 'b'.repeat(30),
        circleName: 'c'.repeat(60),
      }),
    ).toEqual({ displayName: null, alias: null, circleName: null });
    expect(
      nameErrors({
        displayName: 'a'.repeat(41),
        alias: 'b'.repeat(31),
        circleName: 'c'.repeat(61),
      }),
    ).toEqual({ displayName: tooLong(40), alias: tooLong(30), circleName: tooLong(60) });
  });

  it('suggestedCircleName follows the alias', () => {
    expect(suggestedCircleName(' Dad ')).toBe("Dad's care");
    expect(suggestedCircleName('   ')).toBe('');
    // Longest alias still fits the 60-character circle name.
    expect(suggestedCircleName('x'.repeat(30)).length).toBeLessThanOrEqual(60);
  });

  it('nearLimit shows the counter only in the last 10 characters', () => {
    expect(nearLimit('a'.repeat(30), 40)).toBeUndefined();
    expect(nearLimit('a'.repeat(31), 40)).toEqual({ value: 31, max: 40 });
  });
});
