import { describe, expect, it } from 'vitest';
import { getLayoutClass } from './useLayout';
import { setViewportWidth } from '../../test/viewport';

describe('getLayoutClass (9.5 breakpoints)', () => {
  it.each([
    [320, 'compact'],
    [599, 'compact'],
    [600, 'medium'],
    [1023, 'medium'],
    [1024, 'expanded'],
    [1440, 'expanded'],
  ] as const)('%ipx -> %s', (width, expected) => {
    setViewportWidth(width);
    expect(getLayoutClass()).toBe(expected);
  });
});
