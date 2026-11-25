# CareRelay — build plan

_Owner: planner. Source: MASTER_GUIDE Sections 4, 5, 15, 17 (tasks from 6, 8, 11, 12, 14, 16, 18). Written Thu 26 Nov 2026 (PKT)._
_All times PKT. Deadline Tue 1 Dec 03:00 · internal submit target Mon 30 Nov 21:00 · **feature freeze Sun 29 Nov 18:00 (fixed)**._

## 0. Ground rules for this plan

- Tiers per 5.1. Build order: Web first, then Android; P0 on both. Never cut P0, security gates, or compliance items.
- Agents run in parallel only on disjoint folders (17.2). `/shared` changes go only through ai-hybrid-engineer (bump `shared/VERSION`).
  Exception agreed by the guide: ai-hybrid-engineer writes `web/src/ai/*` reference logic; web-frontend owns the rest of `/web`.
- "Done" means the acceptance commands were run and their real output pasted in the task report. Commit locally after each green task. Never push/deploy.
- Every VERIFY item a task touches is checked against official docs and logged in `docs/DECISIONS.md` before the task is marked done.

### Schedule shift

HC1 (installs + `firebase login`) is not done yet, so everything that needs Java, the Firebase CLI, Android Studio or gitleaks starts
about half a day later than 17.3. Work that needs only Node 24 / npm (already installed) starts now. The freeze (Sun 18:00) does not move,
so the slip is absorbed in Phase 4 (Android P1 and web polish), (owner policy: no cuts — see "Owner policy" below).

### What each checkpoint unblocks

| Gate | Owner action (17.4) | Unblocks |
|---|---|---|
| none | — | Pure TS/JSON: `/shared` files, vectors, `web/src/ai/*` + Vitest, web scaffold, token generator, rules/config files written (not run), click-lists, docs skeletons |
| **HC1** | Firebase CLI, Temurin JDK 21, Android Studio (SDK on H:), gitleaks, Agent Skills, `firebase login` | Emulator rules tests, web data layer against emulators (`demo-carerelay`, no real project needed), gitleaks scans, Android skeleton build |
| **HC2** | Console steps 8.1/8.6/8.7, config files, App Check debug tokens, reCAPTCHA key, key restrictions, 20 RPM limit | Real cloud AI path, real Remote Config, App Check on dev project, attack tests 4/5, `google-services.json` for Android |
| **HC3** | test phone USB debugging, report Android version, register Android debug token | Android on real device, `connectedDebugAndroidTest`, test phone manual checks |
| **LAPTOP** | Borrowed capable laptop 1–2 h (13.1), by Sun 18:00 or skip | Real on-device web clip, device-only benchmark column |
| **HC4** | Manual script 15.5, read TEST_REPORT/SECURITY, approve or list fixes; decide open question in DECISIONS.md (guide PII) | Release |
| **HC5** | Explicit "deploy and push" command; creates empty GitHub repo | Release procedure 17.6 |
| **HC6** | Upload video, fill Devpost, Submit | Submission |

---

## Phase 1 — Setup · Thu 26 Nov (now) → Fri 27 Nov ~10:00

**Pre-HC1 (start now, Node/npm only)**

**P1-S1 · shared files v1** · ai-hybrid-engineer · P0 · 2 h · deps: none · gate: none
- Files: `shared/prompts/{structure,handoff,digest,label}_v1.txt`, `shared/schemas/{care-entry,digest,label}.schema.json`, `shared/redaction/rules.json`, `shared/safety/red-flags.json`, `shared/remote-config-defaults.json`, `shared/demo-seed.json`, `shared/design-tokens.json`, `shared/VERSION`.
- Accept: every JSON parses; each schema compiles with a JSON Schema validator in a Vitest test; prompt files match 6.4 text exactly (test compares against a fixture copied from the guide); demo seed = 18 entries over 3 days, names only Grandpa Joe/Maya/Leo/Aunt Rosa, `source:"seed"`; remote-config defaults have all 8.5 keys.

