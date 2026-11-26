# Client write contract (web and Android)

This file lists every Firestore write that `firebase/firestore.rules` accepts. Web and Android must send
exactly these documents, in exactly this order. Any other field, type, or order is denied.

Sources: guide 8.2 and 8.4, the tightenings logged in DECISIONS.md, the REVIEW-P1 fixes (M7, M8, L1-L5) and
the REVIEW-P1-RETEST fixes (M7 invite revocation, N6 demo circles, N9 invite reads, L2 attribution).
Proof: `firebase/tests/rules` (matrix, edge and hardening tests, run on the emulator). The `FLOW-*` tests
replay the multi-step sequences below.

## 0. General rules

- **Server time.** `createdAt`, `joinedAt`, `deletedAt` and `invitesValidAfter` must be `serverTimestamp()` (web) or
  `FieldValue.serverTimestamp()` (Android). Rules require them to equal `request.time`. A client clock value
  is denied.
- **Timestamps.** `occurredAt`, `fromTime`, `toTime`, `weekStart` and `expiresAt` must be Firestore
  `Timestamp`s. Strings and numbers are denied.
- **No extra fields.** Every document has a fixed key set. Optional keys are listed as optional below.
- **String lengths.** Rules count characters, not UTF-8 bytes. An Urdu string of 120 characters passes
  (emulator test L1-21). If you clip with JS `.length` or Kotlin `String.length` (UTF-16 units) to the
  limit, the rules always accept the result. Never let a clip split a surrogate pair; the web `clip()`
  already handles this.
- **Write order.** Never write to a circle whose doc has `deleted: true` (section 9). Only the cleanup
  deletes in section 9 are allowed there.
- **Error = denied.** A wrong type inside a list (for example a number where an item map belongs) makes
  the rule error, and an error denies the write.

## 1. User profile `users/{uid}`

| Field | Rule |
|---|---|
| `displayName` | string, 1-40 |
| `createdAt` | serverTimestamp on create; must not change on update |
| `activeCircleId` | optional string, 0-40 |

Only the signed-in user can create, update, get or delete their own doc.

## 2. Create circle (one batch, guide 8.4)

1. `circles/{cid}`: `{ name (1-60), recipientAlias (1-30), createdBy: uid, createdAt: serverTimestamp,
   demo: bool, schemaVersion: 1 }`
2. `circles/{cid}/members/{uid}`: `{ role: 'owner', displayName (1-40), joinedAt: serverTimestamp }`
3. `users/{uid}/memberships/{cid}`: `{ circleId: cid, name: <exactly the circle name from step 1>,
   role: 'owner' }`

- `cid` is a fresh random id, for example `doc(collection(db, 'circles')).id`.
- The batch is denied if `circles/{cid}` exists, including a tombstoned circle. A circle id can never be
  re-created.
- `displayName` in the member doc is the name the user will author entries under (section 6, L2).

## 3. Invite (owner only)

`invites/{code}`: `{ circleId, circleName, createdBy: uid, createdAt: serverTimestamp, expiresAt }`

- **circleName.** Must equal the circle's current `name` exactly. Read it from `circles/{cid}`, which the
  owner can read. The joiner reads it from the invite to write the mirror in the same batch (section 4).
  Anyone who holds the code can see the circle name. That is accepted: they were invited.

- **Code.** 10 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (31 symbols: no I, L, O, 0, 1).
  Rules check `^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$`. Generate it with a CSPRNG: `crypto.getRandomValues`
  on web, `java.security.SecureRandom` on Android. Use rejection sampling, which means discarding any byte
  `>= 248` (8 × 31) before taking `% 31`, so there is no modulo bias. About 49.5 bits of entropy.
- **Expiry.** `expiresAt` is a `Timestamp` with `now < expiresAt <= now + 7 days`. Use `now + 7 days -
  1 minute` to leave room for clock skew.
- **Circle.** The circle must be live (not tombstoned) and **not a demo circle** (`demo: false`). Demo
  circles are single-user (guide 5.2 F5): hide "Invite" in the demo circle (N6).
- **Validity.** A code only works while it is unexpired, its circle is live and not demo, and its
  `createdAt` is strictly later than the circle's `invitesValidAfter` (section 5). An invite written in the
  same batch as a stamp is already revoked; create new codes in a later request.
- **Remember the code.** Invites cannot be listed (`list: false`). Keep the codes this device created in
  local storage (code and expiry only) so that section 5 and section 9 can delete them. Revoke = delete
  `invites/{code}`. Only the creator can delete it.

## 4. Join with a code (one batch, guide 8.4)

