// P1-B1 check: firebase.json parses; remoteconfig.template.json keys/values equal
// shared/remote-config-defaults.json (guide 8.5: "same keys in shared/remote-config-defaults.json").
// Usage (cwd firebase/): node tests/check-config.mjs   Exit 0 = equal, 1 = mismatch.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
let failed = 0;
const fail = (m) => { console.error('FAIL ' + m); failed++; };

const fb = read('firebase.json');
for (const k of ['hosting', 'firestore', 'remoteconfig', 'emulators']) if (!fb[k]) fail(`firebase.json missing ${k}`);
console.log('firebase.json parses');

// L10 (REVIEW-P1): Cache-Control rules are exactly these disjoint globs. The one-year immutable cache
// applies only to /assets (Vite-hashed names); top-level public/ files get 1 h; the app shell
// ("/", "/index.html", and dot-less SPA routes, matched on the request path before the rewrite) gets
// no-cache. Hosting does not document which value wins when two rules set the same header, so no
// path class may be matched by two Cache-Control rules.
const CACHE_RULES = {
  '/assets/**/*.*': 'public, max-age=31536000, immutable',
  '/*.@(svg|png|ico|txt|webmanifest|json|xml)': 'public, max-age=3600',
  '/': 'no-cache',
  '/index.html': 'no-cache',
  '**/!(*.*)': 'no-cache',
};
const cacheRules = (fb.hosting?.headers ?? []).flatMap((h) =>
  h.headers.filter((x) => x.key.toLowerCase() === 'cache-control').map((x) => [h.source ?? `regex:${h.regex}`, x.value]),
);
if (JSON.stringify(Object.fromEntries(cacheRules)) !== JSON.stringify(CACHE_RULES) || cacheRules.length !== 5)
  fail(`Cache-Control rules differ from the L10 set: ${JSON.stringify(cacheRules)}`);
else console.log('Cache-Control rules match the L10 set (5 disjoint globs)');
read('firestore.indexes.json');
console.log('firestore.indexes.json parses');

const tpl = read('remoteconfig.template.json').parameters;
const sharedPath = resolve(root, '../shared/remote-config-defaults.json');
if (!existsSync(sharedPath)) {
  fail('shared/remote-config-defaults.json not found');
} else {
  const shared = JSON.parse(readFileSync(sharedPath, 'utf8'));
  const a = Object.keys(tpl).sort(), b = Object.keys(shared).sort();
  if (JSON.stringify(a) !== JSON.stringify(b)) fail(`key sets differ\n template: ${a}\n shared:   ${b}`);
  for (const k of a) {
    if (!(k in shared)) continue;
    const p = tpl[k];
    const v = p.defaultValue.value;
    const s = shared[k];
    const typeOk = { STRING: 'string', NUMBER: 'number', BOOLEAN: 'boolean' }[p.valueType] === typeof s;
    if (!typeOk) fail(`${k}: valueType ${p.valueType} vs shared type ${typeof s}`);
    if (v !== String(s)) fail(`${k}: value differs`);
  }
  console.log(`compared ${a.length} Remote Config keys with shared defaults`);
}
if (failed) { console.error(`${failed} problem(s)`); process.exit(1); }
console.log('OK');
