# Security review P1 (P1-SEC1)

Reviewer: security-engineer. Date: 26 Nov 2026. Scope: guide 6.6, 8.3, 11.4, 14.1-14.5.
This was a read-only review. No rules, shared or web code was changed. No attack script was run, because no Firebase project exists yet.
"Probe" below means a throw-away Node 24 script in the session scratchpad that imports a copy of `web/src/ai/redaction.ts`, which loads the real `shared/redaction/rules.json`. Every output quoted below is real.

Severity scale: **High** means PII can reach the cloud, or access control can be bypassed, under realistic use. **Medium** means a realistic gap with layered mitigations or a precondition. **Low** means hardening or hygiene.

---

## 1. Summary

| ID | Sev | Area | One line |
|---|---|---|---|
| H1 | High | Redaction | Urdu / Arabic-Indic / fullwidth digits bypass every number rule (phone, CNIC, MRN, IDs) |
| M1 | Medium | Redaction | Invisible-char strip list misses LRM/RLM, bidi controls, CGJ, tag chars (ASCII smuggling) |
| M2 | Medium | Redaction | No Unicode normalisation: NFD "José" is not matched |
| M3 | Medium | Redaction / injection | Delimiter guard is single-pass, runs after redaction (re-joins split PII), misses `<note attr>` |
| M4 | Medium | Redaction | Spaced card numbers (16 digits) and IBANs leak |
| M5 | Medium | Redaction | "Date of birth", "birthday", ordinals ("3rd March") are not treated as DOB |
| M6 | Medium | Cross-platform | `\s` / case-folding semantics differ JS vs Java; no NBSP vector to catch divergence |
| M7 | Medium | Rules | Removed member can re-join with any still-valid invite (invites are multi-use) |
| M8 | Medium | Rules | Partial circle delete leaves orphans; circle id can be re-created and taken over |
| L1-L10 | Low | various | see section 5 |

**Rules vs 8.3: no weakening found** (section 2). **Headers match 11.4/14.4** (section 4). **npm audit grpc-js: ACCEPT** for both `web/` and `firebase/`, with conditions (section 6). **gitleaks: clean**, including full history (section 7).

None of these findings is evidence of a current breach. H1 and M1-M8 must be fixed or formally accepted, and logged in DECISIONS.md by the Manager, before 14.6 sign-off. 14.6 requires "zero high findings open".

---

## 2. firestore.rules vs guide 8.3

I compared `firebase/firestore.rules` clause by clause with the 8.3 reference (guide lines 932-1070).
Every 8.3 condition is present and unchanged. The only differences are the logged tightenings:

| Change | Lines | Effect |
|---|---|---|
| `userOk()` with the `activeCircleId` string 0-40 check (8.2) | 17-22 | stricter |
| users `update` now enforces the 8.2 shape, and `createdAt` is immutable (8.3 had no update checks) | 26-30 | stricter |
| invite `expiresAt is timestamp && > request.time` | 54-56 | stricter |
| handoff `fromTime`/`toTime is timestamp`, `modelVersion` ≤ 80 | 139-142 | stricter |
| digest list/bool/timestamp types, `modelVersion` ≤ 80 | 154-161 | stricter |

The deny-all catch-all (line 167), `list: if false` on invites and circles (lines 49 and 64), `members update: if false` (line 115), and the owner-branch `!exists(circle)` (line 106) are all intact.

Points the Manager asked about:

- **Membership mirror role check (lines 37-42).** This is sound. `getAfter(members/u).data.role` errors when the member doc is absent after the batch, so the write is denied. A mirror with `role:'owner'` is impossible unless the member doc really is the owner's (MEMB-01 deny, MEMB-02 allow). Minor: the `name` field is not bound to the circle name (L4).
- **Invite get-by-code (line 48).** Any signed-in user, including an anonymous one, can `get` an invite by its exact code. A 10-character code from a ≥ 32-symbol alphabet gives about 50 bits, so enumeration is not practical within Spark quota while App Check is enforced on Firestore. However, the rules only check `code.size() == 10` (line 58), so entropy depends on the client (L3). A successful `get` reveals `circleId` and `createdBy`. That feeds M8.
- **Owner branch (lines 103-107).** A user cannot become owner of an existing circle (JOIN-23 deny). The remaining owner-related hole is the orphan re-creation case (M8).

---

## 3. Redaction Shield: rules.json and vectors vs 6.6 / 14.1

