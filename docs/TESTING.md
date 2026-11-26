# Testing

## Firestore rules tests

Guide 15.1 / 15.2 (P1-B2). These run only on the local emulators with the offline project `demo-carerelay`.
They never touch a real Firebase project.

- **Needs:** Java 21+ on PATH (`JAVA_HOME=<local folder>`), Firebase CLI 15.37.0
  (`firebase.cmd` in PowerShell), Node 24.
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
- **Pass criterion:** `Tests 552 passed (552)` and `Script exited successfully (code 0)`.
- **Mutation check:** set `RULES_FILE=<path to a deliberately weakened copy>` before the command. Tests
  must then fail, which proves they can detect a weakened rule. Never point it at a committed file.
  For REVIEW-P1, 39 single-change mutants of the new rules were each run against the full suite, in one
  emulator session per batch (`emulators:exec "node <runner>"` looping over the RULES_FILE values).
  38 were killed. The one survivor removed `m.size() == 3` from the item check. It was an equivalent
  mutant, because a missing key already errors when the field is read (L1-13), so the redundant clause was
  dropped from the rules. The runner and the mutants live in the session scratchpad, not in the repo.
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
  2026). After the owner's first deploy, run `HOSTING_URL=https://<site>.web.app node
  tests/check-headers.mjs` (8 paths, read-only GETs) as the live check.
- **RAM:** 8 GB machine. Run one emulator session at a time. Test files run serially (`fileParallelism: false`).
