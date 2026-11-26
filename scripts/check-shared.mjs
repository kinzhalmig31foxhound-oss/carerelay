#!/usr/bin/env node
// Shared-consistency check (MASTER_GUIDE 6.1, 8.5). Read-only. Exit 0 = consistent, 1 = problems.
//  1. every 6.1 shared file exists; every shared JSON parses; VERSION is a positive integer
//  2. web reads the same shared files: every `shared/...` import in web/src resolves into shared/,
//     and the reference engine imports the contract files it must use
//  3. web/src/styles/tokens.css equals the output of scripts/gen-tokens.mjs
//  4. firebase/remoteconfig.template.json (OPTIONAL: skipped with a message when absent)
//     has exactly the keys and values of shared/remote-config-defaults.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderTokensCss, TOKENS_CSS, TOKENS_JSON } from './gen-tokens.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHARED = path.join(REPO, 'shared');
const rel = (p) => path.relative(REPO, p).split(path.sep).join('/');

const problems = [];
const fail = (msg) => problems.push(msg);
const ok = (msg) => console.log(`ok   ${msg}`);

// 1. 6.1 file set ---------------------------------------------------------------------------
const REQUIRED = [
  'prompts/structure_v1.txt',
  'prompts/handoff_v1.txt',
  'prompts/digest_v1.txt',
  'prompts/label_v1.txt',
  'schemas/care-entry.schema.json',
  'schemas/digest.schema.json',
  'schemas/label.schema.json',
  'redaction/rules.json',
  'safety/red-flags.json',
  'remote-config-defaults.json',
  'demo-seed.json',
  'test-vectors/structure.json',
  'test-vectors/redaction.json',
  'test-vectors/red-flags.json',
  'test-vectors/injection.json',
  'test-vectors/compaction.json',
  'design-tokens.json',
  'VERSION',
];
const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(SHARED, f)));
if (missing.length) fail(`missing shared files: ${missing.join(', ')}`);
else ok(`all ${String(REQUIRED.length)} shared files from 6.1 exist`);

function listFiles(dir, ext) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...listFiles(p, ext));
    else if (ext.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

const jsonFiles = listFiles(SHARED, ['.json']).filter((p) => !/package(-lock)?\.json$/.test(p));
let badJson = 0;
for (const f of jsonFiles) {
  try {
    JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    badJson++;
    fail(`${rel(f)} does not parse: ${e.message}`);
  }
}
if (!badJson) ok(`${String(jsonFiles.length)} shared JSON files parse`);

const versionPath = path.join(SHARED, 'VERSION');
if (fs.existsSync(versionPath)) {
  const v = fs.readFileSync(versionPath, 'utf8');
  if (/^[1-9]\d*\n?$/.test(v)) ok(`shared/VERSION = ${v.trim()}`);
  else fail(`shared/VERSION is not a positive integer: ${JSON.stringify(v)}`);
}

// 2. web reads the same shared files --------------------------------------------------------
const WEB_SRC = path.join(REPO, 'web', 'src');
const IMPORT = /\bfrom\s+['"]([^'"]*\bshared\/[^'"]+)['"]/g;
const imported = new Set();
for (const file of listFiles(WEB_SRC, ['.ts', '.tsx'])) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(IMPORT)) {
    const target = path.resolve(path.dirname(file), m[1]);
    const inside = !path.relative(SHARED, target).startsWith('..');
    if (!inside) fail(`${rel(file)} imports ${m[1]} which is not inside shared/`);
    else if (!fs.existsSync(target)) fail(`${rel(file)} imports ${m[1]} which does not exist`);
    else imported.add(path.relative(SHARED, target).split(path.sep).join('/'));
  }
}
const MUST_IMPORT = [
  'redaction/rules.json',
  'safety/red-flags.json',
  'schemas/care-entry.schema.json',
  'schemas/digest.schema.json',
  'schemas/label.schema.json',
  'test-vectors/structure.json',
  'test-vectors/redaction.json',
  'test-vectors/red-flags.json',
  'test-vectors/injection.json',
  'test-vectors/compaction.json',
];
const notImported = MUST_IMPORT.filter((f) => !imported.has(f));
if (notImported.length) fail(`web/src does not import: ${notImported.join(', ')}`);
else ok(`web/src imports ${String(imported.size)} shared files directly (no copies): ${[...imported].sort().join(', ')}`);

// 3. generated tokens -----------------------------------------------------------------------
try {
  const expected = renderTokensCss(JSON.parse(fs.readFileSync(TOKENS_JSON, 'utf8')));
  const actual = fs.existsSync(TOKENS_CSS) ? fs.readFileSync(TOKENS_CSS, 'utf8') : '';
  if (actual === expected) ok(`${rel(TOKENS_CSS)} matches shared/design-tokens.json`);
  else fail(`${rel(TOKENS_CSS)} is out of date; run: node scripts/gen-tokens.mjs`);
} catch (e) {
  fail(`token generation failed: ${e.message}`);
}

// 4. Remote Config template (optional) ------------------------------------------------------
const TEMPLATE = path.join(REPO, 'firebase', 'remoteconfig.template.json');
const defaults = JSON.parse(fs.readFileSync(path.join(SHARED, 'remote-config-defaults.json'), 'utf8'));
if (!fs.existsSync(TEMPLATE)) {
  console.log(`skip ${rel(TEMPLATE)} not present yet (optional check)`);
} else {
  let tpl = null;
  try {
    tpl = JSON.parse(fs.readFileSync(TEMPLATE, 'utf8'));
  } catch (e) {
    fail(`${rel(TEMPLATE)} does not parse: ${e.message}`);
  }
  if (tpl) {
    // RemoteConfig REST shape: parameters{} plus parameterGroups{}.parameters{}.
    const params = { ...(tpl.parameters ?? {}) };
    for (const g of Object.values(tpl.parameterGroups ?? {})) Object.assign(params, g.parameters ?? {});
    const want = Object.keys(defaults).sort();
    const have = Object.keys(params).sort();
    const extra = have.filter((k) => !want.includes(k));
    const absent = want.filter((k) => !have.includes(k));
    if (extra.length) fail(`template has keys not in defaults: ${extra.join(', ')}`);
    if (absent.length) fail(`template lacks keys: ${absent.join(', ')}`);
    const TYPE = { string: 'STRING', number: 'NUMBER', boolean: 'BOOLEAN' };
    let mismatches = 0;
    for (const k of want.filter((x) => have.includes(x))) {
      const p = params[k];
      const value = p?.defaultValue?.value;
      if (value !== String(defaults[k])) {
        mismatches++;
        fail(`template ${k} defaultValue.value differs from shared default`);
      }
      const expectType = TYPE[typeof defaults[k]] ?? 'JSON';
      const vt = p?.valueType ?? 'STRING';
      if (vt !== expectType) {
        mismatches++;
        fail(`template ${k} valueType ${vt} != ${expectType}`);
      }
    }
    if (!extra.length && !absent.length && !mismatches) {
      ok(`${rel(TEMPLATE)}: ${String(want.length)} keys, values and types equal shared/remote-config-defaults.json`);
    }
  }
}

if (problems.length) {
  for (const p of problems) console.error(`FAIL ${p}`);
  console.error(`check-shared: ${String(problems.length)} problem(s)`);
  process.exit(1);
}
console.log('check-shared: OK');
