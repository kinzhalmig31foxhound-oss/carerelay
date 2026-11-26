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
  - `tests/rules/matrix.test.ts`: the 15.2 matrix, generated in code. 8 collections (users, memberships,
    invites, circles, members, entries, handoffs, digests) × 5 actors (unauthenticated, owner, member,
    non-member, other user) × 5 ops (get, list, create, update, delete) = 200 cases. Expected results come
    from guide 8.2.
  - `tests/rules/edge.test.ts`: 157 edge cases. These cover invalid types, extra fields, oversize strings, list
    size limits, client timestamps, ownership transfer, expired and wrong-circle invites, role escalation,
    delete by a non-author member, ATTACK-2/3/6, and boundary "allow" cases.
- **Pass criterion:** `Tests 357 passed (357)` and `Script exited successfully (code 0)`.
- **Mutation check (optional):** set `RULES_FILE=<path to a deliberately weakened copy>` before the command.
  Tests must then fail. This proves they can detect a weakened rule. Never point it at a committed file.
- **Config check:** `node tests/check-config.mjs` (cwd `firebase/`). It parses `firebase.json` and
  `firestore.indexes.json`, and checks that the `remoteconfig.template.json` keys and values equal
  `shared/remote-config-defaults.json`.
- **RAM:** 8 GB machine. Run one emulator session at a time. Test files run serially (`fileParallelism: false`).
