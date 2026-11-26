# Security review P1 - retest (P1-SEC1 re-review)

Reviewer: security-engineer. Date: 26 Nov 2026. Scope: fixes for `docs/security/REVIEW-P1.md` in commits
fa1fe1f (redaction v4), 7912a25 (validation, shared v5) and 2b1a314 (rules hardening), read with
`git diff b1017da..HEAD -- shared web/src/ai firebase`.

This was a read-only review. No code, rules, DECISIONS or STATUS were changed, there were no git writes,
and no real Firebase project was contacted. The rules probes ran only on the local emulator
(`--project demo-carerelay`). All probes are throw-away scripts in the session scratchpad:
- a copy of the current `web/src/ai/redaction.ts`, which loads the real `shared/redaction/rules.json` (v4, `shared/VERSION` 5);
- `rulesprobe.cjs`, which uses `@firebase/rules-unit-testing` against the real `firebase/firestore.rules`;
- a desktop JDK 21 port of the engine (`Port.java`, `SoeJ.java`, `BoundJ.java`, `NdJ.java`).

Every output quoted below is real.

## 0. Summary

**Phase-1 security gate: NOT green.**
- High: 0 open. H1 is fixed.
- Medium: 3 open. N1 and N2 are new; M7 is only partially fixed.
- Under the owner's "no cuts" policy (DECISIONS row 32), all three must be fixed and re-tested before sign-off.
- 14.6 sign-off is not given. Later-phase items are also still open: `scripts/attack`, the 14.5 scans, SECURITY.md, and checking real outgoing requests.

| ID | Sev (orig) | Status | Sev now | One line |
|---|---|---|---|---|
| H1 | High | **Fixed** | - | Urdu, Arabic-Indic, fullwidth, Devanagari and math digits are folded to ASCII. |
| M1 | Medium | **Fixed** | - | LRM, LRO, CGJ, tag characters, Hangul filler and U+180E are all stripped. |
| M2 | Medium | **Fixed** | - | NFD "José" is now matched. |
| M3 | Medium | **Fixed** | - | The guard runs before redaction, repeats until stable, and neutralises `<` and `>`. All 5 probes pass. |
| M4 | Medium | **Partially** | Medium (see N1) | The probe strings are fixed. A trailing short number makes the whole card or phone leak (N1). |
| M5 | Medium | **Fixed** (residual Low N8) | Low | All 3 probe strings are fixed. Some other DOB phrasings still slip through. |
| M6 | Medium | **Fixed for JS + desktop JDK** | - | JDK port passes 163/163 vectors. On-device Android ICU is not verified yet. See N2. |
| M7 | Medium | **Partially** | **Medium** | Same-uid re-join is denied. A banned user with a **new uid** (new anonymous sign-in) re-joins with the still-valid code. |
| M8 | Medium | **Fixed** | - | Tombstone; re-creating the id or writing to it is denied (emulator). |
| L1 | Low | **Fixed (rules)** / client open | Low | List contents are typed and capped. The client-side schema check on read is still P2 work. |
| L2 | Low | **Partially** | Low (N6) | The binding is to a self-chosen, non-unique displayName. The seed exception is open to any demo-circle member. |
| L3 | Low | **Fixed (rules)** | - | `^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$` gives 31^10, about 2^49.5. The client RNG is not written yet. |
| L4 | Low | **Fixed** | - | A spoofed mirror name is denied, and so is a spoofed invite circleName. |
| L5 | Low | **Fixed** | - | `fromTime <= toTime <= now+5m`. |
| L6 | Low | **Fixed** | - | A typed `[PERSON_2]` is restored as the literal text, not as "Maya". |
| L7 | Low | **Partially (accepted-risk list)** | Low | Obfuscated emails, IDN emails, bare domains and simple addresses are now caught. Lowercase and numberless addresses remain. SECURITY.md is pending. |
| L8 | Low | **Fixed** | - | Vectors now contain ZW, LRM, NBSP, U+202F, U+06F0, U+FF10 and U+0301. |
| L9 | Low | **Not fixed (scheduled)** | Low | The `PROJECT` placeholder is still in `frame-src`, and `connect-src *.googleapis.com` is unchanged. The projects now exist. |
| L10 | Low | **Fixed (config)** | - | `/assets/**` is immutable, other root files are cached for 1 h, and HTML is `no-cache`. This can only be checked after deploy. |
| **N1** | - | **New** | **Medium** | PHONE/CARD: a candidate that is rejected is never retried shorter, so `0300 123 4567 10 20 30` and `4111 1111 1111 1111 2 times` reach the cloud unchanged. |
| **N2** | - | **New** | **Medium** (Android) | Unbounded group repetition in URL_BARE, EMAIL_OBFUSCATED and ADDRESS causes a `StackOverflowError` in java.util.regex from 1,410 characters (266 with a 256 KB stack). |
| N3 | - | New | Low | EMAIL regex is O(n²) in JS: 10k chars about 150 ms, 200k chars 55.7 s. Field caps bound it today. |
| N4 | - | New | Low | The name boundary excludes `_`, so `_Maya_` (WhatsApp italics) leaks. |
| N5 | - | New | Low | Arabic-script letter variants: a name stored as مایا (Farsi yeh) does not match مايا (Arabic yeh). |
| N6 | - | New | Low | The demo seed exception: any member of any `demo:true` circle can post entries under any authorName. Any user can create a `demo:true` circle. |
| N7 | - | New | Low | A card separated by `/` or `,`, or a Luhn-valid Mastercard whose 4 groups all look like HHMM times, is left unchanged. |
| N8 | - | New | Low | DOB residuals: a newline after the keyword, `1948/03/12` (partial leak), `March the 3rd, 1948`, `born in March 48`. |
| N9 | - | New | Low | The client contract wrongly claims the ban blocks re-join "even with a still-valid code"; invites of a deleted circle keep `circleName`. |
| N10 | - | New | Info | Small residual gaps: see section 3. |