The vectors cover every category that 6.6 requires: possessive R01, sentence start R02, mixed case R03, emails R12-13, PK and US phones R14-19, CNIC R20, MRN R21, URLs R25-27, "2 tablets at 9" R09, "130/85" R10, and "Al"/"Alcohol" R06. The zero-width strip is present: `rules.json:5-12`, implemented in `web/src/ai/redaction.ts:54-56`. The probe shows `Ma​ya` becomes `[PERSON_2]`.

### H1 (High): non-ASCII digits bypass all number rules
- **Where:** `shared/redaction/rules.json:45-107`. Every pattern uses `\d`, which is ASCII-only in JavaScript, even with the `u` flag, and in Java by default.
- **Probe:**
  - `Call ۰۳۰۰-۱۲۳۴۵۶۷` (Extended Arabic-Indic, as typed by an Urdu keyboard) is left unchanged, 0 redactions.
  - `CNIC ٣٥٢٠٢-١٢٣٤٥٦٧-١` is left unchanged, 0 redactions.
  - `Call ０３００１２３４５６７` (fullwidth) is left unchanged, 0 redactions.
- **Why High:** Pakistani users are a primary audience, and 6.6 explicitly targets PK phones and CNIC. The cloud model reads these digits fine.
- **Fix:** Add a preprocess step `foldDigits` after `stripInvisible`. It maps every `\p{Nd}` code point to its ASCII digit by numeric value (JS: a lookup over U+0660-0669, U+06F0-06F9, U+FF10-FF19, U+0966-096F, or generically `\p{Nd}` with `codePoint - zero`; Java: `Character.getNumericValue`). Run it on text and names on both platforms. Add vectors R41-R43 using the three probe strings. Bump the shared VERSION.

### M1 (Medium): invisible-character list incomplete
- **Where:** `rules.json:6`, which strips only `[​-‍⁠﻿­]`.
- **Probe:**
  - `Ma‎ya came` (LRM) is unchanged.
  - `Ma‭ya came` (LRO) is unchanged.
  - `Ma͏ya came` (CGJ) is unchanged.
  - Tag characters U+E0049 U+E0047 U+E004E after a name survive into the cloud text.
- **Why it matters:** U+200E/U+200F are routinely present in text copied from WhatsApp and RTL (Urdu) contexts, so names leak by accident. Unicode tag characters are a known way to smuggle invisible instructions into prompts (LLM01).
- **Fix:** Use `[\p{Cf}͏᠎︀-️]` with flags `gu`. Java supports `\p{Cf}`. Supplementary tag chars are Cf. Apply the same list to red-flag matching. Add vectors.

### M2 (Medium): no Unicode normalisation
- **Probe:** member name `José` (NFC) against the text `José visited` (NFD) returns `José visited`, 0 redactions.
- **Fix:** NFC-normalise the text and every name after `stripInvisible`, on both platforms (`String.prototype.normalize('NFC')`, `java.text.Normalizer.normalize(s, NFC)`). Add a vector.

### M3 (Medium): delimiter guard can be bypassed
- **Where:** `rules.json:111-117` and `web/src/ai/redaction.ts:61-63, 221-227`. The guard is applied **after** redaction and in a single pass.
- **Probe:**
  - Nested tag: `<</note>/note> evil` becomes `</note> evil`. The breakout survives.
  - The guard re-joins PII: `Ma</note>ya gave tea` becomes `Maya gave tea`. The name reaches the cloud unredacted.
  - Same for phones: `Call 0300-123</note>4567` becomes `Call [PHONE_1]4567`, so 4 digits leak.
  - Attributes: `<note id=1>x` is unchanged.
  - Fullwidth `＜/note＞x` is unchanged. This is low risk, but listed for completeness.
- **Mitigations already present:** schema-constrained output, deterministic validation, and no tools (I01-I40 pass). That is why this is rated Medium, not High.
- **Fix:**
  1. Run the guard **before** redaction, then redact.
  2. Neutralise rather than delete: replace every `<` and `>` in the data with `‹` and `›` (U+2039/U+203A). This cannot re-form a tag and is idempotent. Alternatively, loop the strip until the text stops changing.
  3. If stripping stays, widen it to `<\s*/?\s*(?:note|log)\b[^>]*>`.
  4. Add vectors for the five probe strings.

### M4 (Medium): spaced card numbers and IBANs
- **Probe:**
  - `Card 4111 1111 1111 1111 paid` is unchanged. PHONE rejects more than 15 digits, and the groups are too short for ID_DIGITS (`rules.json:87, 104`).
  - `IBAN PK36 SCBL 0000 0011 2345 6702` is unchanged.
