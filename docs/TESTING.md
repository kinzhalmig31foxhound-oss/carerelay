# Testing

## Latest results

Latest recorded local runs (sources: `docs/STATUS.md`, `docs/DECISIONS.md` and the build log):

| Suite | Where | Result |
|---|---|---|
| Web unit and component tests | `web/`, `npx vitest run` | 1162 passed |
| Web emulator tests | `web/`, `npm run test:emu` inside `emulators:exec` | 22 passed |
| Shared contract tests | `shared/`, `npx vitest run` | 363 passed |
| Firestore rules tests | `firebase/`, `npm run test:rules:emu` | 618 passed |
| Typecheck, lint, forbidden-sink grep | `web/`, repo root | clean |
| Initial JavaScript (gzip) | `npm run build` | about 75 KB (74.6 KB measured 28 Nov 2026; budget 200 KB) |

CI (`.github/workflows/ci.yml`) runs the shared, web and rules suites, gitleaks and CodeQL. It runs
only after the repo is pushed to GitHub, so it has **not run yet**.

## Prerequisites

- Node.js 24 or later.
- Java 21 or later on `PATH` (Firestore emulator). CI uses Temurin 21.
- Firebase CLI 15.37.0. In PowerShell use `firebase.cmd`, `npm.cmd` and `npx.cmd`, because the
  execution policy may block the `.ps1` shims.
- One-time installs: `npm ci` in `shared/`, `web/` and `firebase/`.
- On a machine with little RAM, run one emulator session at a time. Test files run serially
  (`fileParallelism: false`) in the rules suite.

## Commands

All emulator commands use the offline project `demo-carerelay`. The `demo-` prefix means the
emulators block any access to real services, so no test can reach a real Firebase project.

| What | cwd | Command |
|---|---|---|
| Shared contract tests | `shared/` | `npx vitest run` |
| Web typecheck | `web/` | `npx tsc --noEmit` |
| Web lint | `web/` | `npx eslint .` |
| Web unit and component tests | `web/` | `npx vitest run` |
| Web production build | `web/` | `npm run build` |
| Web emulator tests | `firebase/` | `firebase emulators:exec --only firestore,auth --project demo-carerelay "cd ../web && npm run test:emu"` |
| Firestore rules tests | `firebase/` | `npm run test:rules:emu` |
| Config check | `firebase/` | `node tests/check-config.mjs` |
| Forbidden HTML sinks and eval | repo root | `node scripts/check-forbidden.mjs` |
| Forbidden-grep self-test | repo root | `node --test scripts/check-forbidden.test.mjs` |
| Shared consistency | repo root | `node scripts/check-shared.mjs` |
| Live Hosting headers (after a deploy only) | `firebase/` | `HOSTING_URL=https://<your-site>.web.app node tests/check-headers.mjs` |

## What the web tests cover

- **AI engine** (`web/src/ai`): the Gatekeeper router, Redaction Shield (including the shared
  vectors), red flags, validation, compaction, fallbacks, Remote Config parsing, on-device status
  and download, ledger and settings.
- **Data layer** (`web/src/data`): document builders, conversion, invite codes, hooks.
- **Components and screens** (`web/src/ui`): rendering, keyboard and focus behaviour, and axe-core
  accessibility checks (0 violations on every component state, 28 Nov 2026). XSS strings are
  rendered and checked to appear as text.

### The fake model port

`web/src/ai/model-port.ts` has two implementations of one interface, `ModelPort`:

- `FirebaseModelPort` calls Firebase AI Logic (`getGenerativeModel` with `HybridParams`), with the
  `ONLY_ON_DEVICE` or `ONLY_IN_CLOUD` mode the router asks for.
- `FakeModelPort` is a **dev/test fake**. It is deterministic, never touches the network or Firebase,
  and records every request in `requests`. Tests use that list to assert exactly what would have
  been sent, for example that a cloud request contains placeholders and no names. It builds a care
  entry by splitting the note on punctuation and guessing kinds from keywords, a three-part handoff
  from the log lines, and a digest that starts with "Dev fake digest". Tests can also make it throw
  or return invalid JSON to exercise the retry and fallback paths.

The app uses `FakeModelPort` automatically in emulator mode (`VITE_USE_EMULATORS=1`), where
`loadAI()` is never called. On-device tests inject a fake `LanguageModel` global, so the
availability states and the download progress can be tested without Chrome's model.

