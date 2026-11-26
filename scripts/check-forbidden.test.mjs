// Tests for scripts/check-forbidden.mjs (PLAN P1-Q1 acceptance).
// Run: node --test scripts/check-forbidden.test.mjs
// Forbidden names are built from fragments so this file does not trip the checker.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'check-forbidden.mjs');
const H = 'HTML';

function run(args) {
  return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
}

function withTemp(files, fn) {
  const dir = mkdtempSync(join(tmpdir(), 'check-forbidden-'));
  try {
    for (const [rel, body] of Object.entries(files)) {
      const full = join(dir, rel);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, body);
    }
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('exits 0 on the repository', () => {
  const r = run([]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 hits/);
});

test('exits 1 with file:line on a temp file containing the inner-HTML sink', () => {
  withTemp({ 'web/src/bad.ts': `const a = 1;\nel.inner${H} = userText;\n` }, (dir) => {
    const r = run([`--base=${dir}`]);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, new RegExp(`web/src/bad\\.ts:2:4: forbidden "inner${H}"`));
  });
});

test('detects every banned pattern', () => {
  const body = [
    `x.outer${H} = y;`,
    `x.insertAdjacent${H}('beforeend', y);`,
    `<div dangerouslySetInner${H}={{ __html: y }} />`,
    `ev${'al'}(code);`,
    `const f = new Func${'tion'}('return 1');`,
  ].join('\n');
  withTemp({ 'shared/x.tsx': body }, (dir) => {
    const r = run([`--base=${dir}`]);
    assert.equal(r.status, 1);
    for (let line = 1; line <= 5; line++) {
      assert.match(r.stderr, new RegExp(`shared/x\\.tsx:${line}:`));
    }
  });
});

test('ignores node_modules, dist, build, non-source files and docs', () => {
  const bad = `el.inner${H} = y;`;
  withTemp(
    {
      'web/src/node_modules/pkg/index.js': bad,
      'web/src/dist/app.js': bad,
      'android/app/build/gen.kt': bad,
      'shared/notes.md': bad,
      'shared/vectors.json': bad,
      'docs/guide.js': bad,
      'web/src/ok.ts': 'export const ok = 1;\n',
    },
    (dir) => {
      const r = run([`--base=${dir}`]);
      assert.equal(r.status, 0, r.stdout + r.stderr);
    },
  );
});

test('a medial word such as "retrieval(" is not flagged', () => {
  withTemp({ 'scripts/a.mjs': 'retrieval(1); medieval (2);\n' }, (dir) => {
    assert.equal(run([`--base=${dir}`]).status, 0);
  });
});

test('allow-list applies only to the exact listed path', () => {
  const bad = `el.inner${H} = y;`;
  withTemp({ 'web/eslint.config.js': bad, 'web/vite.config.ts': bad }, (dir) => {
    const r = run([`--base=${dir}`]);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /web\/vite\.config\.ts:1:/);
    assert.doesNotMatch(r.stderr, /eslint\.config\.js/);
  });
});

test('unknown option exits 2', () => {
  assert.equal(run(['--nope']).status, 2);
});