**P1-W1 · web scaffold** · web-frontend · P0 · 2.5 h · deps: none · gate: none (parallel with S1)
- Files: `web/` (Vite + React 19 + TS strict + `noUncheckedIndexedAccess`, Tailwind v4, React Router routes from 11.1, `src/strings.ts`, `ui/layout/AppShell` with 9.5 nav, ESLint incl. jsx-a11y + `react/no-danger: error`, Prettier, Vitest + Testing Library).
- Accept: `cd web && npm ci && npm run build && npx tsc --noEmit && npx eslint . && npx vitest run` all exit 0; versions recorded in DECISIONS.md; `@fontsource/atkinson-hyperlegible` VERIFY logged.

**P1-S2 · golden test vectors** · ai-hybrid-engineer · P0 · 2.5 h · deps: S1 · gate: none
- Files: `shared/test-vectors/{structure(30),redaction(40),red-flags(30),injection(40),compaction}.json`.
- Accept: a count test asserts the numbers in brackets; redaction vectors include every 6.6 must-have case ("Joe's", sentence start, mixed case, email, PK + US phones, CNIC, MRN, URL, "2 tablets at 9" kept, "130/85" kept, "Al" in "Alcohol" kept); red-flags include negatives ("fit" only as "had a fit").

**P1-S3 · reference engine in TS** · ai-hybrid-engineer · P0 · 3 h · deps: S2, W1 · gate: none
- Files: `web/src/ai/{redaction,compaction,validate,redflags,types}.ts` + `*.test.ts`.
- Accept: `cd web && npx vitest run src/ai` — 100% of shared vectors pass; validate implements 6.3 (truncate 120, max counts, empty → note item, one retry suffix); fallbacks 6.8 unit-tested; `tsc --noEmit` clean.

**P1-S4 · tokens + shared-consistency scripts** · ai-hybrid-engineer · P0 · 1.5 h · deps: S1, W1 · gate: none
- Files: `scripts/gen-tokens.mjs` (→ `web/src/styles/tokens.css`; Compose theme output added in P3-A1), `scripts/check-shared.mjs`, contrast test.
- Accept: `node scripts/gen-tokens.mjs` is idempotent (second run: no git diff); contrast test: every text/bg pair ≥ 4.5:1, UI/icon ≥ 3:1 (any adjustment logged in DECISIONS.md); `node scripts/check-shared.mjs` exit 0.

**P1-B1 · Firebase config files** · firebase-backend · P0 · 1.5 h · deps: S1 (RC keys) · gate: none (write only)
- Files: `firebase/firestore.rules` (8.3, syntax fixes only), `firebase/firestore.indexes.json`, `firebase/firebase.json` (11.4, CSP Report-Only placeholder), `firebase/.firebaserc` (`demo-carerelay` until HC2), `firebase/remoteconfig.template.json`.
- Accept: a Node check proves template keys/values == `shared/remote-config-defaults.json`; `firebase.json` parses; rules compile is checked in B2 (needs HC1).

**P1-B3 · owner click-list for HC2** · firebase-backend · P0 · 1 h · deps: none · gate: produces HC2
- Files: `docs/OWNER_CONSOLE_STEPS.md` (8.1, 8.6, 8.7; what to verify on each screen; "stop if billing").
- Accept: every 8.1 step 1–9, 8.6 web + Android, 8.7 key restriction and rate limit covered; Manager review; VERIFY 8.7 console path logged.

**P1-Q1 · CI definition** · qa-tester · P0 · 1 h · deps: W1 · gate: none (file only; GitHub runs nothing until push)
- Files: `.github/workflows/ci.yml`, `.github/dependabot.yml`, `scripts/check-forbidden.mjs` (bans `innerHTML`, `dangerouslySetInnerHTML`, `eval(`, `new Function(`).
- Accept: `node scripts/check-forbidden.mjs` exit 0 on repo and exit 1 on a temp file containing `innerHTML` (test); YAML parses.

**P1-SEC1 · security baseline** · security-engineer · P0 · 1 h · deps: S1, B1 · gate: gitleaks run needs HC1
- Files: `.gitleaks.toml`; review notes for S1/S3/B1 to Manager.
- Accept: review of rules vs 8.3 (no weakening) and redaction rules vs 6.6; after HC1: `gitleaks detect --source . --redact -v` and `gitleaks detect --log-opts="--all"` clean.