No High findings are new.

---

## 1. Retest evidence - Redaction Shield

The probe context is alias `Nana`, members `Maya`, `Aunt Rosa`, `José`, `Élodie`, `Joe`, and private word `Ward 7`.
Output format: input => output, followed by the redaction count.

### H1 - Fixed
```
"Call ۰۳۰۰-۱۲۳۴۵۶۷"        => "Call [PHONE_1]" 1
"CNIC ٣٥٢٠٢-١٢٣٤٥٦٧-١"     => "CNIC [ID_1]" 1
"Call ０３００１２３４５６７"  => "Call [PHONE_1]" 1
"Call ०३००-१२३४५६७"        => "Call [PHONE_1]" 1      (Devanagari)
"Call 𝟎𝟑𝟎𝟎-𝟏𝟐𝟑𝟒𝟓𝟔𝟕"       => "Call [PHONE_1]" 1      (math bold, supplementary)
"DOB ۱۲/۰۳/۱۹۴۸"           => "DOB [DOB_1]" 1
```
I checked digit values exhaustively. `decimalDigitValue()` (`web/src/ai/redaction.ts:115-124`) was run on all 760 non-ASCII `\p{Nd}` code points in Node 24 (Unicode 17.0) and compared with Java `Character.digit(cp,10)`: 0 mismatches. 90 of these code points are not Nd in JDK 21 (Unicode 15). They are recent scripts and are covered by the existing `dialect.unicodeVersion` acceptance (`rules.json`).
Not folded, because they are not `Nd`: superscript `⁰³⁰⁰-¹²³⁴⁵⁶⁷` and circled `⓪③…`. Both are left unchanged; see N10.

### M1 - Fixed
LRM, LRO, CGJ, the tag characters U+E0049..E004E, Hangul filler U+3164, U+200C, U+1D173 and U+180E between letters of "Maya" all give `[PERSON_2] came`.
The red-flag normaliser uses the same strip definition (`shared/safety/red-flags.json` stripInvisible, which the shared tests check for equality).

### M2 - Fixed
`"José visited"` (NFD) and `"JOSÉ visited"` (NFD) both give `[PERSON_4] visited`.