### Emulator tests

`npm run test:emu` (inside `emulators:exec`, so the emulator environment variables are set) runs:

- `src/firebase.emu.test.ts`: Firebase init and anonymous sign-in against the emulators.
- `src/data/data.emu.test.ts`: the data layer against the real rules: profile, create circle,
  invite, join, entries, timeline paging, edit and delete, handoff and digest, remove member, leave,
  delete circle (including an interrupted delete), the 5-circle limit and the demo seed.
- `src/data/range.emu.test.ts`: the date-range read used by handoff and digest.

Without the emulators, these files are skipped inside `npx vitest run`.

## Verified by hand

| Date | What | Result |
|---|---|---|
| 28 Nov 2026 | Click-through in a real browser on the emulators with the fake model | Demo seed, note save with the consent sheet (names and phone replaced by placeholders), names restored in the result, red-flag banner, handoff, digest and More all worked. Fixes from that run were applied and tested. |
| 28 Nov 2026 | Layout of the entry card at 360, 800, 1030 and 1280 px wide | Checked; the author name no longer squeezes at 1024-1100 px |
| 28 Nov 2026 | Removed routes `/scan` and `/bench` | Both show Not found (also covered by a test) |
| 28 Nov 2026 | Firestore rules deployed to the development project | Live ruleset equals `firebase/firestore.rules` (checked through the Rules API) |
| 29 Nov 2026 | Live site https://carerelay-hybrid-38729.web.app (prod project) | Hosting headers 8/8 (`firebase/tests/check-headers.mjs`); demo seeded in about 3 s; cloud notes with the consent sheet (3 items hidden, `gemini-3.5-flash-lite`, 3 to 5 s, synced) in a browser without Gemini Nano; in the owner's Chrome 158, `LanguageModel.availability()` = `available` and two notes ran **On this device** (about 1 minute for the first while the model loaded, 15 s for the second, no cloud request). After the browser API key was locked to the two site domains: a request from another referrer got 403, the site kept working. |
| 29 Nov 2026 | Real-user test of the live site (Chrome 158 with Gemini Nano, and a browser without it; fictional data only) | 35 flows, no blockers; 10 major problems listed in `docs/USER_TEST_REPORT.md`. Six were fixed on 30 Nov (see below and `docs/DECISIONS.md`). |
| 30 Nov 2026 | Fixes from that test, each with a test: emergency banner at once (M2), names next to a title and single words of member names hidden (M4), no symptom from an "if ..." sentence (M3), demo notes at fixed clock times (m1), unsaved note kept after a reload (M5), honest privacy copy (M6, M7) | Web, shared and rules suites green before the push; live re-test results are in `docs/STATUS.md`. |
| 30 Nov 2026 | Owner's Chrome 158 on the live site, through Claude in Chrome | `LanguageModel.availability()` = `unavailable`, More shows "Not supported" (the day before it was `available`). The laptop's C: drive had about 10 GB free. The on-device path was not re-tested after the 30 Nov fixes; it is covered by unit tests with a fake model. |
| 29 Nov 2026 | Real cloud calls on the development project, App Check debug token on localhost | Note, handoff and digest each returned `source=cloud` from `gemini-3.5-flash-lite`. `gemini-3.8-flash` ran past the 30-second timeout twice, so the default smart model was changed to flash-lite. |

## Not verified yet

- **On-device speed and quality.** In the 29 Nov real-user test, Gemini Nano made notes, a handoff
  (about 82 s) and a partial digest (46-89 s) in Chrome 158. Notes took 45 s to about 2.5 min each.
  Quality was judged on about ten outputs only; the on-device digest made two small factual slips
  (see `docs/USER_TEST_REPORT.md`, m7).
- ~~CI on GitHub~~ Green on 29 Nov 2026 after the push (shared, web, Firestore rules on emulators,
  gitleaks over the full history, CodeQL): https://github.com/kinzhalmig31foxhound-oss/carerelay/actions
- **iPhone Safari.** Not recorded as checked.
- **Two real devices in one circle on a real project** (invite, join, sync, offline, leave). Covered
  by emulator tests, but the hand check on a real project is in [MANUAL_TEST.md](MANUAL_TEST.md).