- **Fix:**
  1. When a PHONE candidate fails only `maxDigits`, redact it as `ID` instead of leaving it unchanged.
  2. Add an IBAN rule (type ID): `\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b`, flags `giu`.
  3. Add vectors.

### M5 (Medium): DOB phrasing gaps
- **Where:** `rules.json:59`.
- **Probe:**
  - `Date of birth: 12/03/1948` is unchanged.
  - `DOB 3rd March 1948` is unchanged.
  - `Birthday 12 March 1948` is unchanged.
- **Note:** 6.6 says "after DOB/born". "Date of birth" is the commonest written form on medical paperwork.
- **Fix:** Extend the keyword list to `DOB|D\.O\.B\.?|date\s+of\s+birth|birth\s*date|birthday|born(?:\s+(?:on|in))?`. Accept ordinals with `\d{1,2}(?:st|nd|rd|th)?(?:\s+of)?` before a month name. Add vectors.

### M6 (Medium): cross-platform regex semantics (Android not built yet)
- **Where:** `rules.json:36` (the `\s+` between name words), and `\b` in the DOB and ID_KEYWORD rules.
- **Problem:** In JS, `\s` matches U+00A0 NBSP; the probe shows `Aunt Rosa came` becomes `[PERSON_4] came`. In Java, `\s` matches NBSP only with `UNICODE_CHARACTER_CLASS`. That flag would also turn `\d` Unicode-aware and cause divergence. Java also needs `CASE_INSENSITIVE | UNICODE_CASE` to match JS `iu` case folding.
- **Fix:**
  1. In preprocess, map all `\p{Zs}` to U+0020.
  2. Document the required Java flags in `rules.json`.
  3. Add NBSP and non-ASCII-case vectors (for example a name "Élodie" typed as "élodie") so the Android JUnit run proves the two platforms behave the same.

---

## 4. firebase/firebase.json headers vs 11.4 / 14.4

`firebase/firebase.json:6-23` matches 11.4 exactly: Cache-Control on hashed assets, HSTS, nosniff, Referrer-Policy, Permissions-Policy, COOP `same-origin-allow-popups`, and XFO DENY.
The `Content-Security-Policy-Report-Only` value (line 20) is the 14.4 policy verbatim, including `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'none'`, and Trusted Types.
`dist/index.html` has a single external module script and no inline script (checked).
Firestore, rules, Remote Config and emulator ports match 11.4. Low items are L9 and L10.

---

## 5. Low findings

| ID | Where | Finding | Fix |
|---|---|---|---|
| L1 | `firestore.rules:91-92, 155-158` | The *contents* of `items`, `followUps`, `patterns` and `doctorQuestions` are not typed or size-capped. A member can write near-1 MiB elements, and data from other members flows into rendering and AI prompts. | Validate every doc read from Firestore against `shared/schemas` before rendering or prompting; drop invalid ones. Optionally, rules check `items[i] is map` for i < 8. |
| L2 | `firestore.rules:87` | `authorName` is not bound to the member's `displayName`, so a member can impersonate another author inside the circle. | Tightening: `d.authorName == get(memberPath(cid)).data.displayName` (one more read). |
| L3 | `firestore.rules:58` | Invite code entropy and alphabet are enforced only on the client. | Client: `crypto.getRandomValues` over an alphabet of ≥ 32 symbols. Optional rules tightening: `code.matches('^[A-HJ-NP-Z2-9]{10}$')`. |
| L4 | `firestore.rules:40` | Mirror `name` is free text. It is the user's own data, so the effect is cosmetic. | None needed, or the client re-reads the circle name. |
| L5 | `firestore.rules:140-141` | Handoff `fromTime <= toTime` is not checked. | Tightening: `fromTime <= toTime`. |
| L6 | `redaction.ts:151-195`, `197-201` | Literal token text in input is indistinguishable from real tokens. Probe: `Note mentions [PERSON_2] and Maya` restores to `Note mentions Maya and Maya`. This is an integrity issue, not a leak. | Before redaction, neutralise existing `tokenRegex` matches, for example by swapping `[` for `［`. |
| L7 | `rules.json` (no rule) | Addresses (`House 12, Street 5, F-7/2 Islamabad`), spelled-out numbers, `maya at example dot com`, IDN emails (`maya@exämple.pk` is only half redacted) and bare domains (`portal.example.com/joe/123`) are not redacted. 6.6 step 3 (AI assist) runs only when on-device AI exists, so devices without Nano get no coverage. | Record as an accepted risk in SECURITY.md, next to I17. Consider a bare-domain URL rule. |
| L8 | `shared/test-vectors/redaction.json` | No redaction vector with invisible characters. Only `injection.json` I20 covers it. | Add R-vectors for ZW, LRM and NBSP. |
| L9 | `firebase.json:20` | `connect-src https://*.googleapis.com` is broad; for example, it allows `storage.googleapis.com` as an exfiltration channel after XSS. `PROJECT` is still a placeholder in `frame-src`. There is no report endpoint (DevTools-only, as 14.4 intends). | After Report-Only discovery, list the exact hosts in SECURITY.md (14.4). Replace `PROJECT` at HC2. |
| L10 | `firebase.json:8-9` | `immutable` one-year caching also applies to non-hashed `public/` files (`favicon.svg`). This causes staleness only, not a security problem. | Scope the cache rule to `/assets/**`. |