### M3 - Fixed
```
"<</note>/note> evil"      => " evil" 0
"Ma</note>ya gave tea"     => "[PERSON_2] gave tea" 1
"Call 0300-123</note>4567" => "Call [PHONE_1]" 1
"<note id=1>x"             => "x" 0
"＜/note＞x" / "﹤/note﹥x"  => "x" 0
"Ma<b>ya"                  => "Ma‹b›ya" 0
"</noſe>x"                 => "‹/noſe›x" 0
```
After preprocessing, the text contains no `<` or `>` at all, because the guard neutralises them (`rules.json` delimiterGuard). Lookalikes that survive are U+3008/3009 and U+2329/232A (`〈/note〉`) and HTML entities (`&lt;/note&gt;`). None of these is the real prompt delimiter. Output is schema-constrained and validated, so this is Info only (N10).
NFC cannot re-create `<`. `<` + U+0338 composes to `≮`, which is harmless.

### M4 - Partially fixed (see N1, N7)
```
"Card 4111 1111 1111 1111 paid"        => "Card [CARD_1] paid" 1
"Card 3782 822463 10005 paid"          => "Card [CARD_1] paid" 1
"Card 4111 1111 1111 1112 paid"        => "Card [ID_1] paid" 1      (non-Luhn -> PHONE overflow -> ID)
"IBAN PK36 SCBL 0000 0011 2345 6702"   => "IBAN [IBAN_1]" 1
"IBAN PK36SCBL0000001123456702"        => "IBAN [IBAN_1]" 1
"GB29 NWBK 6016 1331 9268 19"          => "[IBAN_1]" 1
"iban pk36 scbl 0000 0011 2345 6702"   => "iban pk36 scbl [ID_1]" 1  (account digits redacted; country/bank code left - acceptable)
```

### M5 - Fixed (residuals in N8)
`Date of birth: 12/03/1948`, `DOB 3rd March 1948`, `Birthday 12 March 1948`, `born on the 3rd of March, 1948`, `dob: 12-03-48` and `d.o.b 12/3/1948` are all redacted to `[DOB_1]`.

### M6 - Fixed for JS and desktop JDK
- JS: NBSP, U+202F, U+3000, TAB and LF inside "Aunt Rosa" all give `[PERSON_3]`. `élodie` and `ÉLODIE` give `[PERSON_5]`.
- JDK 21 port, re-exported from the current rules and vectors: `java 21.0.13.1 pass=163 fail=0`.
- Android ICU on a device is still unverified (DECISIONS row 33), and N2 blocks the Android port.

### L6 - Fixed
`"Note mentions [PERSON_2] and Maya"` becomes `"Note mentions ［PERSON_2］ and [PERSON_2]"`, and restore gives `"Note mentions [PERSON_2] and Maya"`.

### L7 - Partially fixed (accepted-risk list)
Now redacted:
- `House 12, Street 5, F-7/2 Islamabad` gives `[ADDRESS_1] Islamabad`.
- `maya at example dot com` gives `[EMAIL_1]`.
- `maya@exämple.pk` gives `[EMAIL_1]`.
- `portal.example.com/joe/123` gives `[URL_1]`.

Not redacted, and listed in `rules.json` acceptedRisks: `house 12 street 5` and `12 elm street`. They must be copied into SECURITY.md.

---

## 2. Retest evidence - Firestore rules

The existing suite passes on the emulator: `npm run test:rules:emu` gives `Test Files 3 passed (3) / Tests 552 passed (552)`.

My additional probes, from `rulesprobe.cjs` on the emulator:
```
RP-1a banned frank, same uid, rejoins: DENIED
RP-1b banned frank as NEW uid frank2 rejoins with same still-valid code: ALLOWED
RP-1c frank2 lists entries after rejoin: ALLOWED
RP-2a demo owner creates invite for demo circle: ALLOWED
RP-2b mallory joins demo circle: ALLOWED
RP-2c non-owner member writes source=seed entry with authorName "Judge": ALLOWED
RP-2d any user creates a real circle with demo:true: ALLOWED
RP-3a mallory joins c1 with displayName "Alice" (= owner): ALLOWED
RP-3b mallory writes entry with authorName "Alice": ALLOWED
RP-4a owner renames tombstoned circle: DENIED
RP-4b owner removes the deleted field: DENIED
RP-4c member frank lists entries of tombstoned circle: DENIED
RP-4d member frank writes entry in tombstoned circle: DENIED
RP-4e new user joins tombstoned circle with valid code: DENIED
RP-4f re-create circle id c1 (takeover): DENIED
RP-4g zed writes owner member doc alone in tombstoned c1: DENIED
RP-4h owner lists entries for cleanup (expected allow): ALLOWED
RP-4i owner writes a new entry in tombstoned circle: DENIED
RP-4j owner removes member without ban in tombstoned circle (expected allow): ALLOWED
RP-5a mirror name not equal to circle/invite name: DENIED
RP-5b invite with spoofed circleName: DENIED
```

