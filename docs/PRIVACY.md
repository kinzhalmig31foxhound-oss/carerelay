# Privacy

This page describes what CareRelay does with care notes, based on the code in `web/src` and the rules
in `firebase/firestore.rules`. CareRelay is a hackathon prototype, not a medical device, and it does
not give medical advice.

## Data flow

```
                        THIS DEVICE (browser)                            |  GOOGLE / FIREBASE
                                                                         |
 note typed ----> red-flag phrase check (raw text, local, no AI)         |
     |                                                                   |
     v                                                                   |
 Gemini Nano available in Chrome?                                        |
     | yes: Firebase AI Logic ONLY_ON_DEVICE, raw text,                  |
     |      model runs inside Chrome ------------------------------+     |
     | no / failed                                                 |     |
     v                                                             |     |
 Private only? -- yes --> plain note, nothing sent to AI ----------+     |
     | no (Smart)                                                  |     |
     v                                                             |     |
 Redaction Shield (local): names, numbers, IDs, private words      |     |
   -> [PERSON_1], [PHONE_1], ...   mapping kept in memory only     |     |
     | blocked (too long, nested tags, internal error):            |     |
     |    plain note, nothing sent --------------------------------+     |
     v                                                             |     |
 Consent sheet: exact redacted text                                |     |
     | "Save as plain note" / "Cancel": nothing sent --------------+     |
     v "Send with names hidden"                                    |     |
 ONLY_IN_CLOUD request with App Check token ---------------------------->| Firebase AI Logic
                                                                   |     |   -> Gemini Developer API
 placeholders restored to names on the device <-------------------------| (free tier)
 Privacy Ledger row: time, feature, counts, model (local only)     |     |
     |                                                             |     |
     v                                                             v     |
 organized entry (items, to-dos, source, model name) ------------------->| Cloud Firestore
                                                                         |   (circle members only)
```

The same flow applies to the handoff and the weekly digest, with two differences: they send short
log lines built from the circle's entries (each line includes the author's name, which the shield
replaces), and the digest asks the cloud first in Smart mode when online.

## What is stored in Firestore

Firestore holds what the circle needs to share. Every write is checked by the security rules (fixed
fields, types, lengths, server timestamps). Only members of a circle can read its data.

| Path | Fields | Who can read |
|---|---|---|
| `users/{uid}` | `displayName`, `createdAt`, optional `activeCircleId` | only that user |
| `users/{uid}/memberships/{circleId}` | `circleId`, circle `name`, `role` | only that user |
| `circles/{circleId}` | `name`, `recipientAlias` (what the family calls the person cared for), `createdBy`, `createdAt`, `demo`, `schemaVersion`, optional `invitesValidAfter`; after deletion `deleted`, `deletedAt`, with name and alias blanked | members |
| `circles/{circleId}/members/{uid}` | `role`, `displayName`, `joinedAt`, and `inviteCode` for people who joined with a code | members |
| `circles/{circleId}/entries/{entryId}` | `authorUid`, `authorName`, `createdAt`, `occurredAt`, `items` (kind, text, value), `followUps`, `redFlag`, `source`, `modelVersion`, `edited`, and `rawNote` **only** if "Keep my original note" is on | members |
| `circles/{circleId}/handoffs/{id}` | `authorUid`, `createdAt`, `fromTime`, `toTime`, `text`, `source`, `modelVersion` | members |
| `circles/{circleId}/digests/{id}` | `authorUid`, `createdAt`, `weekStart`, `summary`, `patterns`, `doctorQuestions`, `partial`, `source`, `modelVersion` | members |
| `circles/{circleId}/bans/{uid}` | `bannedBy`, `createdAt` | the circle owner |
| `invites/{code}` | `circleId`, `circleName`, `createdBy`, `createdAt`, `expiresAt` | anyone signed in who has the exact code, only while the code is valid (not expired, not revoked, circle live, not a demo circle) |