### M7 (Medium): removed member can re-join
- `members create` (`firestore.rules:109-112`) needs only an unexpired invite for this circle. Invites are multi-use until they expire (up to 7 days).
- The removed member's own member doc stored the `inviteCode` (line 110), and every member can read every member doc (line 101).
- JOIN-24 shows that re-joining with a valid invite is allowed.
- **Fix:**
  - Client, no rules change: when the owner removes a member, the same batch deletes all open invites for the circle. The UI tells the owner to issue a new code.
  - Optional rules tightening: `circles/{cid}/bans/{uid}` written by the owner, plus `!exists(bans/uid())` in the member branch. Manager decides.

### M8 (Medium): circle id takeover after a partial delete
This finding is based on inspection; it has not been run on the emulator yet.

How it works:
1. `circles delete` (line 79) succeeds even when subcollection docs remain. Firestore cannot check for that.
2. `isMember` (line 11) checks only the member doc, not whether the circle exists.
3. Once the circle doc is gone, the owner branch (lines 104-107) lets **any** signed-in user who knows the `cid` re-create the circle and their own owner doc.
4. That user can then read any orphaned entries or members. Stale member docs from the old circle also become members of the new one.

The `cid` is disclosed to anyone holding an invite code, through invite `get` (line 48).

The precondition is that the client's cascade delete (8.3 note) was interrupted: offline, crash, or a quota error.

**Fix:**
1. Client order: delete invites, entries, handoffs, digests, then other members (verify each query is empty), then the circle doc, and the owner's own member doc last.
2. Tightening option, Manager decides: never hard-delete the circle doc. Instead, keep a tombstone through an owner-only update to `deleted: true`, so `!exists(circle)` stays false and the id can never be re-created.
3. Add an emulator test for "re-create deleted circle id with orphaned entry".

---

## 6. npm audit high findings (grpc-js), accept or reject

Commands and real output:

```
$ cd web && npm ls @grpc/grpc-js
carerelay-web@0.1.0 ...\carerelay\web
`-- firebase@13.4.0
  `-- @firebase/firestore@4.20.0
    `-- @grpc/grpc-js@1.9.16

$ cd firebase && npm ls @grpc/grpc-js
carerelay-firebase@0.0.0 ...\carerelay\firebase
`-- firebase@13.4.0
  `-- @firebase/firestore@4.20.0
    `-- @grpc/grpc-js@1.9.16

$ cd web && npm audit --audit-level=high
@grpc/grpc-js  <=1.13.5   Severity: high
  GHSA-m9gg-hp2v-232j (getAuthContext can return unauthorized certificates)
  GHSA-f596-whhp-79r4 (server transmits handler error messages in status)
  fix available via `npm audit fix --force` -> Will install firebase@9.14.0 (breaking)
4 high severity vulnerabilities

$ npm view firebase version            -> 13.4.0   (latest; no newer release)
$ npm view @firebase/firestore@latest dependencies -> "@grpc/grpc-js": "~1.9.0"
```

Evidence that the vulnerable code is not shipped to browsers:
- `@firebase/firestore/package.json` exports: the `browser` condition maps to `dist/index.esm.js` / `dist/index.cjs.js`, and the `node` condition maps to `dist/index.node.*`.
- Running `grep -l grpc-js` over `@firebase/firestore/dist` lists only `*.node.*` files (6 files). The browser `index.esm.js` has 0 matches. `common-C7fSmnBW.esm.js` has 0 `@grpc/grpc-js` matches; its only "grpc" strings are the `grpcFlowControlWindow` setting name.
- `web/dist` (current build): `grep -ri grpc web/dist` returns nothing. **Caveat:** the current app does not import firebase yet (0 "firebase"/"firestore" strings in `dist/assets/index-*.js`). The dist check therefore has to be repeated once P2 wires in Firestore.
- Both advisories, read on github.com/advisories, affect the grpc-js **server** (server credentials with `requireClientCertificate:false`, and server method-handler error messages). Patched in 1.13.6 / 1.14.5. CareRelay runs no gRPC server. In `firebase/` the package is only a test-time Node **client** talking to the local emulator.