- **Soft delete / `live()`: no bypass found.** I could not un-tombstone, rename, re-create, take over, write to, or (as a non-owner) read a tombstoned circle (RP-4a..4i). `live()` (`firestore.rules:23`) errors on a missing circle doc, and that error denies the request.
- **Expression and access-call limit DoS: none found.** Every cross-user document the rules read has a bounded size: member doc (displayName ≤ 40), circle doc, invite, ban. No rule iterates over data written by another user. List checks are unrolled and fixed at 8, 5 or 4 elements (`firestore.rules:41-76`). A member therefore cannot write data that pushes another member's legitimate write over the 1,000-expression or 10/20 access-call limit. The headroom on the author's own worst-case entry is below 2x (DECISIONS row 38). This is a maintenance constraint, not an attack.

---

## 3. Findings that need action

### M7 (Medium, partially fixed) - banned user re-joins under a new uid
- **Where:** `firebase/firestore.rules:200-206`. The ban is keyed by uid: `!exists(.../bans/$(uid()))`. `docs/CLIENT_WRITE_CONTRACT.md:110-112`.
- **Evidence:** RP-1b and RP-1c. Anonymous auth (guide line 474, "Start: anonymous") lets a removed user get a new uid in one tap. The invite code is a bearer secret the user already holds, and it stays valid for up to 7 days. Client-side invite deletion only covers "every invite code this device holds". Codes made on the owner's other device survive, and so do codes whose deletion failed.
- **Contract error:** line 112 says "The ban alone already blocks the removed user, even with a still-valid code held on another device." That is only true for the same uid.
- **Fix (rules, recommended):** revoke codes server-side by time.
  1. Circle update: allow an owner-only branch `affectedKeys().hasOnly(['invitesValidAfter']) && request.resource.data.invitesValidAfter == request.time`. Send it in the same batch as remove + ban. That batch becomes 3 writes, still within the limits in contract §11.
  2. Member join: add `&& (!('invitesValidAfter' in get(circlePath(cid)).data) || get(/databases/$(db)/documents/invites/$(request.resource.data.inviteCode)).data.createdAt > get(circlePath(cid)).data.invitesValidAfter)`. These are the same docs that are already read, so no new access calls.
  3. Add emulator tests: "banned user, new uid, old code: deny" and "new code after removal: allow".
  4. Correct the contract at line 112.
- **Alternative:** formally accept the risk in DECISIONS and SECURITY.md, with the UI showing new joiners to the owner.

### N1 (Medium, new) - phone or card next to short numbers is sent in full
- **Where:** `shared/redaction/rules.json:225-241` (CARD: the optional 5th group `(?:\1[0-9]{1,3})?`), `:243-273` (PHONE overflow "every group after the first ≥ 3 digits"), and `web/src/ai/redaction.ts:302-303` and `:336`. A rejected candidate is skipped whole (`continue`). No shorter prefix is tried, so ID_DIGITS never sees groups of fewer than 6 digits.
- **Probe:**
  ```
  "Call 0300 123 4567 10 20 30"       => "Call 0300 123 4567 10 20 30" 0
  "Call +92 300 123 4567 10 20"       => "Call +92 300 123 4567 10 20" 0
  "Card 4111 1111 1111 1111 2 times"  => "Card 4111 1111 1111 1111 2 times" 0
  "Card 4111 1111 1111 1111 1 more"   => "Card 4111 1111 1111 1111 1 more" 0
  ```
  A related integrity issue: `"Dr 0300 123 4567 2 tablets at 9"` becomes `"Dr [PHONE_1] tablets at 9"`. The dose "2" is swallowed into the token, so the model cannot see it.
