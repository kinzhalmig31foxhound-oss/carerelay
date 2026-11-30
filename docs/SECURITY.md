# Security

This page summarizes how CareRelay protects care notes, what was tested, and what is still open. It
is based on the code, `firebase/firestore.rules`, the review reports in `docs/security/`, and the
decision log in `docs/DECISIONS.md`.

To report a problem, open an issue in the GitHub repo (https://github.com/kinzhalmig31foxhound-oss/carerelay/issues). Never post secrets, tokens or
real personal data in an issue.

## Threat model summary

**What we protect:** the care notes of a family circle, the names and phone numbers inside them, and
the free AI quota of the project.

| Threat | Main controls |
|---|---|
| Someone outside the circle reads or writes care data | Firestore rules: every read and write of circle data needs a member document; invites can be read only by exact code and only while valid; collection-group queries are denied |
| A member forges data (other author, fake owner role, wrong types, huge fields, client clock times) | Rules fix every document's fields, types and lengths; `authorUid` must be the writer; `authorName` must equal the writer's member name; timestamps must be server time; the owner role cannot be gained by joining |
| A removed member comes back | One batch removes the member, writes a ban, and stamps `invitesValidAfter`, which revokes every older invite code. Anonymous users who sign in again under a new uid still cannot use an old code |
| A deleted circle is reused or read | Circles are never hard-deleted. A tombstone blocks all new writes and joins; only the owner can still list children, for cleanup; the id can never be re-created |
| Private text reaches the cloud model | On-device first; Redaction Shield with fail-closed blocking; consent sheet with the exact text; Private only mode; router uses only `ONLY_ON_DEVICE` / `ONLY_IN_CLOUD` |
| Prompt injection inside a note | Note text sits between delimiter tags that the shield neutralizes; prompts say the text is data; output must match a JSON schema and is validated and clipped |
| Script injection through model output or notes | Output is plain text rendered by React; HTML sinks and `eval` are banned by ESLint and by `scripts/check-forbidden.mjs` in CI |
| Abuse of the AI endpoint from outside the app | App Check (reCAPTCHA Enterprise) on every AI request; AI Logic enforces App Check |
| Leaked secrets | gitleaks with custom rules in CI over the full history; `.env*`, keystores and service-account files are git-ignored |
| Surprise costs | Spark plan, no billing account, free-tier models only; Remote Config cannot switch to image, audio, Live or billing-only models |

## Firestore rules

The rules are in [firebase/firestore.rules](../firebase/firestore.rules). The exact writes clients must
send are in [CLIENT_WRITE_CONTRACT.md](CLIENT_WRITE_CONTRACT.md).

Approach:

- Deny by default. Each collection lists exactly which actor may get, list, create, update or delete.
- Fixed key sets, types and string lengths for every document. Lists are capped (for example at most
  8 items and 4 to-dos per entry) and each element is checked.
- Server time only for `createdAt`, `joinedAt`, `deletedAt` and `invitesValidAfter`.
- Soft delete (tombstone) for circles, then cleanup by the owner in batches.
- Bans plus a revocation stamp when a member is removed.
- Demo circles are single-user: no invites, no joins, and seed entries only from the creator.
- Invite codes: 10 characters from a 31-symbol alphabet (about 49.5 bits), generated with
  `crypto.getRandomValues` and rejection sampling, valid for at most 7 days.

**618 rules tests**, all run on the local emulator with the offline project `demo-carerelay`, never
against a real project:

| File | Tests | Covers |
|---|---|---|
| `matrix.test.ts` | 225 | 9 collections x 5 actors x 5 operations |
| `edge.test.ts` | 157 | invalid types, extra fields, oversize strings, list limits, client timestamps, expired and wrong-circle invites, role escalation, attack cases |
| `hardening.test.ts` | 170 | bans, tombstone delete and resume, list element checks (including Urdu and emoji sizes), attribution, invite alphabet, mirror names, handoff window, multi-step flows |
| `retest.test.ts` | 66 | invite revocation stamp, invite reads, demo circles, duplicate display names, end-to-end flows |

Mutation testing showed that the tests catch weakened rules. In the first review, 39 single-change
mutants were run against the full suite: 38 were killed, and the one survivor was an equivalent
mutant, so the redundant clause was removed. After the retest fixes, 18 of 18 mutants were killed.
Commands and details: [TESTING.md](TESTING.md).

## App Check

- Web: reCAPTCHA Enterprise provider with a score-based website key
  (`ReCaptchaEnterpriseProvider` in `web/src/firebase.ts`). Since 30 Nov App Check runs on a second
  Firebase app (`carerelay-ai`, same project) that only Firebase AI Logic uses: it starts before AI
  Logic on that app, so every AI request carries a token, and it is warmed up right after sign-in.
  Auth, Firestore and Remote Config run on the main app without App Check (none of them enforce it),
  so a slow or blocked reCAPTCHA can no longer stop the sign-in or the family data. Tokens refresh
  automatically.
- Firebase AI Logic enforces App Check automatically (Firebase docs, checked 26 Nov 2026).
- **Debug tokens only in development.** The debug provider is switched on only in development builds
  (the Vite dev server on localhost). Production builds never set it. The SDK prints the token in the
  browser console; it is registered by hand in the Firebase console and never written to a file.
  `.gitleaks.toml` has two rules that flag a debug-token value in any committed file.
- The production reCAPTCHA key never lists `localhost`. Local work uses a separate development
  project and key.
- Projects without billing get the free reCAPTCHA Essentials tier (10,000 assessments per month per
  organization). Beyond that, requests fail; there is no charge.

## Redaction Shield: fail closed

`web/src/ai/redaction.ts` never throws and never returns raw text on failure. On input over 20,000
characters, on too deeply nested tags, or on any internal error, it returns `blocked: true` with
empty text. The router then sends nothing to the cloud and saves a plain note or a rule-based result.
Every repeated pattern in `shared/redaction/rules.json` is bounded, which removes the slow-regex and
stack-overflow cases found in review. Unicode tricks found in review (invisible characters,
non-Latin and full-width digits, decomposed accents, look-alike brackets) are folded before matching.

The Redaction Shield rules and the Firestore rules were frozen on 28 Nov 2026 (shared v6, 618 rules
tests); since then only real bugs are fixed.

## Model output is text only

- Model output is parsed as JSON where a schema applies, checked against the schemas in
  `shared/schemas`, clipped to the Firestore limits, and stored as plain strings.
- The UI renders it with React text nodes only. There is no `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `eval` or `new Function` in the source.
- Two checks enforce this: ESLint `no-restricted-syntax` rules in `web/eslint.config.js`, and
  `node scripts/check-forbidden.mjs`, which CI runs together with its self-test. Component tests
  render XSS strings and check that they appear as text.
- The F1 prompt sends the note between `<note>` tags; `<` and `>` in user text are neutralized first,
  so a note cannot close the tag.

## Remote Config guard

Remote Config can change model names, prompts and token limits without a code change. The app checks
every value: model names must look like `gemini-*` text models, and names containing `image`, `tts`,
`live`, `neon`, `carbon` or `argon` are rejected; prompts must be 1-4,000 characters; token limits must
be whole numbers from 1 to 8,192. Anything else falls back to the built-in default.

## Secrets scanning and supply chain

- **gitleaks 8.30.1** with `.gitleaks.toml`: all built-in rules plus rules for App Check debug tokens,
  service-account keys and Android signing secrets. CI scans the working tree and the full git
  history. Local scans recorded in the review found no leaks.
- The Firebase web config (including its API key) is public by design and lives in
  `web/src/firebase-config.ts`. gitleaks allows it only on that one line of that one file. The
  "Gemini Developer API key" created by Firebase is never copied into the repo.
- **npm audit exception (accepted).** `npm audit` reports 4 high findings through
  `firebase -> @firebase/firestore -> @grpc/grpc-js` (GHSA-m9gg-hp2v-232j, GHSA-f596-whhp-79r4).
  They concern gRPC servers; grpc-js is only in Firestore's Node build, and the browser bundle has 0
  grpc-js references. No non-breaking fix exists. The CI audit step reports but does not block, and
  this exception covers exactly those two advisories.
- **CodeQL** (JavaScript/TypeScript) and **Dependabot** are configured. CI has not run yet; it starts
  after the repo is pushed.

## Hosting headers

`firebase/firebase.json` sets HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`,
`Permissions-Policy`, `Cross-Origin-Opener-Policy`, `X-Frame-Options: DENY`, and a Content Security
Policy in report-only mode. The Hosting emulator does not send custom headers, so
`firebase/tests/check-headers.mjs` must be run against the live site after each deploy. Last run:
30 Nov 2026 on https://carerelay-hybrid-38729.web.app, 8 of 8 paths OK.

## Known limitations

These are open or accepted. None is hidden by the UI.

1. **Redaction is best effort.** Accepted gaps (`shared/redaction/rules.json`, `acceptedRisks`):
   spelled-out or split identifiers ("zero three zero zero...", "W-a-r-d 7"); names that are neither
   circle members nor private words; lowercase or numberless addresses and city names; lowercase
   IBANs; some obfuscated emails; transliterations of a name into another script; very long domain
   or address chains are matched only in part; some number lists may be over-redacted as phone
   numbers. Users can add words to Private words or use Private only mode.
2. **Former members' names (fixed 29 Nov).** Handoff and digest log lines include each entry's
   author name. The shield now hides every author name in those lines, including people who have
   left or were removed (`withAuthorNames` in `web/src/ai/router.ts`, with tests). Names written
   inside note text about people who were never members still rely on the shield's other rules
   and on Private words.
3. **Duplicate display names.** Rules accept a joiner who picks the same name as another member.
   Rules bind `authorUid` and the owner role, which cannot be spoofed, and the UI shows authors by uid:
   an "Owner" badge from the role, an avatar colour from the uid, "(joined <date>)" when two names
   collide, and a warning to the owner when a new member uses an existing name.
4. **Invite codes are bearer secrets.** Anyone holding a valid code can see the circle name and join
   until the code expires (7 days) or is revoked. Owners can revoke a code, and removing a member
   revokes all older codes.
5. **Anonymous accounts.** There is no account recovery. A removed person can sign in again under a
   new uid, but needs a code created after the removal.
6. **No per-user AI rate limit yet.** Firebase AI Logic's default per-user limit is 100 requests per
   minute. Lowering it to 20 is planned (OWNER_CONSOLE_STEPS.md, Part C2) but not confirmed. Today
   the project's free-tier quota (for `gemini-3.5-flash-lite`: 15 requests per minute, 500 per day)
   is the hard cap: a heavy user could use up the day's quota, and cloud features would then fall
   back to plain notes for everyone until it resets.
7. **App Check for Firestore is not enforced.** Firestore and Auth requests carry no App Check token
   (they run on the main app, see App Check above). Enforcing App Check for them later means adding
   App Check to the main app again. The security rules are the main control for data.
8. **CSP is report-only.** Its `frame-src` now names the real project. A first visit in a fresh
   Chrome profile (30 Nov) logged report-only violations of `trusted-types default`: the Firebase SDK
   creates a policy named `firebase-js-sdk-policy`, reCAPTCHA creates `goog#html` and its script URL
   is assigned without a TrustedScriptURL. Enforcing the current policy would therefore break App
   Check and with it the cloud AI. It stays report-only until the Trusted Types directives allow those
   policies and every path is tested (Gemini Nano in Chrome, Safari, Firefox).
9. **No replay protection.** Limited-use App Check tokens were cut; the app uses normal session
   tokens.
10. **Client-side only checks.** The 5-circle limit and "the last owner cannot leave" are enforced in
    the app, not in the rules.
11. **Local data on shared computers.** The Firestore offline cache, settings and ledger live in the
    browser profile.
12. **Not tested on real hardware.** The on-device path has only been tested with fakes.
13. **Review status.** The P1 review and its retest are in `docs/security/`. The retest fixes landed
    (shared v6, 618 rules tests), but a final security sign-off is not recorded, and the planned
    attack scripts and live outgoing-request checks were not done.
