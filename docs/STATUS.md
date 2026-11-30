# CareRelay — build status

_Updated after every finished task. If a session stops, the next one starts with:_
"Read docs/STATUS.md and docs/MASTER_GUIDE.txt (local only, not in the public repo), then continue."

**Deadline:** Tue 1 Dec 2026, 03:00 AM PKT · **Internal target:** Mon 30 Nov, 9:00 PM PKT · **Feature freeze:** Sun 29 Nov, 6:00 PM PKT
**Owner policies:** NO CUTS (every P0/P1/P2 built properly). NEVER anything paid, for any purpose, without the owner's explicit permission. Never deploy/push without the owner's chat command.

## Done
- 26 Nov — Phase 0: repo, layout, LICENSE, guide copy, 11 agents, PLAN.md.
- 26 Nov — HC1: Firebase CLI 15.37.0 (use `firebase.cmd` in PowerShell), JDK 21 (<local folder>), gitleaks 8.30.1, Android Studio + SDK at <local path> (API 37), Gradle cache <local folder>
- 26 Nov — P1-S1/S2/S3/S4: shared/ (now **v6**), reference AI engine in web/src/ai, token generator, contrast test, check-shared.
- 26 Nov — P1-W1/W2: web scaffold; Firebase init + anonymous auth (emulator test 5/5).
- 26 Nov — P1-B1/B2/B3: rules (hardened; **618/618** on emulator), config, RC template, OWNER_CONSOLE_STEPS.md, CLIENT_WRITE_CONTRACT.md.
- 26 Nov — P1-Q1 CI + check-forbidden; P1-SEC1 gitleaks config, REVIEW-P1 + RETEST; P1-D1 SUBMISSION skeleton.
- 26 Nov — HC2 part: projects **prod `carerelay-hybrid-38729`**, **dev `carerelay-dev-38729`** (Spark), web + Android apps registered in both, web config in repo, `.firebaserc` aliases (default stays demo-carerelay).