- **Fix (fail closed):**
  1. In `acceptMatch`/`replaceAll`, when a CARD or PHONE candidate is rejected because of `maxDigits`, Luhn, or overflow, retry the **longest prefix that ends at a digit-group boundary** and passes accept. Redact that prefix and continue scanning after it. This also fixes the dose case: `0300 123 4567` becomes PHONE and ` 2 tablets` stays.
  2. Change CARD's 5th group to exactly `\1[0-9]{3}` (19-digit PANs are 4-4-4-4-3), so `… 1111 2` cannot be absorbed.
  3. Add a safety net: any rejected candidate whose first three digit groups hold ≥ 10 digits becomes `[ID_n]`.
  4. Add the 4 probe strings and the dose string as R-vectors (shared v6) and run them through the JDK port as well.

### N2 (Medium, new; blocks the Android port) - StackOverflowError in java.util.regex
- **Where:** `rules.json:150` EMAIL_OBFUSCATED (`(?:…[\p{L}\p{N}\-]+)*`), `:174` URL_BARE (`(?:[A-Za-z0-9][A-Za-z0-9\-]{0,62}\.)+`), `:194` ADDRESS (outer `(?:,?[ ](…))*` and `(?:[\-/][0-9A-Za-z]{1,4})*`). The JDK's backtracking matcher recurses once per group iteration.
- **Probe, desktop JDK 21 (smallest failing input, binary search):**
  ```
  default stack:  EMAIL_OBFUSCATED 'x@'+'a.'x704 (1410 chars); URL_BARE 'a.'x1832 (3664); ADDRESS 'House 1, 'x479 (4311);
                  ADDRESS 'House 1'+'-1'x1602 (3211); EMAIL_OBFUSCATED 'x at '+'a dot 'x1251 (7511)
  -Xss256k:       EMAIL_OBFUSCATED 266 chars; URL_BARE 568; ADDRESS 675 / 808 / 909
  ```
  `StackOverflowError` is an `Error`, not an `Exception`. The Android JVM unit tests (6.6 "same vectors") will crash on it. If the app code catches `Throwable` and then sends the raw text, the result is a PII leak. Android on a device uses ICU's regex engine, which has its own backtrack-stack limit; its behaviour there is **unverified**. JS (V8) did not throw on 200k-char inputs, but see N3.
- **Fix:**
  1. Bound every repeated group in `rules.json`: URL_BARE `{1,10}`, EMAIL_OBFUSCATED inner `{0,8}`, ADDRESS outer `{0,6}`, ADDRESS `[\-/]…` `{0,4}`. Verified on the JDK: URL_BARE with `{1,10}` on 10k chars at `-Xss256k` returns `ok matches=0` (the unbounded form gives `SOE`), and it still matches `a.b.example.com`.
  2. Engines must cap the input per `redact()` call. Redact note text (≤ 1200, contract §7) and **each compaction line** separately, not one 80k-character joined log.
  3. Engines must **fail closed**. Any `Throwable`/exception from `redact()` means the text is not sent to the cloud (on-device or "none" path instead). Add an engine test that forces an error.
  4. Add a shared test that runs every pattern on the 15 adversarial inputs at 10k chars in the JDK port, with a stack of 256 KB or less.

### N3 (Low) - EMAIL regex quadratic time (JS)
- **Where:** `rules.json:142`. The leading `[\p{L}\p{N}._%+\-]+` has no lookbehind, so every start position rescans the run.
- **Measurements (each pattern on 10k-char inputs; the worst was always EMAIL):**
  - JS: 135-185 ms. The next-slowest pattern, EMAIL_OBFUSCATED, took 2 ms.
  - JDK: 415-545 ms.
  - JS scaling: 20k chars 0.56-0.81 s, 40k chars 2.29 s. The full `redact()` on 200k chars of `a.` took 55.7 s.
- **Bounded today:** item text is ≤ 120 characters, follow-ups ≤ 120, rawNote ≤ 1200, so a long run without spaces cannot come from another member's data.
- **Fix:**
  1. Add `(?<![\p{L}\p{N}._%+\-])` in front of EMAIL, as EMAIL_OBFUSCATED already has. This makes it linear in practice.
  2. Apply the input cap from N2.

### N4 (Low) - underscore boundary hides names
- **Where:** `rules.json:135` `(?<![\p{L}\p{N}_]){NAME}(?![\p{L}\p{N}_])`.
- **Probe:** `"_Maya_ came"` gives `"_Maya_ came" 0` and `"Maya_ came"` gives 0. By contrast `*Maya*`, `#Maya`, `@Maya` and `Maya-ji` are redacted. WhatsApp italics (`_…_`) are pasted text.
- **Fix:** drop `_` from both classes: `(?<![\p{L}\p{N}])…(?![\p{L}\p{N}])`. Add vectors `_Maya_` and `_Maya came_`.