Notes on this table:

- Organized entries contain real names. Placeholders are restored on the device before saving, so
  the circle sees "Maya gave...", not "[PERSON_2] gave...".
- The raw note text is **not** saved unless you turn on "Keep my original note" in More. That setting
  is off by default. When it is on, everyone in the circle can see the original note.
- The Firestore SDK keeps an offline copy of your circle data in this browser (IndexedDB), so the
  app works without a connection and syncs later. On a shared computer, other users of the same
  browser profile could see that copy.
- The CareRelay Firebase projects store Firestore data in `eur3` (Europe multi-region).

## What stays on this device

| Item | Where | Notes |
|---|---|---|
| Raw note text on the on-device path | memory, then Chrome's built-in model | Not sent anywhere for AI |
| Placeholder map (`[PERSON_1]` -> name) | memory, one request | Used to restore names, then dropped |
| Exact text sent to the cloud | memory | Shown in "Where was this made?" until CareRelay is closed |
| AI privacy settings: mode, consent choice, private words | `localStorage` (`carerelay.privacy.v1`) | Never synced |
| "First cloud use" flag | `localStorage` (`carerelay.firstCloudUse.v1`) | Set only after you accept a consent sheet |
| Privacy Ledger, newest 200 rows | `localStorage` (`carerelay.ledger.v1`) | Time, feature, characters sent, items hidden, model. No text |
| "Keep my original note" choice | `localStorage` (`carerelay.keepOriginal.v1`) | Off by default |
| Invite codes this device created (code and expiry) | `localStorage` (`carerelay.invites.v1`) | So the owner can revoke them later |
| A note you typed but have not saved yet (one per circle) | `localStorage` (`carerelay.draft.v1.<circle id>`) | Removed when the note is saved; brings the note back after a reload |
| "This browser has signed in before" flag | `localStorage` (`carerelay.visited.v1`) | Only decides whether the first screen is the welcome site or a short loading screen |
| Active circle, unfinished deletes, demo state | `localStorage` | Housekeeping only |
| Anonymous sign-in | browser storage (Firebase Auth) | No email or password |
| reCAPTCHA (bot check for Firebase App Check) | Google, plus its `_grecaptcha` browser storage and a `_GRECAPTCHA` cookie on google.com | Google receives device and browser information to tell people from bots; the Google Privacy Policy and Terms of Service apply. CareRelay sends it no notes |

## The Redaction Shield

The shield runs on the device before any cloud call (`web/src/ai/redaction.ts`, rules in
`shared/redaction/rules.json`). It is deterministic and uses no network.

1. It cleans the text first: removes invisible characters, normalizes Unicode (NFC), folds
   full-width characters and non-Latin digits (for example Urdu and Arabic-Indic digits) to plain
   ones, and neutralizes `<` and `>` so the text cannot close the prompt's `<note>` tag.
2. It replaces:
   - the cared-for person's alias with `[PERSON_1]`
   - circle members' display names with `[PERSON_2]`, `[PERSON_3]`, ... (in the demo circle, also the
     fictional personas)
   - your private words with `[PRIVATE_1]`, ... (More > AI privacy > Private words, up to 100)
   - emails, web links, simple street addresses, dates of birth, ID numbers (for example CNIC),
     card numbers (Luhn-checked), IBANs and phone numbers with typed placeholders such as
     `[EMAIL_1]`, `[URL_1]`, `[ADDRESS_1]`, `[DOB_1]`, `[ID_1]`, `[CARD_1]`, `[IBAN_1]`, `[PHONE_1]`
3. **Fail closed.** If the input is over 20,000 characters, has deeply nested tags, or anything goes
   wrong inside the shield, it returns "blocked" and no text. A blocked note is never sent to the
   cloud; it is saved as a plain note instead.
4. After the answer comes back, placeholders are turned back into the real values on the device.

