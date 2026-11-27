# CareRelay — Rescue Plan (Sat 28 Nov 2026)

**This file overrides PLAN.md, the "NO CUTS" policy in STATUS.md, and the agent workflow in MASTER_GUIDE §17.**
On 28 Nov 2026 the owner approved cutting scope to finish on time and save the usage limit. Owner's words: "hn karo ya sab".

- **Deadline:** Tue 1 Dec 2026, 03:00 AM PKT.
- **Target:** submit on Devpost by **Mon 30 Nov, evening PKT**.
- **Feature freeze:** **Sun 29 Nov, 6:00 PM PKT**.

## Where we are (checked 28 Nov)

Done and solid; do not touch except to fix bugs:
- shared/ v6
- reference AI engine:
  - redaction, red flags, validate, compaction and fallbacks
  - 738 web tests pass; `tsc` clean
- Firestore rules, with 618 emulator tests
- Firebase init, anonymous auth, App Check wiring and `loadAI()`
- Responsive AppShell and routes, CI, gitleaks
- Two Firebase projects (prod and dev)

Uncommitted: the vitals-list guard in the redaction files. The full suite is green with it, so commit it as step 0.

**Not built yet (this is the whole app):**
- the AI router
- the data layer
- every real screen (they are 12-line stubs)

Android: empty folder.

## Working rules (to save the usage limit)

1. **No subagents. No parallel agents.** One session, one task at a time.
2. **Do not read MASTER_GUIDE.txt in full.** Read this file, STATUS.md and CLIENT_WRITE_CONTRACT.md. If a detail is needed, `grep` the guide for that section only.
3. **No more security hardening or rule expansion.** Redaction (v6) and rules (618 tests) are frozen. Fix only real bugs found while building.
4. Run only the tests related to the change (`npx vitest run src/ai` etc.), not the full suite after every edit. Run the full suite once at the end of each step.
5. Keep command output short (`| tail -20`). Do not paste large files back.
6. After every step: `git commit` (local only, never push) and a 3-line STATUS.md update.
7. Owner uses the **Sonnet** model for these steps. Switch to a bigger model only if stuck.

## Scope

**KEEP (P0):**
- Web only, Chrome desktop plus mobile browsers.
- F1 Quick Log
- F2 Timeline
- F3 Handoff
- F4 Circle: create, invite code, join
- F5 Demo circle
- F6 Source chip, consent sheet with redacted preview, and Private-only toggle
- F7 Red-flag banner
- F8 On-device status card with Download button

**KEEP IF TIME (P1), in this order:**
1. F9 Weekly digest
2. F11 Privacy ledger (localStorage list)

**CUT** (do not start):
- Android app
- F10 Scan
- F13 Bench
- F12 account upgrade/delete
- Google sign-in
- ZAP / Lighthouse CI / extra scans
- Replay protection

Devpost platform = **Web (Chrome)** only.

## Steps (each ends with a commit)

| # | Step | Done when |
|---|------|-----------|
| 0 | Commit vitals guard | Suite green, committed |
| 1 | `web/src/ai/router.ts` — Gatekeeper (guide §6.2): availability check (`LanguageModel.availability()` feature-detect) → `ONLY_ON_DEVICE` with raw text → else (Smart mode + consent) redact → `ONLY_IN_CLOUD` with model from Remote Config defaults → restore tokens. Source from `response.inferenceSource`. Inject a fake model in tests. Features: `structureNote()`, `makeHandoff()` using shared prompts/schemas + existing validate/fallbacks. | Unit tests with fake model: on-device path, cloud path (request contains no names), private-only path, error → fallback |
| 2 | `web/src/data/` per CLIENT_WRITE_CONTRACT.md: createCircle batch, createInvite, joinWithCode, seedDemoCircle (shared/demo-seed.json), subscribeEntries, addEntry, addHandoff, listMyCircles | Emulator test for create/join/add/read (one file) |
| 3 | UI components: SourceChip, EntryCard, Composer, ConsentSheet (shows redacted text), RedFlagBanner, ModelStatusCard | Component tests render; axe-clean |
| 4 | Screens: Onboarding (Try demo / Create / Join), Log, Timeline, Handoff, More (circle + invite, AI privacy setting, status card, about/disclaimer) | Manual click-through on emulators works end-to-end |
| 5 | Real cloud test on the **dev** project (after the owner finishes HC2) with an App Check debug token | Note → structured entry with "Google Cloud · names hidden" chip |
| 6 | P1: Digest, then Ledger | Works on dev |
| 7 | Polish: responsive check at 360/768/1280, iPhone Safari check, copy, empty states | Owner approves at HC4 |
| 8 | Release on owner's command: deploy rules + hosting to prod, reCAPTCHA key, push repo, README | URLs work logged-out |

## Owner actions (blocking — do these now)

1. **HC2 console steps** (docs/OWNER_CONSOLE_STEPS.md, Part A4–A6) on the **dev** project, and later on prod:
   - Firestore (eur3, production mode)
   - Authentication: Anonymous + Email/Password
   - AI Logic with the **Gemini Developer API**

   Stop if anything asks for billing.
2. B1: register the web debug token when the app prints it.
3. Sunday: the reCAPTCHA Enterprise key for prod (B2), and a capable laptop for the on-device clip, if possible.