### N5 (Low) - Arabic-script letter variants
- **Where:** `web/src/ai/redaction.ts:212`. Each letter becomes the one-character set `[c]`.
- **Probe:** with the member name `مایا` (U+06CC), `"مايا آئیں"` (U+064A) is left unchanged (0 redactions), while `"مایا آئیں"` gives `[PERSON_3]`.
- **Why it happens:** Urdu, Arabic and Persian keyboards emit different code points for ی/ي/ى, ک/ك and ہ/ه/ە, and NFC does not unify them.
- **Fix:** in `nameEscaping`, emit an equivalence set instead of `[c]` for these groups:
  - `[\u064A\u06CC\u0649]`
  - `[\u0643\u06A9]`
  - `[\u0647\u06C1\u06D5]`
  - `[\u06BE]` (keep separate)
  - `[\u0623\u0625\u0622\u0627]` (optional)

  List the groups in `rules.json` so the JS and Java engines stay identical, and add vectors.

### N6 (Low) - seed exception usable by any demo-circle member
- **Where:** `firestore.rules:185-189` (`authorOk`), `:141` (`demo is bool` is chosen by the creator), `:111-126` (invites are allowed for demo circles).
- **Evidence:** RP-2a..2d. Any user can create a `demo: true` circle and invite real people into it. After that, any member can post `source:'seed'` entries under any authorName, for example the owner's.
- **Fix:**
  - `d.source == 'seed' ? (isOwner(cid) && get(circlePath(cid)).data.demo == true) : …`. `isOwner` reads the member doc that `isMember` already reads.
  - Optionally deny invite create when `get(circle).data.demo == true`.
  - Add tests for both.

### L2 residual (Low) - impersonation by choosing a duplicate displayName
- **Where:** `firestore.rules:207` (member `displayName` is free text at join) and `:188`.
- **Evidence:** RP-3a and RP-3b. A joiner named "Alice" authors entries as "Alice".
- **Fix:** rules cannot enforce uniqueness cheaply. In the client, attribute entries by `authorUid`: show "Alice (joined 26 Nov)" when two members share a name, and warn the owner when a join duplicates a name. Record this in SECURITY.md.

### N7 (Low) - card separators and the time guard
- **Where:** `rules.json:225-241` (separator class `[ .\-]`; `rejectIfEveryGroupIsTime`).
- **Probe:**
  - `Card 4111/1111/1111/1111` is left unchanged, and so is `Card 4111,1111,1111,1111`.
  - The Luhn-valid Mastercard 2-series number `2221 0012 2359 0008` is left unchanged: every group looks like HHMM, so both CARD and PHONE reject it. The contiguous `2221001223590008` is redacted as `[ID_1]`.
- **Fix:**
  - Add `/` and `,` to the CARD separator class.
  - Apply the time guard only when the match does **not** pass Luhn. Medication time lists are almost never Luhn-valid 16-digit sequences, and over-redaction is accepted.

### N8 (Low) - DOB residuals
- **Where:** `rules.json:202`.
- **Probe:**
  - `DOB:\n12/03/1948` is left unchanged (0). The pattern only allows `[ ]*` between the keyword and the date.
  - `DOB 1948/03/12` gives `DOB [DOB_1]/03/12`. The year-first slash form is missing, so the bare-year branch matches and day and month leak.
  - `DOB: March the 3rd, 1948` is left unchanged.
  - `born in March 48` is left unchanged.
- **Fix:**
  - Use `[\t\n\x0B\f\r ]*` after the keyword and separator.
  - Add `[0-9]{4}[/.\-][0-9]{1,2}[/.\-][0-9]{1,2}` before the bare-year branch.
  - Allow `(?:the[ ]+)?` between the month and the day.
  - Allow `[0-9]{2}` after a month name.
  - Add vectors.