- ~~Per-user AI rate limit change~~ Done 29 Nov on prod: 20 per minute per user in all 44 regions,
  read back from the Service Usage API (DECISIONS.md).

## Firestore rules tests in detail

Guide 15.1 / 15.2 (P1-B2). These run only on the local emulators with the offline project
`demo-carerelay`. They never touch a real Firebase project.

- **cwd:** `firebase/`. That folder holds `firebase.json`, `firestore.rules` and `package.json`.
- **One-time install:** `npm install` (in `firebase/`).
- **Command (exact):**

  ```
  firebase emulators:exec --only firestore,auth --project demo-carerelay "npx vitest run --dir tests/rules"
  ```

  The same command is available as `npm run test:rules:emu`.
- **Flags:** `--only firestore,auth` starts just those two emulators (Firestore on 8080, Auth on 9099, per
  `firebase.json`). `--project demo-carerelay` uses a demo project ID, so the emulator blocks any access to
  real services. `emulators:exec` sets `FIRESTORE_EMULATOR_HOST` for the script. The tests refuse to run
  without that variable.
- **What runs:**
  - `tests/rules/matrix.test.ts`: the 15.2 matrix, generated in code. It covers 9 collections × 5 actors
    (unauthenticated, owner, member, non-member, other user) × 5 ops (get, list, create, update,
    delete) = 225 cases. The collections are users, memberships, invites, circles, members, entries,
    handoffs and digests, plus `bans`, which was added for REVIEW-P1 M7. Expected results come from
    guide 8.2 and the REVIEW-P1 tightenings: circle hard delete is denied for everyone, and the owner
    removes a member with a delete + ban batch.
  - `tests/rules/edge.test.ts`: 157 edge cases. They cover invalid types, extra fields, oversize strings,
    list size limits, client timestamps, ownership transfer, expired and wrong-circle invites, role
    escalation, delete by a non-author member, ATTACK-2/3/6, and boundary "allow" cases.
  - `tests/rules/hardening.test.ts`: 161 cases plus 9 multi-step flows (170 tests) for the REVIEW-P1
    fixes:
    - BAN-01..28 (M7 bans)
    - DEL-01..47 (M8 tombstone delete, interrupted delete, re-create attempts)
    - L1-01..44 (item, followUp, pattern and question element checks, Urdu and emoji sizes, worst-case
      expression-limit docs)
    - L2-01..09 (authorName binding, demo seed)
    - L3-01..12 (invite alphabet)
    - L4-01..16 (mirror name, invite `circleName`, stale invite after a rename)
    - L5-01..05 (handoff window)
    - FLOW-01..09 (remove/ban/un-ban, the full delete order, delete resume, single-batch join, and batch
      access-call and expression limits)
    The client side of each flow is specified in `docs/CLIENT_WRITE_CONTRACT.md`.
    The remove batches in all three files now include the `invitesValidAfter` stamp (contract section 5).
  - `tests/rules/retest.test.ts`: 61 cases plus 5 flows (66 tests) for the REVIEW-P1-RETEST fixes:
    - REV-01..28 (M7 retest: invite revocation stamp `circles/{cid}.invitesValidAfter`; RP-1b = REV-17,
      a removed user under a NEW uid with the old code is denied; strict `>` boundary REV-19/20; stamp is
      server time only, never back-dated, deleted or combined with a rename)
    - N9-01..13 (invite get: denied for tombstoned, missing, demo, expired and revoked circles/codes)
    - N6-01..15 (demo circles: no invites, no joins, seed only by the circle creator)
    - L2-10..14 (duplicate displayName accepted by rules; the uid/role facts the UI relies on are enforced,
      see contract section 7a)
    - FLOW-10..14 (RP-1a..1c end to end, invite in the same batch as the stamp, two removals, "revoke
      all codes" alone, demo seed batch of 6)
- **Pass criterion:** `Tests 618 passed (618)` and `Script exited successfully (code 0)`.
- **Mutation check:** set `RULES_FILE=<path to a deliberately weakened copy>` before the command. Tests
  must then fail, which proves they can detect a weakened rule. Never point it at a committed file.
  For REVIEW-P1, 39 single-change mutants of the new rules were each run against the full suite, in one
  emulator session per batch (`emulators:exec "node <runner>"` looping over the RULES_FILE values).
  38 were killed. The one survivor removed `m.size() == 3` from the item check. It was an equivalent
  mutant, because a missing key already errors when the field is read (L1-13), so the redundant clause was
  dropped from the rules. The runner and the mutants lived in a session scratch folder, not in the repo.
  For REVIEW-P1-RETEST, 18 single-change mutants of the changed clauses (`inviteValid`, invite get/create,
  the `invitesValidAfter` circle branch, the remove-needs-stamp clause, `seedOk`/`authorOk`, `joinOk`) were
  run the same way (one emulator session, full 618-test suite per mutant, 26 Nov 2026). **18 of 18
  killed**, each by at least one targeted test:
  no expiry in `inviteValid` (JOIN-02, N9-04); no deleted check (DEL-38, N9-02/03); no demo check (N9-08,
  N6-03/04); no revocation clause (9 tests incl. REV-17 = RP-1b, FLOW-10); `>` to `>=` (REV-19, FLOW-11);
  stamp required instead of optional (19 tests incl. REV-21); invite get back to `signedIn()` only (8 N9
  tests); invite get without `signedIn()` (N9-09); demo invites allowed (N6-01, FLOW-14); stamp any
  timestamp (REV-05/06); stamp `hasAll` instead of `hasOnly` (REV-10); remove without stamp (REV-02); seed
  without creator check (N6-06/07/10); seed without demo check (N6-13); seed always allowed (6 tests);
  join with another circle's invite (JOIN-03); join without ban check (BAN-15/16); stamp on a tombstone
  (REV-15).
- **Limits margin after the retest fixes (26 Nov 2026).**
  - Expressions: `validEntry` and the list checks are unchanged. The only change on the entry path is the
    seed branch of `authorOk` (2 comparisons, evaluated only for `source == 'seed'`). L1-43/44 (worst-case
    normal entry) and FLOW-04 (20 seed entries, 8 items + 4 followUps each) still pass. The join, invite
    and circle-update paths are short (no list checks) and far below 1,000.
  - Access calls, counted with **no** caching (contract section 11): entry or seed write 3 of 10; join
    batch at most 7 of 20 (member create 3: invite, circle, ban); invite get 1 (circle); invite create 5
    of 10; remove batch for one member 11 of 20. Removing two members in one batch would be exactly 20 of
    20, so the contract says one member per batch. `let` bindings (`joinOk`, `inviteValid`) read each doc
    once; the seed branch passes the circle doc into `seedOk` instead of reading it twice.
  - Do not add a rule that reads another doc on the remove path without re-doing this count.
- **Expression limit (measured):** rules evaluate at most 1,000 expressions per write. A `size()`-based
  first version of the L1 element checks went over that limit for 8 items + 4 followUps. The committed
  version uses one `matches()` per field. It fits the worst case (L1-43/44), but not a second copy of the
  entry check. Re-run L1-43/44 after any change to `validEntry`.
- **Config check:** `node tests/check-config.mjs` (cwd `firebase/`). It parses `firebase.json` and
  `firestore.indexes.json`, and checks that the `remoteconfig.template.json` keys and values equal
  `shared/remote-config-defaults.json`.
- **Hosting headers (L10):** `node tests/check-config.mjs` statically checks that the Cache-Control
  rules in `firebase.json` are exactly 5 disjoint globs:
  - `/assets/**/*.*` gets one-year `immutable` (Vite-hashed names only).
  - `/*.@(svg|png|ico|txt|webmanifest|json|xml)` (top-level `public/` files) gets `max-age=3600`.
  - `/`, `/index.html` and `**/!(*.*)` (dot-less SPA routes) get `no-cache`.

  Headers match the request path before the rewrite. Hosting does not document which value wins when two
  rules set the same header, so the rules must not overlap. All 22 current paths (17 dist assets plus app
  routes) match exactly one rule (minimatch, the matcher the emulator uses). Dotted paths outside these
  classes keep Hosting's default (1 hour).

  **The Hosting emulator cannot check headers.** firebase-tools 15.37.0 sent no custom header at all on
  200 responses, not even `X-Content-Type-Options` from the unchanged guide 11.4 config (measured 26 Nov
  2026). After the first deploy, run `HOSTING_URL=https://<site>.web.app node
  tests/check-headers.mjs` (8 paths, read-only GETs) as the live check.