**P1-D1 · Devpost tag fix + SUBMISSION skeleton** · docs-writer · P0 (compliance) · 0.5 h · deps: none · gate: none
- Files: `SUBMISSION.md` (headings from 16.4 only; facts filled in Phase 5).
- Accept: "Built with" list = 16.4 list **minus** `apple-foundation-models`, `swift`, `swiftui` (DECISIONS.md 26 Nov); platforms Web + Android only, never iOS; grep confirms none of the three tags appear anywhere in repo docs.

**After HC1**

**P1-B2 · rules matrix tests** · firebase-backend · P0 (security gate) · 3 h · deps: B1, HC1 · gate: **HC1**
- Files: `firebase/tests/rules/*.test.ts`, `firebase/package.json` (dev deps `@firebase/rules-unit-testing`, vitest).
- Accept: `firebase emulators:exec --only firestore,auth "npx vitest run --dir firebase/tests/rules"` (exact cwd/flags recorded in TESTING.md) — full 15.2 matrix generated programmatically (8 collections × 5 actors × 5 ops) plus every listed edge case, all green; rules fixed only by syntax, never weakened (security-engineer signs).

**P1-W2 · Firebase init + anonymous auth** · web-frontend · P0 · 2 h · deps: W1, HC1 · gate: HC1 (emulators), **HC2** (real config)
- Files: `web/src/firebase.ts`, `web/src/firebase-config.ts`, `.env.example` (no values).
- Accept: init order per 11.3 (App Check before other services; debug token flag only under `import.meta.env.DEV`); `persistentLocalCache` multi-tab; Remote Config defaults from shared copy; with `VITE_USE_EMULATORS=1` an integration test signs in anonymously and reads/writes own `users/{uid}`; after HC2 the debug token prints in DevTools (never written to any file) for the owner to register.

## Phase 2 — Web core (F1, F2, F4, F5, F6, F7) · Fri 27 Nov ~08:00 → 18:00

**P2-W3 · circles, invites, demo (F4, F5)** · web-frontend · P0 · 4 h · deps: W2, B2 · gate: HC1
- Files: `web/src/data/{circles,invites,demo,entries}.ts`, Onboarding + Join + More (members) screens.
- Accept: batches exactly per 8.4 with `serverTimestamp()`; invite code 10 chars from the 8.4 alphabet via `crypto.getRandomValues`; emulator tests: create → invite → join (2nd user) → leave → owner removes member → 5-circle cap; Playwright **E2E-DEMO** and **E2E-INVITE** (B's entry in A's timeline ≤ 3 s) pass on emulators.

**P2-S5 · Gatekeeper router (web)** · ai-hybrid-engineer · P0 · 3 h · deps: S3, W2 · gate: HC2 for the real cloud smoke only
- Files: `web/src/ai/{router,availability,structure}.ts` + tests with an injected fake SDK.
- Accept: unit tests: available → `ONLY_ON_DEVICE` with raw text; unavailable/throws + Smart + consent → Shield then `ONLY_IN_CLOUD`; Private → `none`; 403/429/parse-fail ladder → plain note, note never lost; `source` read from `response.inferenceSource` only; names restored after response. VERIFY logged: HybridParams placement (11.3), SDK uses `LanguageModel` (15.4), Chrome flag (7.1), model IDs free (7.5). After HC2: one real F1 cloud call returns a valid entry with real `modelVersion`.

**P2-W4 · Quick Log + Timeline (F1, F2)** · web-frontend · P0 · 5 h · deps: W3, S5 · gate: HC1
- Files: `ui/components/{Composer,EntryCard,SourceChip,...}`, `ui/screens/{Log,Timeline}`.
- Accept: 1,200-char cap with counter at 1,000; optimistic skeleton; stage text; edit sets `edited:true`; day grouping, filter chips, `limit(50)` + Load earlier, offline banner; output via React text nodes only; Playwright **E2E-LOG-DEV** (0 cloud requests), **E2E-LOG-CLOUD**, **E2E-PRIV**, **E2E-OFFLINE** pass with 15.4 mocks.