### N9 (Low) - contract wording and data minimisation for invites
- `docs/CLIENT_WRITE_CONTRACT.md:112` is incorrect (see M7).
- Invites of a tombstoned circle keep `circleName` and `createdBy`, and any holder of the code can read them indefinitely (`firestore.rules:109`).
- **Fix:**
  - Rules: `allow get: if signedIn() && resource.data.expiresAt > request.time` (expired invites become unreadable).
  - Optionally a Firestore TTL policy on `expiresAt`. **VERIFY** that TTL is available on Spark without billing before relying on it.

### L9 (Low, still open)
`firebase/firebase.json` CSP-Report-Only still has `https://PROJECT.firebaseapp.com` and `connect-src https://*.googleapis.com`.
**Fix:**
- Replace `PROJECT` with the real auth domain of the hosting project.
- After Report-Only discovery (14.4), list exact hosts: `firestore.googleapis.com`, `firebasevertexai.googleapis.com` or the AI Logic host actually observed, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`, `content-firebaseappcheck.googleapis.com`, `firebaseremoteconfig.googleapis.com`, `firebaseinstallations.googleapis.com`. **VERIFY each against the real requests**; do not copy this list blindly.

### N10 (Info, accept in SECURITY.md)
- Digits in `\p{No}` (superscript, circled) are not folded.
- U+2800 braille blank and U+FFFC are not stripped, so `Ma⠀ya` leaks.
- Combining marks inserted inside a name (`Ma\u0301ya`) or a number (`0\u0301300-1234567` gives `0́[PHONE_1]`) defeat matching. This is deliberate evasion by the data owner, not an accident.
- Lookalike angle brackets U+3008/3009 and U+2329/232A survive.
- 90 Nd code points from Unicode 16-17 are folded in JS but not in JDK 21.
- `maya﹫gmail.com` (U+FE6B) gives `[PERSON_2]﹫[URL_1]`. That is safe, but it does not produce an EMAIL token.

---

## 4. Secrets and forbidden-pattern scans (14.3)

```
$ node scripts/check-forbidden.mjs
check-forbidden: OK - 59 file(s) scanned, 0 hits (allow-listed: web/eslint.config.js)      exit=0

$ <local path> detect --source . --redact -v
INF 14 commits scanned.  INF scanned ~1197423 bytes (1.20 MB) in 883ms  INF no leaks found      exit=0

$ gitleaks detect --source . --log-opts="--all" --redact
INF 14 commits scanned.  INF scanned ~1197423 bytes (1.20 MB) in 901ms  INF no leaks found

$ gitleaks detect --source . --no-git --redact          (working tree incl. untracked)
INF scanned ~1120573 bytes (1.12 MB) in 638ms  INF no leaks found
```
The new `.gitleaks.toml` allow-list (2b1a314) is narrow. It needs both the path `docs/security/REVIEW-P1.md` and one exact prose line, and it applies only to the rule `carerelay-gcp-service-account-json`. Acceptable.
`web/src/firebase-config.ts` holds only the public web config. The API key in it is covered by the existing path-plus-line allow-list. No debug token appears in any committed file.
`git status` is clean after the emulator runs: `firebase/firestore-debug.log` is ignored.

## 5. Other test runs (real output)
```
shared:   Test Files 4 passed (4)   Tests 301 passed (301)
web/src/ai: Test Files 5 passed (5) Tests 420 passed (420)
firebase: npm run test:rules:emu -> Test Files 3 passed (3)  Tests 552 passed (552)
firebase: node tests/check-config.mjs -> "compared 14 Remote Config keys with shared defaults / OK"
firebase: node tests/check-headers.mjs -> "Set HOSTING_URL to the deployed site" (needs a deploy; not run against a real project)
JDK 21 port: pass=163 fail=0
```

## 6. What closes the gate
1. Fix N1 and N2, and fix M7 or accept it formally. Add vectors and tests, then bump shared to v6. Re-run JS, JDK port, and emulator.
2. Fix the Lows now, as the "no cuts" policy requires: N4, N5, N6, N7 and N8 are a few lines each; N3 is one lookbehind.
3. Then the security engineer re-tests. 14.6 also needs work from later phases:
   - `scripts/attack/*.mjs` on the emulator first, then on dev once the owner approves (ATTACK-5 at most once).
   - The 14.5 scans.
   - Checking the Redaction Shield against real outgoing requests, on both platforms.
   - The grpc-js dist re-check.
   - SECURITY.md.
