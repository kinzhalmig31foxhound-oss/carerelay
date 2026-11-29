// Copies the judges' build (web/dist from `npm run build:release`) into firebase/hosting-public, the
// folder firebase.json serves. The Firebase CLI refuses a hosting folder outside firebase/, so the
// build is staged here (git-ignored). Refuses anything that is not a prod release build, so a dev or
// preview build can never reach the judges' site.
//
// Usage (repo root):  node scripts/stage-hosting.mjs
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'web', 'dist');
const out = join(root, 'firebase', 'hosting-public');
const PROD_ID = 'carerelay-hybrid-38729';

function fail(msg) {
  console.error(`stage-hosting: ${msg}`);
  process.exit(1);
}

if (!existsSync(join(dist, 'index.html'))) fail('web/dist/index.html missing: run `npm run build:release` in web/ first.');

const html = readFileSync(join(dist, 'index.html'), 'utf8');
if (!html.includes(`https://${PROD_ID}.web.app/`)) fail('web/dist is not a release build (og:url is not the prod site).');

const js = readdirSync(join(dist, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(join(dist, 'assets', f), 'utf8'))
  .join('\n');
if (!js.includes('VITE_FIREBASE_ENV:`prod`')) fail('web/dist does not target the prod Firebase project.');
if (js.includes('APPCHECK_DEBUG_TOKEN=!0')) fail('web/dist enables the App Check debug token (dev build).');

const hidden = readdirSync(dist).filter((f) => f.startsWith('.'));
if (hidden.length > 0) fail(`web/dist has hidden files (${hidden.join(', ')}); rebuild it.`);

rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
console.log(`stage-hosting: OK - prod release build copied to firebase/hosting-public`);
