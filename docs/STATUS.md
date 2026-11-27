# CareRelay — build status

_Updated after every finished task. If a session stops, the next one starts with:_
"Read docs/STATUS.md and docs/MASTER_GUIDE.txt, then continue."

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
- 28 Nov ~03:50 PKT (new account, parallel agents allowed; RESCUE_PLAN scope/steps still apply): step 0 committed (6ef5aeb). `web/src/model.ts` = shared types contract (integrator-owned). Three background agents on disjoint folders: (A) `web/src/ai/` router/ondevice/settings/ledger/model-port/prompts, (B) `web/src/data/` Firestore layer + emulator test, (C) `web/src/ui/components/` presentational components. Main session integrates, then builds screens. Nothing of A/B/C is committed until integrated and the full suite is green.

## Blocked / waiting on owner
- 28 Nov 03:40 PKT — **HC2 on dev DONE, verified by CLI/API (read-only):** Firestore (default) eur3 Standard Native, live rules deny-all; Auth Anonymous + Email/Password on, email-enumeration protection on, localhost authorized; APIs firebasevertexai, generativelanguage, firebaseappcheck enabled; billing disabled. Still pending: B1 debug token (when app runs), and all of HC2 on **prod** (Firestore API not yet enabled there).
- **HC2 console** (both projects): Firestore (eur3, production mode), Authentication (Anonymous + Email/Password), AI Logic (Gemini Developer API only). Then: reCAPTCHA Enterprise web key + App Check debug token registration.

## Next step
1. Verify + commit vitals guard; security-engineer final retest → Phase-1 security gate.
2. After owner "done": `firebase.cmd firestore:databases:list --project dev|prod` to confirm eur3; deploy rules/indexes to **dev only** needs owner's OK.
3. Phase 2 (web core F1, F2, F4, F5, F6, F7) per PLAN.md, following CLIENT_WRITE_CONTRACT.md; `loadAI()` must refuse in emulator mode.
