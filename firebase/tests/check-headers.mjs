// L10 check (REVIEW-P1): Cache-Control + nosniff per path class on a served site.
// Usage (cwd firebase/, needs the matching web/dist build for the asset names):
//   HOSTING_URL=https://<site>.web.app node tests/check-headers.mjs     (after the owner deploys)
// Exit 0 = every expectation met, 1 = mismatch. Read-only GET requests.
// NOTE: the local Hosting emulator (firebase-tools 15.37.0 / superstatic) sends NO custom headers at
// all on 200 responses, not even for the unchanged guide 11.4 config, so it cannot be used for this
// check (measured 26 Nov 2026). tests/check-config.mjs checks the header rules statically instead.
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.env.HOSTING_URL;
if (!base) {
  console.error('Set HOSTING_URL to the deployed site (see header comment).');
  process.exit(2);
}
const assets = readdirSync(resolve(root, '../web/dist/assets'));
const js = assets.find((f) => f.endsWith('.js'));
const css = assets.find((f) => f.endsWith('.css'));
const font = assets.find((f) => f.endsWith('.woff2'));
if (!js || !css || !font) {
  console.error('FAIL web/dist/assets has no js/css/woff2; build web first');
  process.exit(1);
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
const SHORT = 'public, max-age=3600';
const NO_CACHE = 'no-cache';
const cases = [
  ['/', NO_CACHE],
  ['/index.html', NO_CACHE],
  ['/timeline', NO_CACHE], // SPA route, rewritten to index.html; headers match the request path
  ['/join/ABCDEFGHJK', NO_CACHE],
  [`/assets/${js}`, IMMUTABLE],
  [`/assets/${css}`, IMMUTABLE],
  [`/assets/${font}`, IMMUTABLE],
  ['/favicon.svg', SHORT], // public/ file, not hashed
];

let failed = 0;
for (const [path, want] of cases) {
  const res = await fetch(base + path);
  const got = res.headers.get('cache-control');
  const nosniff = res.headers.get('x-content-type-options');
  const ok = res.status === 200 && got === want && nosniff === 'nosniff';
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path} -> ${res.status} cache-control="${got}" nosniff=${nosniff}`);
}
if (failed) {
  console.error(`${failed} problem(s)`);
  process.exitCode = 1;
} else {
  console.log(`OK ${cases.length} paths`);
}