**P2-W5 · Consent, privacy sheet, Private mode, red-flag banner (F6, F7)** · web-frontend · P0 · 3 h · deps: W4 · gate: none beyond HC1
- Files: `ConsentSheet`, privacy sheet, Settings → AI privacy, `RedFlagBanner`, AI footer text (4.4).
- Accept: consent sheet shows the exact redacted text; chip variants icon + text; banner not dismissable for 5 s with countdown, fires even when AI fails; Playwright **E2E-REDFLAG**, **E2E-XSS** (no dialog fires), **E2E-FAIL** (403/429 → friendly message, plain note) pass; axe 0 serious/critical on these screens.

**P2-SEC2 · review web core** · security-engineer · P0 (gate) · 1.5 h · deps: W3–W5 · gate: none
- Accept: INJ corpus (40) runs through validate/router tests green; RED vectors green; `node scripts/check-forbidden.mjs` 0; no secrets in diff (gitleaks).

## Phase 3 — Web rest + security pass 1 + Android start · Fri 27 18:00 → Sat 28 ~12:00

**P3-S6 · handoff/digest/label engines** · ai-hybrid-engineer · P0 (handoff) / P1 · 2.5 h · deps: S5
- Files: `web/src/ai/{handoff,digest,label}.ts` + tests.
- Accept: handoff output parser (headings/bullets), 0-entry short-circuit, deterministic F3/F9 fallbacks "Made without AI"; digest offline last-48 h partial; label schema validation; vectors green.

**P3-W6 · Shift Handoff (F3)** · web-frontend · P0 · 3 h · deps: S6, W4
- Accept: windows default/6/12/24 h; streaming with `aria-busy` + single live announcement; saved to `handoffs`; Share/Copy; **E2E-HANDOFF** passes.

**P3-W7 · Model status & download (F8)** · web-frontend · P0 · 2 h · deps: S5
- Accept: states Available/Downloadable/Downloading n%/Unavailable mapped from `LanguageModel.availability()`; `initializeDeviceModel` only inside click handler; unsupported copy per 5.2; component tests for each state with mocks.

**P3-W8 · Privacy Ledger (F11)** · web-frontend · P1 · 1.5 h · deps: S5 · Accept: IndexedDB, never synced; E2E-LOG-CLOUD asserts 1 row; Clear works.
**P3-W9 · Weekly Digest (F9)** · web-frontend · P1 · 2.5 h · deps: S6, HC2 · Accept: **E2E-DIGEST** (cloud preferred; offline → partial badge); "Copy for doctor visit".
**P3-W10 · Scan (F10)** · web-frontend · P1 · 2.5 h · deps: S6 · Accept: downscale 1024 px, JPEG 0.8, EXIF stripped (test re-reads file, no EXIF); review screen with confirm-before-save; photo consent line.
**P3-W11 · Account (F12)** · web-frontend · P1 · 2.5 h · deps: W3 · Accept: `linkWithCredential` keeps uid; generic sign-in error; min 8 chars, paste allowed; **E2E-DELETE** passes; owner must transfer/delete circle first.

**P3-UX1 · responsive + a11y pass 1** · ux-reviewer · P0 (responsive/a11y) / P1 (iPhone install guide) · 3 h · deps: W4–W7
- Accept: **E2E-RESPONSIVE** at 5 viewports, no horizontal scroll at 320 px, nav per 9.5; axe 0 serious/critical light + dark on every screen; screenshots saved; copy rules 10.9 checked.

**P3-SEC3 · security pass 1** · security-engineer · P0 (gate) · 3 h · deps: B2, W3; HC2 for live parts
- Files: `scripts/attack/*.mjs`, `docs/security/`.
- Accept: ATTACK-1/2/3/6 denied on emulators now and on the dev project after HC2; ATTACK-4 → 403 after HC2; ATTACK-5 → 429 (run **once**); `npm audit --audit-level=high` 0 high/critical.

**P3-A1 · Android skeleton** · android-dev · P0 · 3 h · deps: S1, S4, HC1 · gate: **HC1**; Firebase parts **HC2**
- Files: `android/` (Kotlin, Compose, M3, minSdk 26, targetSdk 36), Gradle task copying `../shared` → `assets/shared/`, Compose theme from tokens, App Check debug in `src/debug/` only.
- Accept: `gradlew.bat assembleDebug` succeeds (one Gradle build at a time); check-shared confirms bundled shared files identical; VERIFY BoM/Compose BOM/compileSdk logged.