## In progress
- 28 Nov 09:00 PKT: all web P0 screens built and integrated (router, data, components, session, Onboarding/Join/Log/Timeline/Handoff/Digest/More). Full suite 1149/1149, emulator 22/22, tsc/eslint/check-forbidden clean, initial JS 74.6 KB gz. Clicked through on emulators with the fake model.
- 28 Nov 23:15 PKT: owner OK'd dev deploy; rules live on `carerelay-dev-38729` (verified == file), prod untouched. Costs re-verified (0 billing accounts, paid APIs off; see DECISIONS). Polish: digest falls back to flash-lite (smart model = 20/day), `/scan` `/bench` stubs removed, EntryCard name no longer squeezed at 1024-1100 px (checked 360/800/1030/1280). Suite 1151 + emu 22 green.
- 29 Nov 00:00-02:30 PKT: real cloud AI verified on dev (note, handoff, digest = source cloud, gemini-3.5-flash-lite; 3.8-flash timed out, so cr_model_smart default = flash-lite). Vercel preview https://carerelay-preview.vercel.app (owner's Hobby account, dev Firebase, AI works). Premium redesign "Mulberry & Marigold" (docs/DESIGN.md). Docs written (README, JUDGES, PRIVACY, SECURITY, TESTING, SUBMISSION, DEMO_SCRIPT + captions.srt, MANUAL_TEST). Fixed: former members' names now hidden in handoff/digest prompts; plain notes keep the whole text. Suite 1162 + emu 22 + shared 363 green.
- 29 Nov 02:30-04:30 PKT: design v2.1 (light only, animated welcome site, photos in the app; DESIGN.md). Icons + install manifest + share card (og-image). Fixed: red flag re-checked on edit; editor says "keep at least one item" inside the sheet. Lighthouse desktop on the preview: Perf 84, A11y 100, Best Practices 73, SEO 92, then robots.txt + responsive hero. Video shot list: docs/VIDEO_SHOTS.md. Suite 1164 + emu 22 + shared 363 green.
- 29 Nov 04:15-04:45 PKT: demo-only visitors get the welcome site again (Continue the demo; Back returns to it). Visitor safety check done (DECISIONS); camera permission off; reCAPTCHA disclosed. Suite 1175 + emu 22 + shared 363 green.
- 29 Nov 05:00 PKT: **prod project set up** (owner console steps, verified read-only) and per-user AI limit 20 on all 44 regions (override set on the owner's request). Release build: `npm run build:release` (web/.env.release).
- 29 Nov 21:30-22:00 PKT: **released.** Live site https://carerelay-hybrid-38729.web.app (prod), code at https://github.com/kinzhalmig31foxhound-oss/carerelay (history cleaned of personal details). Browser key locked to the site domains. Gemini Nano ran real notes in the owner's Chrome 158 (first about 1 min, then 15 s). Details: DECISIONS + TESTING.
- 29 Nov 22:30 PKT: video script v2 (laptop = Gemini Nano on the device, phone = cloud with names hidden): DEMO_SCRIPT, VIDEO_SHOTS, captions.srt, video-transcript.txt; Devpost thumbnail docs/media/devpost-thumbnail.png. Real-user test running in a separate session (report: docs/USER_TEST_REPORT.md).
- 30 Nov 02:30-04:00 PKT: real-user test findings fixed (M2 banner at once, M4 names, M3 no symptom from "if", m1 demo clock times, M5 unsaved note kept, M6/M7 copy); docs give the measured on-device times (45 s to about 2.5 min per note). Code stays at https://github.com/kinzhalmig31foxhound-oss/carerelay (the owner's account).
- 1 Dec 01:15 PKT: **submitted on Devpost** (team of two). Video https://www.youtube.com/watch?v=w4OwErtTtZg (Public, 2:00, v3 script). From 03:00 PKT: no more pushes or deploys; keep the site live until 17 Dec.
- Next (owner): manual test on the live site (MANUAL_TEST.md); record the video from DEMO_SCRIPT v2, upload Public with subtitles; Devpost by Mon 30 Nov 21:00 PKT (SUBMISSION.md: add the YouTube link).
- **Before the public push (HC5), scrub personal data:** MASTER_GUIDE.txt/.pdf out of the pushed history; OWNER_CONSOLE_STEPS.md (phone model, debug-token name), STATUS.md/DECISIONS.md (local C:/H: paths, Vercel account scope), REVIEW-P1-RETEST.md (local path). CSP is still report-only with a PROJECT placeholder in frame-src (review L9).
- Run locally: `.claude/launch.json` → "emulators" then "web-emulator" (vite --mode emulator, fake AI). Emulator tests: from firebase/ `firebase emulators:exec --only firestore,auth --project demo-carerelay "cd ../web && npm run test:emu"`.

## Blocked / waiting on owner
- 28 Nov 03:40 PKT — **HC2 on dev DONE, verified by CLI/API (read-only):** Firestore (default) eur3 Standard Native, live rules deny-all; Auth Anonymous + Email/Password on, email-enumeration protection on, localhost authorized; APIs firebasevertexai, generativelanguage, firebaseappcheck enabled; billing disabled. Still pending: B1 debug token (when app runs), and all of HC2 on **prod** (Firestore API not yet enabled there).
- **HC2 console** (both projects): Firestore (eur3, production mode), Authentication (Anonymous + Email/Password), AI Logic (Gemini Developer API only). Then: reCAPTCHA Enterprise web key + App Check debug token registration.

## Next step
1. Verify + commit vitals guard; security-engineer final retest → Phase-1 security gate.
2. After owner "done": `firebase.cmd firestore:databases:list --project dev|prod` to confirm eur3; deploy rules/indexes to **dev only** needs owner's OK.
3. Phase 2 (web core F1, F2, F4, F5, F6, F7) per PLAN.md, following CLIENT_WRITE_CONTRACT.md; `loadAI()` must refuse in emulator mode.