**Recommendation: ACCEPT** as a documented exception for both `web/` and `firebase/`. Reasons:
1. The affected component is the server side, which is not used.
2. The library is absent from the browser build path.
3. In `firebase/` it is test-only and local.
4. A fix is impossible without breaking changes: firestore pins `~1.9.0`, and `npm audit fix --force` downgrades to firebase 9.14.0. An `overrides` bump to 1.13.6 would run an untested grpc major inside the Node SDK for no benefit.

Conditions for the acceptance:
- (a) After P2 wires in Firestore, run `npm run build` and confirm `grep -ri "grpc-js" web/dist` is empty. Save the output.
- (b) Re-check `npm view firebase version` before HC4 and release, and upgrade if a release moves off grpc-js 1.9.
- (c) Make the CI `npm audit --audit-level=high` gate an explicit, commented exception for exactly these two GHSA IDs, not a blanket `|| true`.
- (d) Record the exception in SECURITY.md under accepted risks.

---

## 7. Secrets scan (14.3)

New `/.gitleaks.toml`. It extends the default ruleset with nothing disabled and adds:
- App Check debug tokens: an assignment form (`FIREBASE_APPCHECK_DEBUG_TOKEN = "<uuid>"`; `= true` is not flagged) and a proximity form (a UUID within 120 characters of "debug token" / "debug secret").
- Service-account JSON: `"type": "service_account"`, `private_key_id`, and file name. The default `private-key` rule already catches PEM bodies.
- Keystore files (`.jks`, `.keystore`, `.p12`, `.pfx`).
- Literal `storePassword`/`keyPassword` in Gradle.
- Signing passwords in `.properties`/`.env` files.

Allow-lists are narrow. Each requires a path **and** a line match:
- `apiKey: "AIza..."` only in `web/src/firebase-config.ts`.
- `"current_key": "AIza..."` only in `android/app/google-services.json`. Firebase docs: Firebase API keys are "OK to include in code". The same page says the Gemini Developer API key "should never be included". There is no global AIza allow-list.
- One documented truncated placeholder line in `docs/OWNER_CONSOLE_STEPS.md:150`. The default `generic-api-key` rule flagged it, but it is not a token (`123a4567-b89c-...`).

Self-test on fake values in the scratchpad (not in the repo) produced 12 expected findings:
- Debug tokens: assignment and two log lines.
- Service-account `type`, `key_id` and file name.
- Keystore file.
- Gradle and properties passwords.
- An AIza key in a non-allow-listed file.
- **A second AIza key inside `firebase-config.ts` under another name.**

The allow-listed `apiKey` and `current_key` lines, `System.getenv(...)`, `${KS}` and `FIREBASE_APPCHECK_DEBUG_TOKEN = true` were correctly not flagged.

Repository scans, real output (`.gitleaks.toml` picked up automatically):

```
$ gitleaks detect --source . --redact -v
INF 8 commits scanned.
INF scanned ~935717 bytes (935.72 KB) in 557ms
INF no leaks found                      (exit 0)

$ gitleaks detect --source . --log-opts="--all" --redact
INF 8 commits scanned.
INF scanned ~935717 bytes (935.72 KB) in 556ms
INF no leaks found                      (exit 0)

$ gitleaks detect --source . --no-git --redact -v      (working tree incl. untracked)
INF scanned ~1607307 bytes (1.61 MB) in 526ms
INF no leaks found                      (exit 0)
```

Before the placeholder allow-list was added, the history scan reported 1 finding: `generic-api-key`, `docs/OWNER_CONSOLE_STEPS.md:150`, commit 35b9789. That is the placeholder described above.

Manual check: `git ls-files` shows no tracked `.env*`, keystore, service-account, `google-services`, debug-token, log or image files.
Open item, already logged: `docs/MASTER_GUIDE.*` contains personal context (DECISIONS.md, owner question 1).

---

## 8. Not done in this task (later phases)
- `scripts/attack/*.mjs` (14.2): there is no dev project yet, so nothing was written or run.
- 14.5 scans: CodeQL runs on push, and ZAP and headers checks need a running hosting URL.
- Checking the Redaction Shield against real outgoing requests: AI calls are not wired yet.
- SECURITY.md and the 14.6 sign-off: **sign-off is not given.** H1 is open and M1-M8 are pending.