**P3-A2 · Android engine ports** · android-dev · P0 · 3 h · deps: A1, S3
- Accept: `gradlew.bat testDebugUnitTest` — 100% of shared vectors (redaction, compaction, validate, red-flags, injection) pass.

## Phase 4 — Android P0 + F9, web P1 polish, benchmark · Sat 28 12:00 → Sun 29 ~10:00 (compressed by the slip)

**P4-A3 · Android F1, F2, F4 on test phone** · android-dev · P0 · 5 h · deps: A2, HC2, **HC3**
- Accept: install via `adb install -r`; create/join circle with web user, entry syncs both ways; offline log then sync; `connectedDebugAndroidTest` green on the test phone.

**P4-A4 · Android Gatekeeper + F3, F5, F6, F7, F8** · android-dev · P0 · 5 h · deps: A3
- Accept: two model instances per 12 (PREVIEW_FAST → STABLE fallback, VERIFY error type; `@Generable` nested lists VERIFY); `checkStatus()` card shows UNAVAILABLE on test phone with correct copy; consent → cloud chip; Private → plain note; banner; BUSY/quota → next rung; font scale 200% test; TalkBack labels; Compose UI tests green.

**P4-A5 · Android F9** · android-dev · P1 · 2 h · deps: A4 · Accept: digest from test phone matches web behaviour (unit tests + one real cloud run).
**P4-A6 · Android F10/F11/F12** · android-dev · P1 · 4 h · deps: A4 · Accept: per 5.2; Tink-encrypted private words in DataStore.

**P4-S7 · Benchmark page (F13) + method** · ai-hybrid-engineer · P2 · 3 h · deps: S5 · gate: LAPTOP for device-only
- Files: `web/src/ui/screens/Bench`, `docs/BENCHMARK.md` method.
- Accept: `/bench` only when `VITE_ENABLE_BENCH=1`; cloud-only + hybrid numbers from a real run on the PC; device-only column filled only from the laptop run, else "not run" stated. No invented numbers.

**P4-L1 · Laptop session prep** · web-frontend + Manager · P1 · 1 h · deps: W7 · gate: **LAPTOP**; preview deploy only on owner's explicit command (release-manager), else USB `web/dist` + `npx serve dist`.
- Accept: shot list + step list from 13.1 handed to owner; if no laptop by Sun 18:00, skip and use the honest wording in 13.1.7.

**P4-W12 · web P1 polish** · web-frontend · P1 · 3 h · deps: UX1 · Accept: iPhone "Add to Home Screen" guide, safe areas; PWA installable; initial JS ≤ 200 KB gzip; `npx @lhci/cli autorun` Perf ≥ 90, A11y 100, BP ≥ 95.

**P4-SEC4 · CSP** · security-engineer · P0 · 1 h · deps: W12 · Accept: Report-Only CSP 14.4; violations from E2E + manual run recorded; each added host justified in SECURITY.md.

## Phase 5 — QA, sign-off, docs · Sun 29 Nov 10:00 → **18:00 freeze** → HC4

**P5-Q2 · full QA run** · qa-tester · P0 · 4 h · deps: all P0 · Accept: every 15.1 layer run with real output in `docs/TEST_REPORT.md` (counts, failures, screenshots); `docs/MANUAL_TEST.md` from 15.5; bugs filed with S1/S2/S3; zero open S1.
**P5-SEC5 · security sign-off** · security-engineer · P0 (gate HC4) · 3 h · deps: Q2 · Accept: 14.6 — RULES, ATTACK, XSS, INJ, RED, SEC-SCAN green; gitleaks incl. history clean; `gradlew.bat lint`; release APK unzipped has no `DebugAppCheckProvider` and no extra `AIza` keys; `SECURITY.md` complete.
**P5-A7 · release APK** · android-dev · P0 · 1.5 h · deps: A4 · Accept: minify + shrink, `allowBackup=false`, keystore outside repo (path in git-ignored `local.properties`); APK installs on test phone.
**P5-D2 · docs + video script** · docs-writer · P0 · 5 h · deps: Q2, S7 · Accept: README (16.1, runnable from clean clone — QA follows it), ARCHITECTURE, PRIVACY (not a medical device; free-tier data use), TESTING, BENCHMARK (real numbers only), JUDGES, CHANGELOG, DEMO_SCRIPT + `captions.srt` (≤ 2:50), SUBMISSION.md complete with D1 tag list.
**P5-C1 · compliance review** · compliance-reviewer · P0 · 2 h · deps: D2, SEC5 · Accept: Section 18 lines 1–17 each signed with evidence; self-score ≥ 4/5 per criterion (4.3); confirms no iOS claims/tags; raises the DECISIONS.md open question (guide PII in repo) for HC4.
**HC4** · Owner · Sun evening / Mon morning · Manager sends 17.5 report and waits.

