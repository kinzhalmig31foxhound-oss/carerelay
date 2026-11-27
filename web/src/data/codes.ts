// Invite codes (guide 5.2 F4, contract 3). Pure functions, no Firebase.

/** 31 symbols: no I, L, O, 0, 1. Must match the rules regex exactly. */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 10;
export const INVITE_CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/;
/** 8 x 31: bytes at or above this are discarded so `% 31` has no modulo bias. */
export const REJECT_AT = 248;

export type RandomBytes = (buffer: Uint8Array<ArrayBuffer>) => Uint8Array;

const cryptoBytes: RandomBytes = (buffer) => globalThis.crypto.getRandomValues(buffer);

/** One random byte -> one symbol, or null when the byte is rejected (>= 248). */
export function symbolForByte(b: number): string | null {
  if (b >= REJECT_AT) return null;
  return INVITE_ALPHABET.charAt(b % INVITE_ALPHABET.length);
}

/**
 * A fresh 10-character code from a CSPRNG (crypto.getRandomValues) with rejection sampling.
 * `randomBytes` is injectable for tests only.
 */
export function generateInviteCode(randomBytes: RandomBytes = cryptoBytes): string {
  let code = '';
  // Each round draws a few spare bytes; about 3% of bytes are rejected.
  while (code.length < INVITE_CODE_LENGTH) {
    const bytes = randomBytes(new Uint8Array(16));
    for (const b of bytes) {
      const symbol = symbolForByte(b);
      if (symbol === null) continue;
      code += symbol;
      if (code.length === INVITE_CODE_LENGTH) break;
    }
  }
  return code;
}

/** What the user typed -> canonical code: uppercase, spaces/dashes/underscores removed. */
export function normaliseInviteCode(input: string): string {
  return input.normalize('NFKC').toUpperCase().replace(/[\s\-_‐-―−]+/g, '');
}

export function isValidInviteCode(code: string): boolean {
  return INVITE_CODE_PATTERN.test(code);
}
