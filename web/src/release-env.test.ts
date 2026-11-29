// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { firebaseConfigs } from './firebase-config';

/** web/.env.release drives the judges' build (npm run build:release). It must point at prod. */
function releaseEnv(): Record<string, string> {
  const text = readFileSync(fileURLToPath(new URL('../.env.release', import.meta.url)), 'utf8');
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (m?.[1] !== undefined) out[m[1]] = m[2] ?? '';
  }
  return out;
}

describe('.env.release (judges build)', () => {
  const env = releaseEnv();

  it('talks to the prod project, never the emulators', () => {
    expect(env.VITE_FIREBASE_ENV).toBe('prod');
    expect(env.VITE_USE_EMULATORS).toBe('');
  });

  it('has a reCAPTCHA site key (public) and the prod site URL', () => {
    expect(env.VITE_RECAPTCHA_KEY).toMatch(/^6L[\w-]{38}$/);
    expect(env.VITE_SITE_URL).toBe(`https://${firebaseConfigs.prod.projectId}.web.app`);
  });

  it('holds only public build flags (no secrets, no debug tokens)', () => {
    expect(Object.keys(env).sort()).toEqual([
      'VITE_FIREBASE_ENV',
      'VITE_RECAPTCHA_KEY',
      'VITE_SITE_URL',
      'VITE_USE_EMULATORS',
    ]);
  });
});