1. `get invites/{code}`. Any signed-in user may get a **valid** invite by its exact code (N9). Read
   `circleId` and `circleName`. The get is **denied** (permission-denied, not "missing") when the code is
   expired, revoked (created before the circle's `invitesValidAfter`), for a deleted circle or for a demo
   circle. Treat permission-denied and "doc missing" the same: show "Code not valid". Never show a
   different message for the two, and never retry. The UI may show "Join <circleName>?" before writing.
2. One batch (test FLOW-07):
   - `circles/{circleId}/members/{uid}`: `{ role: 'member', displayName (1-40), joinedAt: serverTimestamp,
     inviteCode: code }`
   - `users/{uid}/memberships/{circleId}`: `{ circleId, name: circleName (from step 1), role: 'member' }`

The batch is denied in these cases:
- The invite expired or is for another circle.
- The invite was revoked: its `createdAt` is not later than `circles/{circleId}.invitesValidAfter`.
- The circle is tombstoned, or is a demo circle.
- `circles/{circleId}/bans/{uid}` exists. Show "You can't rejoin this circle. Ask the owner."
- The mirror `name` is neither the circle's current name nor the `circleName` of the invite in
  `inviteCode`.

- **Rename after the invite was made.** If the owner renamed the circle after creating the invite, the
  invite's `circleName` is the old name. Invites cannot be updated, so the join still uses it, and the
  rules accept it (L4-11). Owners who want new joiners to see the new name can revoke the old code and
  create a new one.
- **Re-creating a lost mirror later** (the member doc still exists): read `circles/{cid}`, which is now
  allowed, and use its current `name` (L4-14). An owner mirror must always use the current circle name.
- **Stale mirror name.** The mirror `name` is a snapshot. After loading a circle, always show
  `circles/{cid}.name`, not the mirror name.

## 5. Remove a member (owner) and un-ban (M7)

**Remove = one batch of exactly 3 writes:**
1. delete `circles/{cid}/members/{m}`
2. set `circles/{cid}/bans/{m}`: `{ bannedBy: ownerUid, createdAt: serverTimestamp }`
3. update `circles/{cid}`: `{ invitesValidAfter: serverTimestamp }` (change no other field)

Why step 3: a ban is keyed by uid. With anonymous auth, a removed person can get a new uid in one tap and
re-use a code they still hold (review RP-1b). The stamp revokes **every** code of the circle created at or
before this moment, on every device, server-side.

What the rules enforce:
- The owner cannot delete another member's doc in a live circle unless the same batch creates the ban
  **and** sets `invitesValidAfter` to the request time. Missing either one denies the whole batch.
- `invitesValidAfter` only accepts server time (`== request.time`). It can be moved forward, never back,
  never deleted, never set together with other circle fields, and not on a tombstoned circle.
- A ban is denied while `members/{m}` still exists after the batch. A ban for a uid that is not a member
  (pre-emptive) is allowed.
- An owner cannot ban themselves.
- Only the owner can read, list or delete bans. Nobody can update one.

**After the batch:**
- Tell the owner: "Old codes were cancelled. Share a new code with the people you still want to invite."
  This is now literally true: the stamp from step 3 makes every older code unusable and unreadable,
  including codes made on the owner's other devices. The ban additionally blocks the removed uid from
  joining even with a **new** code. A removed person who signs in again under a new uid can only come back
  if someone gives them a code created after the removal.
- Also delete the invite docs this device holds for the circle (section 3). That is data minimisation
  only: revoked invites are already unreadable, but deleting them removes `circleName` from the server.
- The removed user's own `users/{m}/memberships/{cid}` mirror cannot be deleted by the owner. The removed
  user's client must ignore any mirror whose `members/{uid}` doc is gone (the get is denied or missing),
  and delete that mirror itself.

**Un-ban:** the owner deletes `circles/{cid}/bans/{m}`. The user can then join again with a code created
**after** the removal (old codes stay revoked). The UI should list bans (owner only) with an "Allow to
rejoin" action that offers to create a new code.

**Revoke all codes (any time):** the owner may send step 3 alone (`update circles/{cid}:
{ invitesValidAfter: serverTimestamp }`), for example from a "Cancel all invite codes" button. Existing
members are not affected; only joins with older codes stop working.

## 6. Leave (self)

1. delete `circles/{cid}/members/{uid}`. No ban is involved.
2. delete `users/{uid}/memberships/{cid}`.

The client blocks the last owner from leaving a circle that still has other members (client-side check,
DECISIONS.md). The owner deletes the circle instead (section 9).

## 7. Care entry `circles/{cid}/entries/{eid}`

**Create** (author = signed-in user, circle live):

| Field | Rule |
|---|---|
| `authorUid` | own uid |
| `authorName` | **exactly** own `circles/{cid}/members/{uid}.displayName` (L2; read your member doc once per circle and cache it). Exception: `source: 'seed'` |
| `createdAt` | serverTimestamp |
| `occurredAt` | Timestamp, `now - 8 days <= occurredAt <= now + 5 min` |
| `items` | list of 0-8 maps; each map has **exactly** `kind`, `text`, `value` |
| `items[i].kind` | one of `med`, `symptom`, `meal`, `mood`, `vitals`, `activity`, `note` |
| `items[i].text` | string, 1-120 chars |
| `items[i].value` | string, 0-120 chars (`""` if none) |
| `followUps` | list of 0-4 strings, each 1-120 chars |
| `redFlag` | bool |
| `source` | `on_device` \| `cloud` \| `none` \| `seed` |
| `modelVersion` | string, 0-80 |
| `edited` | bool |
| `rawNote` | optional string, 0-1200. Only when "Keep my original note" is on |

- **Seed source.** `source: 'seed'` is accepted only when `circles/{cid}.demo == true` **and** the writer
  is the circle's creator (`createdBy == uid`) **and** still has `role: 'owner'` (N6). Only then may
  `authorName` be a fictional persona (demo seed: "Maya", "Leo", "Aunt Rosa"). Seed right after the
  create-circle batch (section 2). Never use `seed` in a real circle. Any other member (there should be
  none: demo circles accept no invites or joins) must use their own displayName.
- **Validator output.** The shared validator (`web/src/ai/validate.ts`) already yields at least 1 item,
  text 1-120, value ≤ 120 and follow-ups 1-120. The manual composer must apply the same limits.
- **Update** (author only, circle live): change only `items`, `followUps`, `redFlag` and `edited`.
  Send the full new lists. They are re-validated with the same rules.
- **Delete:** the author or the owner.
- **Demo seed batches: at most 6 entries per batch** (18 seed entries = 3 batches). Section 11 explains
  why.
- **Expression limit.** Rules may evaluate at most 1,000 expressions per write. A worst-case entry fits:
  8 items × 120 chars + 4 follow-ups + rawNote 1200 (L1-43, L1-44). The headroom is smaller than one more
  copy of the whole check. Do not raise the list limits without re-running the tests.

## 7a. Author attribution in the UI (L2 decision)

Rules bind `authorName` to the author's own member `displayName` and `authorUid` to the writer's uid, but
`displayName` is chosen freely at join time. A joiner can therefore pick the same name as another member
(for example the owner's), and rules **accept** that (tests L2-10, L2-11).

**Why not a rules check.** The obvious rule ("joiner's displayName must not equal the owner's", one extra
`get()` of the creator's member doc) only blocks an exact copy. `"Alice "`, `"ALICE"`, "Alic" followed by U+0435
(Cyrillic small e) or an inserted zero-width space all pass it, and it does nothing for other members'
names. True uniqueness would need a name-index collection kept in sync on join, leave, removal and delete,
and it would still fail against look-alike letters. A check that is this easy to bypass gives false
confidence, so it is not added.

**What is enforced instead, and what the UI must do.** These facts cannot be spoofed (rules + tests):
`authorUid == writer` (L2-12), `role: 'owner'` cannot be obtained by joining (L2-13, JOIN-08), and a member's
`displayName` cannot be changed after joining (L2-14). Both clients must therefore:
1. Look up the author by `authorUid` in `circles/{cid}/members` (already loaded for the member list). Show
   the name from that member doc; never rely on the name alone.
2. Show an **"Owner" badge** next to any author whose member doc has `role: 'owner'`. Never derive it from
   the name.
3. Give each member a stable avatar colour and initial derived from the **uid** (for example a hash of the
   uid mod the palette size), so two "Alice"s look different.
4. When two members' names collide after normalising (NFKC, case-fold, whitespace and invisible characters
   removed), add the join date to both: "Alice (joined 26 Nov)".
5. On the owner's device, flag a new member whose normalised name equals an existing member's: "A new
   member uses the same name as Alice. Remove them if you don't know who this is." (Remove = section 5.)

This list goes into SECURITY.md as the L2 residual (accepted at the rules layer, mitigated in the UI).

## 8. Handoff and digest

**Handoff** `circles/{cid}/handoffs/{hid}` (create only, circle live):
`{ authorUid: uid, createdAt: serverTimestamp, fromTime, toTime, text (1-1500), source, modelVersion (0-80) }`
- `fromTime <= toTime <= now + 5 min` (L5). Use `toTime = Timestamp.now()` and
  `fromTime = the start of the window`. Both are Timestamps.

**Digest** `circles/{cid}/digests/{did}` (create only, circle live):
`{ authorUid: uid, createdAt: serverTimestamp, weekStart (Timestamp), summary (1-600), patterns,
doctorQuestions, partial (bool), source, modelVersion (0-80) }`
- `patterns`: 0-5 strings, each 1-300 chars.
- `doctorQuestions`: 0-8 strings, each 1-300 chars.
- **Open item for the shared validator:** `validateDigest` currently trims these strings but does not clip
  them. Clip each to 300 before writing, or the write is denied.

Delete (both): the author or the owner. Neither can be updated.

## 9. Delete a circle (owner) (M8)

A circle doc is **never** hard-deleted. Rules deny `delete` on `circles/{cid}` for everyone. "Delete
circle" means a one-way tombstone, then cleanup. Follow this exact order:

1. **Tombstone.** `update circles/{cid}`: `{ deleted: true, deletedAt: serverTimestamp, name: '',
   recipientAlias: '' }`. Change no other field. This cannot be undone or repeated.
   From this moment:
   - Only the owner can read the circle's entries, handoffs, digests or members, and only to list them
     for cleanup. No other member can read them.
   - Nobody can create or update anything in the circle: no entries, handoffs, digests, invites or bans,
     and no join.
   - The id can never be re-created, because the circle doc still exists.
2. **Invites.** Delete every invite code this device holds for the circle (section 3). Invites that stay
   behind are harmless, because joining a tombstoned circle is denied.
3. **Children.** For each of `entries`, `handoffs`, `digests`, `bans`: list them (the owner may still
   list), delete them in batches of at most 6 docs (section 11), and repeat until a list returns 0 docs.
4. **Other members.** List `members`. Delete every doc except your own. No ban is needed once the circle is
   tombstoned. Removed members' clients see `deleted: true` on their next `get circles/{cid}` and remove
   their own mirror.
5. **Own mirror.** Delete `users/{uid}/memberships/{cid}`.
6. **Own member doc, last.** Delete `circles/{cid}/members/{uid}`. After this the owner can no longer list
   the children, so this step must come after step 3 has confirmed 0 docs.

**Resume after interruption.** Steps 2-6 are idempotent. If the app stops anywhere after step 1, store
`pendingDelete = cid` locally before step 1. On the next start, while `pendingDelete` is set, go straight
to step 2. Rules never block the resume, and no other user can use the half-deleted circle meanwhile
(tests DEL-41..43, FLOW-03).

**Other members' clients.** If `get circles/{cid}` returns `deleted: true`, show "This circle was deleted
by its owner". Then delete your own member doc (allowed) and your mirror.

What stays on the server is the tombstone doc `{ createdBy, createdAt, demo, schemaVersion, deleted,
deletedAt, name: '', recipientAlias: '' }` (plus `invitesValidAfter` if it was ever set). It holds no care
data and no names. Invites that were not deleted in step 2 stay on the server, but nobody can read them
any more (N9), because their circle is not live.

## 10. Reads clients rely on

- `get circles/{cid}`: any member, also when tombstoned.
- Entries, handoffs, digests and members: members of a live circle. The owner of a tombstoned circle may
  also list them, for cleanup.
- `bans`: owner only.
- `users/{uid}/memberships`: the user only. This is how the circle switcher lists circles. Collection-group
  queries are denied.

## 11. Batch sizes and the rules access-call limit

Rules allow at most 10 `get()`/`exists()`/`getAfter()` calls per operation and 20 per batch or
transaction. Above that, the write is denied. The docs say that "some document access calls may be
cached, and cached calls do not count", but they do not say which ones.

What the emulator showed:
- It accepted a batch of 20 worst-case entries (FLOW-04, FLOW-05).
- It accepted a cleanup batch of 100 entry deletes plus a batch of 25 member deletes (FLOW-09).
- So repeated reads of the same doc were cached within a batch.

Production caching is not documented, so clients must stay inside the limit even with **no** caching.
Each entry, handoff or digest write uses at most 3 access calls (member doc, circle doc, member doc
again), so 6 writes use at most 18 of 20. A seed entry reads the same 3 docs (the seed branch re-reads the
circle and member docs). Counted with **no** caching, per batch:
- Join (section 4): member create = invite + circle + ban (3); mirror create = circle-after + member-after
  + invite (up to 4). At most 7 of 20.
- Remove (section 5, one member): member delete = own member doc x2 + circle + ban-after + circle-after (5);
  ban create = own member doc x2 + circle + member-after (4); circle update = own member doc x2 (2).
  11 of 20. Two members in one batch would be 20 of 20 with no margin, so remove **one member per batch**.


| Batch | Max docs per batch |
|---|---|
| Demo seed entries | 6 |
| Cleanup deletes (section 9 step 3/4) | 6 |
| Create circle (section 2) | exactly 3 (fixed) |
| Remove + ban + stamp (section 5) | one member per batch (exactly 3 writes) |
| Revoke all codes (section 5) | exactly 1 (the circle update) |
| Join (section 4) | exactly 2 (fixed) |

`Promise.all` over several small batches is fine. Each batch is its own request.