## Phase 6 — Release & submit · Mon 30 Nov

- Morning: HC4 fixes only (S1/S2 bugs). No new features.
- **P6-R1 release** · release-manager · P0 · 2 h · gate: **HC5** (explicit owner command) · Accept: R1–R8 of 17.6, all URLs reported.
- Owner uploads video by 14:00, fills Devpost from SUBMISSION.md, submits by 21:00 (**HC6**). After 1 Dec 03:00: no commits.

---

## Critical path

`HC1` → P1-B2 rules green → P2-W3 circles/demo → P2-S5 router → P2-W4 Log/Timeline → `HC2` (real cloud) → P3-W6 Handoff →
`HC1`-gated P3-A1/A2 → `HC2`+`HC3` → P4-A3/A4 Android P0 on test phone → P5-Q2 + SEC5 → `HC4` → `HC5` → `HC6`.

- Longest chain is **Android** (needs HC1, HC2 and HC3, slow builds on 8 GB). If HC3 is not done by Sat 12:00, Android P0 is at risk:
  Manager escalates; Devpost lists Android only if its P0 tests pass on the test phone (16.4).
- Owner checkpoints are on the critical path three times (HC1, HC2, HC3). Pre-HC1 tasks (S1, S2, S3, S4, W1, B1, B3, Q1, D1) should be
  finished before HC1 completes so the team is never idle waiting.

## Owner policy (26 Nov 2026): NO CUTS

The owner decided in chat: nothing is skipped, cut or rushed because of the deadline. Every P0, P1 and P2 item is built and tested
properly. The list below is kept only as a historical reference and must **not** be used to drop work. If time becomes tight, the
Manager reports it to the owner; only the owner can decide to change scope.

### (Superseded) former cut list

P2 first:
1. P4-S7 benchmark page (README states it was not run; never estimate numbers).
2. Google sign-in (web).
3. 6.6 step 3 optional AI-assisted redaction.
4. OWASP ZAP scan (optional per 14.5; say "skipped").

Then P1 (Android first, keep the items that prove the hybrid story longest):
5. P4-A6 Android F12, then F10, then F11.
6. P3-W11 web F12 email upgrade (keep anonymous + demo; delete-account kept only if already green).
7. P3-W10 web F10 Scan.
8. P4-W12 iPhone install-guide polish (keep responsive/safe-area basics — those are compliance line 15).
9. P3-W8 web Privacy Ledger.
10. P4-A5 Android F9.
11. P3-W9 web F9 Digest (last — it is the "cloud adds value" proof in 4.2 and the video).

**Never cut:** any P0 (F1–F8 on web and Android), rules matrix, attack tests, XSS/INJ/RED tests, gitleaks, App Check, safety footers and
red-flag banner, free-tier data notice, Lighthouse/a11y/responsive targets (Section 18 line 15), Devpost tag fix, Section 18 checklist.

## Estimates

Pre-HC1 ≈ 16.5 h of agent work (parallel across 6 agents, ~5 h wall). Phase 1 post-HC1 ≈ 5 h. Phase 2 ≈ 16.5 h. Phase 3 ≈ 29 h.
Phase 4 ≈ 24 h. Phase 5 ≈ 15.5 h. Estimates are planning guesses, not measurements; planner re-plans at the end of each phase
against STATUS.md.
