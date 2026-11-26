#!/usr/bin/env node
// Forbidden-sink grep (MASTER_GUIDE 11.1 Lint, 14.x; PLAN P1-Q1).
// Complements ESLint: fails the build if any source file contains an HTML
// injection sink or dynamic code evaluation. Plain Node, no dependencies.
//
// Usage:
//   node scripts/check-forbidden.mjs              scan the repo (default roots)
//   node scripts/check-forbidden.mjs --base=DIR   scan the default roots under DIR
//   node scripts/check-forbidden.mjs --base=DIR a b   scan only roots a, b under DIR
// Exit codes: 0 = clean, 1 = forbidden pattern found, 2 = usage/IO error.
//
// Note: pattern names are assembled from fragments below so this file does not
// match itself; that keeps the allow-list free of the checker.

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const H = 'HTML';
export const PATTERNS = [
  { name: 'inner' + H, re: new RegExp('inner' + H) },
  { name: 'outer' + H, re: new RegExp('outer' + H) },
  { name: 'insertAdjacent' + H, re: new RegExp('insertAdjacent' + H) },
  { name: 'dangerouslySetInner' + H, re: new RegExp('dangerouslySetInner' + H) },
  { name: 'ev' + 'al(', re: new RegExp('\\bev' + 'al\\s*\\(') },
  { name: 'new Func' + 'tion(', re: new RegExp('\\bnew\\s+Func' + 'tion\\s*\\(') },
];

// Roots scanned relative to the base directory. Missing roots are skipped
// (android/ does not exist yet). docs/ is intentionally not scanned.
export const DEFAULT_ROOTS = ['web/src', 'web', 'shared', 'firebase/tests', 'android', 'scripts'];

// Files scanned under the bare "web" root are only its top-level files
// (configs, index.html); web/src is scanned recursively by its own root.
const SHALLOW_ROOTS = new Set(['web']);

const SKIP_DIRS = new Set([
  'node_modules', 'dist', 'build', 'coverage', '.git', '.gradle', '.firebase',
  'playwright-report', 'test-results', '.lighthouseci', 'generated', '.idea',
]);

const SOURCE_EXT = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx', '.html', '.htm',
  '.kt', '.kts', '.java', '.vue', '.svelte',
]);

// Explicit allow-list (repo-relative, forward slashes). Keep this tiny.
// web/eslint.config.js: defines the ESLint no-restricted-syntax rules that ban
// these very sinks, so it must name them in selectors and messages.
export const ALLOW_LIST = new Set(['web/eslint.config.js']);

function toPosix(p) {
  return p.split(sep).join('/');
}

function walk(dir, shallow, out) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (shallow || SKIP_DIRS.has(e.name)) continue;
      walk(full, false, out);
    } else if (e.isFile() && SOURCE_EXT.has(extname(e.name).toLowerCase())) {
      out.add(full);
    }
  }
}

export function scan(base, roots = DEFAULT_ROOTS) {
  const files = new Set();
  for (const root of roots) {
    const abs = resolve(base, root);
    if (!existsSync(abs)) continue;
    if (statSync(abs).isFile()) {
      files.add(abs);
      continue;
    }
    walk(abs, SHALLOW_ROOTS.has(root), files);
  }
  const hits = [];
  let scanned = 0;
  for (const file of [...files].sort()) {
    const rel = toPosix(relative(base, file));
    if (ALLOW_LIST.has(rel)) continue;
    scanned++;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const p of PATTERNS) {
        const m = p.re.exec(line);
        if (m) hits.push({ file: rel, line: i + 1, col: m.index + 1, pattern: p.name });
      }
    });
  }
  return { scanned, hits };
}

function main(argv) {
  let base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const roots = [];
  for (const a of argv) {
    if (a.startsWith('--base=')) base = resolve(a.slice('--base='.length));
    else if (a.startsWith('-')) {
      console.error(`check-forbidden: unknown option ${a}`);
      return 2;
    } else roots.push(a);
  }
  if (!existsSync(base)) {
    console.error(`check-forbidden: base directory not found: ${base}`);
    return 2;
  }
  const { scanned, hits } = scan(base, roots.length ? roots : DEFAULT_ROOTS);
  for (const h of hits) {
    console.error(`${h.file}:${h.line}:${h.col}: forbidden "${h.pattern}"`);
  }
  if (hits.length) {
    console.error(`check-forbidden: FAIL - ${hits.length} hit(s) in ${scanned} file(s) scanned`);
    return 1;
  }
  console.log(
    `check-forbidden: OK - ${scanned} file(s) scanned, 0 hits (allow-listed: ${[...ALLOW_LIST].join(', ') || 'none'})`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
