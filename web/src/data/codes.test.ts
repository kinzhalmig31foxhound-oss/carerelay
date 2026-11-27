import { describe, expect, it } from 'vitest';
import {
  generateInviteCode,
  INVITE_ALPHABET,
  INVITE_CODE_PATTERN,
  isValidInviteCode,
  normaliseInviteCode,
  REJECT_AT,
  symbolForByte,
  type RandomBytes,
} from './codes';

/** Deterministic byte source that yields the given sequence (cycled). */
function sequence(bytes: number[]): RandomBytes {
  let i = 0;
  return (buf) => {
    for (let k = 0; k < buf.length; k++) buf[k] = bytes[i++ % bytes.length] as number;
    return buf;
  };
}

describe('invite code alphabet', () => {
  it('has 31 unique symbols without I, L, O, 0, 1 and matches the rules regex', () => {
    expect(INVITE_ALPHABET).toHaveLength(31);
    expect(new Set(INVITE_ALPHABET).size).toBe(31);
    for (const bad of ['I', 'L', 'O', '0', '1']) expect(INVITE_ALPHABET).not.toContain(bad);
    expect(REJECT_AT).toBe(8 * 31);
    expect(INVITE_CODE_PATTERN.source).toBe('^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$');
  });
});

describe('generateInviteCode', () => {
  it('uses the real CSPRNG by default: 10 chars from the alphabet, different each time', () => {
    const codes = new Set(Array.from({ length: 200 }, () => generateInviteCode()));
    expect(codes.size).toBe(200);
    for (const c of codes) expect(c).toMatch(INVITE_CODE_PATTERN);
  });

  it('rejects bytes >= 248 (no modulo bias) and maps the rest with % 31', () => {
    // 248..255 must all be skipped; then 0, 30, 31, 247 -> A, 9, A, 9 ...
    const code = generateInviteCode(sequence([248, 249, 250, 251, 252, 253, 254, 255, 0, 30, 31, 247]));
    expect(code).toBe('A9A9A9A9A9');
  });

  it('keeps drawing when a whole buffer is rejected', () => {
    let calls = 0;
    const rng: RandomBytes = (buf) => {
      calls++;
      buf.fill(calls === 1 ? 255 : 2);
      return buf;
    };
    expect(generateInviteCode(rng)).toBe('CCCCCCCCCC');
    expect(calls).toBe(2);
  });

  it('byte -> symbol mapping is exactly uniform: each symbol from 8 of the 248 accepted bytes', () => {
    const counts = new Map<string, number>();
    let rejected = 0;
    for (let b = 0; b < 256; b++) {
      const s = symbolForByte(b);
      if (s === null) rejected++;
      else counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    expect(rejected).toBe(8);
    expect(counts.size).toBe(31);
    for (const n of counts.values()) expect(n).toBe(8);
  });

  it('distribution sanity with the real CSPRNG (chi-square, 30 df)', () => {
    const counts = new Map<string, number>();
    const n = 3100;
    let total = 0;
    for (let i = 0; i < n / 10; i++)
      for (const ch of generateInviteCode()) {
        counts.set(ch, (counts.get(ch) ?? 0) + 1);
        total++;
      }
    const expected = total / 31;
    let chi = 0;
    for (const ch of INVITE_ALPHABET) chi += ((counts.get(ch) ?? 0) - expected) ** 2 / expected;
    // Sanity only (catches gross skew such as a wrong index); p < 1e-6 cut-off for 30 df is about 82.
    // The exact no-modulo-bias property is proven by the byte -> symbol test above.
    expect(chi).toBeLessThan(82);
  });
});

describe('normaliseInviteCode / isValidInviteCode', () => {
  it('uppercases and strips spaces, dashes and underscores', () => {
    expect(normaliseInviteCode(' abcde-fghjk ')).toBe('ABCDEFGHJK');
    expect(normaliseInviteCode('ab cd\tef_gh–jk')).toBe('ABCDEFGHJK');
    expect(normaliseInviteCode('ＡＢＣＤＥＦＧＨＪＫ')).toBe('ABCDEFGHJK'); // full-width (NFKC)
  });

  it('accepts only 10 symbols from the alphabet', () => {
    expect(isValidInviteCode('ABCDEFGHJK')).toBe(true);
    expect(isValidInviteCode('ABCDEFGHJ')).toBe(false);
    expect(isValidInviteCode('ABCDEFGHJKM')).toBe(false);
    expect(isValidInviteCode('ABCDEFGHIK')).toBe(false); // I
    expect(isValidInviteCode('ABCDEFGH0K')).toBe(false); // 0
    expect(isValidInviteCode('abcdefghjk')).toBe(false); // not normalised
  });
});
