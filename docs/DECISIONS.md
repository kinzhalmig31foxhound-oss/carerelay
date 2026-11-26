# Decisions log

Format: date (PKT) · item · source · result. Items marked VERIFY in the master guide are logged here when checked.

| Date | Item | Source | Result |
|---|---|---|---|
| 26 Nov 2026 | Text copy of guide | `pdftotext -layout` (poppler, Git for Windows mingw64) | `docs/MASTER_GUIDE.txt`, 2,281 lines, all 46 pages incl. Appendix C. |
| 26 Nov 2026 | LICENSE | https://www.apache.org/licenses/LICENSE-2.0.txt | Full Apache-2.0 text, unmodified, 202 lines, sha256 `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`. |
| 26 Nov 2026 | Default branch | Manager | `main` (matches release step R4 `git push -u origin main`). |
| 26 Nov 2026 | Devpost "Built with" tags (16.4) | Guide 7.3 (iOS not built) | Drop `apple-foundation-models`, `swift`, `swiftui` from the tag list; claiming them would be untrue. docs-writer to apply. |
| 26 Nov 2026 | Scope policy | Owner, in chat | **No cuts.** All P0/P1/P2 features are built and tested properly; nothing is skipped or rushed because of the deadline. Cut list in PLAN.md is superseded. Only the owner can change scope. |
| 26 Nov 2026 | HC1 installs by Manager | npm; api.adoptium.net; github.com/gitleaks releases; dl.google.com repository2-3.xml | Firebase CLI 15.37.0 (npm global; protobufjs postinstall skipped by npm allow-scripts — watch for errors). Temurin JDK 21.0.13.1+2 zip, sha256 verified, at `<local folder>`; user JAVA_HOME + PATH set. gitleaks 8.30.1, sha256 verified, at `<local path>`. Android cmdline-tools 16111833, sha1 verified, at `<local folder>`; ANDROID_HOME set. |
| 26 Nov 2026 | Android SDK packages | Windows "Application Control policy" (Smart App Control) | `sdkmanager.bat` now delegates to `android.exe`, which Windows blocks ("An Application Control policy has blocked this file"). Not bypassed (security control). Path: owner installs signed Android Studio and uses its SDK Manager with SDK location `<local folder>`; owner accepts SDK licences. |
| 26 Nov 2026 | Android SDK location | Owner installed Android Studio 2026.2.2; checked in owner's shell | SDK landed at default `<local path>` (not H:): platforms android-37.0, build-tools 36.0.0 + 37.0.0, platform-tools (adb 1.0.41 / 37.0.3), cmdline-tools latest, sdk licence accepted, no emulator. Kept there (works; C: 26 GB free). ANDROID_HOME + PATH repointed to it. Gradle cache moved off C: via `GRADLE_USER_HOME=<local folder>`. `<local folder>` is an unused leftover. compileSdk 37 available (resolves part of 7.2 VERIFY). |
| 26 Nov 2026 | Firebase CLI on owner's system | Owner's shell | Manager's first install went to the tool sandbox only; reinstalled in owner's shell with `npm.cmd` (PowerShell execution policy blocks `.ps1` — not changed). Use `firebase.cmd` / `npm.cmd` in PowerShell. Owner logged in; `firebase projects:list` = no projects yet (created at HC2). |
| 26 Nov 2026 | Paid services | Owner, in chat (strict) | Never use or even consider any paid server, paid AI/API, paid plan or paid tool, for anything incl. tests, without the owner's explicit permission. |
| 26 Nov 2026 | shared/ v2 interpretation choices | ai-hybrid-engineer report, Manager approval | Redaction order EMAIL, URL, NAMES, DOB, ID_CNIC, ID_KEYWORD, PHONE, ID_DIGITS; invisible chars (U+200B-D, U+2060, U+FEFF, U+00AD) stripped before redaction AND red-flag matching; red flags ignore negation (errs on caution); 6.8 follow-up regex gets a leading `\b` (stops "recall"/"notebook"); lengths in schema `description` (enforced in code); extra file `prompts/structure_user_v1.txt`; vitals dark colour = #8FB0EC (pending contrast test); `shared/.gitattributes` forces LF so prompt text matches exactly. Known gap: spelled-out private words (I17). |
| 26 Nov 2026 | Web stack versions | `npm view` + web-frontend report | Vite 8.3.8, React 19.3.1, react-router 8.5.3, Tailwind 4.3.5, TypeScript 6.0.3 (not 7.x: typescript-eslint 8.74.0 supports <6.1), ESLint 10.15.0 with `overrides` for eslint-plugin-react 7.37.5 / jsx-a11y 6.10.2 (verified rules fire), Vitest 5.1.2, firebase 13.4.0, lucide-react 1.81.0. |
| 26 Nov 2026 | VERIFY 9.2 font package | npm registry + package files | `@fontsource/atkinson-hyperlegible` 5.3.0 exists, OFL-1.1, Braille Institute; weights 400/700 with `font-display: swap`; latin subsets self-hosted. |
| 26 Nov 2026 | npm audit: 4 high in web | GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4 via `@grpc/grpc-js@1.9.16` ← `@firebase/firestore@4.20.0` (firebase 13.4.0, latest) | Advisories concern grpc **servers**; grpc-js is only in Firestore's Node build, not the browser bundle. Not overridden (would break firestore's range or downgrade firebase). **Provisionally accepted risk**; security-engineer to confirm and document in SECURITY.md; re-check for a newer firebase before release. Section 14.5 "zero high" gate needs this documented exception. |
| 26 Nov 2026 | npm install scripts | npm 11 allow-scripts | `@firebase/util` and `protobufjs` postinstall left unapproved; build and tests work without them. |
| 26 Nov 2026 | Root copies of the PDFs | Manager | Git-ignored to avoid duplicates; canonical copy is `docs/MASTER_GUIDE.pdf`. |

## Open questions for the owner (decide before release, HC4)

1. `docs/MASTER_GUIDE.pdf/.txt` contain personal context (the owner's personal context). Rules forbid PII in the repo. Proposal: keep them out of the public push (git-ignore before HC5) or publish a redacted copy. **Owner decides.**

## VERIFY items still pending (first agent touching each must check and log here)

- Web: `systemInstruction` / `responseConstraint` placement in HybridParams typings (11.3); SDK on-device path uses `LanguageModel` (15.4); Chrome flag need (7.1).
- Cloud model IDs `gemini-3.5-flash-lite`, `gemini-3.8-flash` are current and billing-not-required (7.5).
- `@fontsource/atkinson-hyperlegible` package name (9.2).
- Android: nested list support in `@Generable` (6.3); PREVIEW_FAST → STABLE fallback error type (12); Firebase BoM / Compose BOM versions (7.2); exact Android version of the owner's Android phone (1.3); Android reCAPTCHA Enterprise App Check provider availability (8.6).
- Console path for AI Logic per-user rate limit (8.7).