The shield is best effort. It errs towards hiding too much. Known gaps are listed in
[SECURITY.md](SECURITY.md#known-limitations), for example spelled-out numbers ("zero three zero
zero..."), names that are not in the circle or the private words list, and lowercase street
addresses. Add such words to Private words, or use Private only mode.

## Consent

- The consent sheet shows **exactly** the user text of the request, with placeholders, and how many
  items were hidden. The fixed instructions that tell the model its job (from `shared/prompts` or
  Remote Config) are also sent; they contain no user data.
- Default: **Ask every time**. You can choose **Always allow** in More > AI privacy.
- The first cloud use on each device always asks, even with Always allow.
- "Save as plain note" (for a note) or "Cancel" (for a handoff or digest) sends nothing. You still get
  a result: a plain note, or a handoff or digest made by rules and labelled "Made without AI".

## Private only mode

More > AI privacy > **Private only**. CareRelay then never calls the cloud model. If Chrome can run
Gemini Nano, notes are still organized on the device. If not, notes are saved as plain notes, and
handoffs and digests are made by rules. The setting is stored only in this browser.

A plain note keeps the whole text: it is split into items of up to 120 characters (at most 8), plus
up to 4 to-dos found by a simple rule. If a very long note does not fit in 8 items, the full text is
also saved as the original note. "Keep my original note" keeps the full text for AI-organized notes too.

## Privacy Ledger

More > **Privacy Ledger** lists every cloud request made from this browser, newest first: time,
feature (organize note, handoff, weekly digest), characters sent, items hidden, and model. It never
stores note text. It is not synced, keeps the newest 200 rows, and **Clear ledger** removes it from
this browser. Clearing it does not change anything already sent.

## Gemini free tier

Cloud requests use the free tier of the Gemini Developer API through Firebase AI Logic. On the free
tier, Google may use what is sent to improve its products, and people may review it. This is why
CareRelay hides names and numbers before sending, shows you the text first, and offers Private only
mode. Please do not type real identifying details. For Google's current terms, see the Gemini
Developer API pages on ai.google.dev.

## Demo data

The demo circle ("Demo -- Grandpa Joe (fictional)") and its people (Maya, Leo, Aunt Rosa) are
fictional. The demo circle belongs to the person who opened it, cannot invite anyone, and nobody can
join it (enforced by the rules). Its entries carry the **Demo data** chip. In the demo circle, the
fictional names are hidden by the shield like real names. Delete it from More > Circle > Delete
circle.

## Leaving and deleting

What exists in the app today:

- **Delete a note.** The author or the circle owner can delete an entry from its detail view. It is
  deleted for everyone.
- **Leave a circle (members).** More > Circle > Leave circle. Your membership is deleted. **Your
  notes stay in the circle**; other members see you as a former member. To come back you need a new
  code.
- **Remove a member (owner).** The member's access ends at once. In the same step, every older invite
  code for the circle stops working, and the removed person cannot rejoin with an old code.
- **Delete a circle (owner).** More > Circle > Delete circle, then type the circle name to confirm
  (not needed for the demo circle). CareRelay first marks the circle as deleted and blanks its name
  and alias, then deletes all entries, handoffs, digests, bans and other members, then your own
  membership. If the page closes midway, the delete resumes the next time the app starts. Other
  members see "This circle was deleted by its owner".
  What stays on the server is an empty marker document (creation time, creator id, the deleted flag,
  no names and no care data), so the circle id can never be reused. Invite codes made on another
  device may stay on the server but can no longer be read.
- **Local data.** Clear ledger, remove private words, or clear this site's data in the browser.

What does **not** exist yet: deleting your account. Account upgrade and delete (F12) were cut on
28 Nov 2026. Your anonymous profile document (`users/{uid}` with your display name) stays in
Firestore after you leave or delete circles. Because the account is anonymous and lives in this
browser, clearing this site's data signs you out and you cannot get back into your circles without
a new invite code.
