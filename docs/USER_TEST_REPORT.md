# CareRelay — real-user test of the live site

Tested on 29 Nov 2026, 22:20–23:00 PKT, at https://carerelay-hybrid-38729.web.app (live, production).
No code, config, Firebase, Google or GitHub settings were changed. Only fictional data was typed.

> **Update 30 Nov 2026:** M2, M3, M4, M5, M6, M7 and m1 were fixed, each with a test (see `docs/DECISIONS.md`, 30 Nov). The rest is listed under "After the hackathon" below. This report describes the site as it was on 29 Nov.

## Owner ke liye mukhtasar (Roman Urdu)

- **Faisla:** App poori chal rahi hai, design bohat khoobsurat hai, koi blocker nahi mila. Lekin 8–10 "major" masle hain jo judges pakar sakte hain.
- **Sab se acha 1:** Consent sheet aur "Where was this made?" bilkul saaf dikhate hain ke cloud ko kya gaya (placeholders, ginti, model ka naam). Privacy Ledger bhi har request likhta hai.
- **Sab se acha 2:** Gemini Nano asal mein Chrome par chala ("On this device", model gemini-nano), aur Chrome ka ledger poori testing mein khaali raha.
- **Sab se acha 3:** Family circle, invite code, join aur sync foran kaam karte hain (1–2 second). Cloud wala note/handoff/digest 2–5 second mein aata hai.
- **Sab se bura 1:** Device wala AI har note par 45–90 second leta hai (sirf pehla nahi), aur "Possible emergency" banner bhi AI khatam hone tak nahi aata.
- **Sab se bura 2:** Naam poore nahi chhupte: "Joe", "Theo", "Dr Ruiz", "Nurse Priya" cloud ko seedhe ja sakte hain. Cloud AI ne "agar chakkar aaye to clinic call karo" ko "Symptom: Dizzy feeling" bana diya.
- **Sab se bura 3:** Kuch copy sach nahi: "note device se bahar nahi jata" (note to Firestore par jata hai), aur Nano wale Chrome par digest ke waqt "Private AI is not available here" likha aata hai. AI chalte waqt page refresh karo to note gum ho jata hai.
- **Deadline se pehle:** copy theek karein, banner foran dikhayein, "Joe/Theo" jaise chhote naam bhi chhupayein, demo notes ke time theek karein (neeche list hai).

---

## How I tested

| | Desktop user | Second user |
|---|---|---|
| Browser | Owner's Chrome 158 (Windows laptop) via Claude in Chrome | Built-in browser pane (Chromium 156) |
| Gemini Nano | `LanguageModel.availability()` = `available` | `unavailable` |
| Screen | 1536×695 (later 1536×639) | Desktop, mobile viewport 375×812, and 640×400 (= 200% zoom) |
| Starting state | Already had a demo circle from the owner's earlier test | Already had a demo circle and 2 ledger rows from an earlier session |

Because both browsers already had demo data, I could not see a truly fresh first visit (the "Try the demo circle" first-run). I saw the return-visit version ("Continue the demo").

**AI requests used: 12 of the 20 allowed.** Cloud: 5 (all from the pane: BP note, vague note, handoff, digest, refresh test). On-device (Gemini Nano, no cloud quota): 7 (all from Chrome). Chrome's Privacy Ledger still said "No cloud requests yet" at the end.

Timing method: `performance.now()` or `Date.now()` in the page around clicks. Where a poll was interrupted, I give a range.

---

## 1. Flows tried

| # | Flow | Steps | Result | Time | Browser |
|---|---|---|---|---|---|
| 1 | Welcome site, desktop | Read all sections; nav links How it works / Privacy / Questions; FAQ (5 items); "Get started"; footer | All links work, FAQ opens and closes, motion is smooth and respects reduced motion. The top bar is part of the hero and scrolls away. "Get started" only scrolls back up to the buttons. | DOMContentLoaded 1.8 s, first paint 3.8 s (this Chrome has extensions that inject scripts) | Chrome |
| 2 | Welcome site, mobile | Scrolled the whole page at 375 px | Clean, no sideways scroll. Top nav links are hidden on mobile (no menu). | DOMContentLoaded 1.1 s | Pane |
| 3 | Return visit | New tab → link → "Continue the demo" → browser Back | Welcome site with "Continue the demo"; Back returns to it. **Pass.** | Log in 0.33 s | Chrome |
| 4 | Log, "Caring for" card, chip | Looked and clicked | Card and chip are display-only (no action). Chip correctly said "Private AI on this device" (Chrome) and "Cloud, names hidden" (pane). | – | Both |
| 5 | Filters | Meds, Follow-ups, All | Correct notes and day counts. | instant | Chrome |
| 6 | Timeline: open, edit, delete | Opened my note, changed Note → Meal "Ate a bit of lunch / a few bites", saved; then Delete → inline confirm → Delete | "Changes saved.", "Edited" label; "Note deleted." **Pass.** | ~1 s each | Chrome |
| 7 | On-device note (BP note) | Typed the BP/clinic note, Save | Chip "On this device". Items: Medicine "Maya gave Grandpa Joe 2 BP tablets / 2", Note "Call the clinic (555) 010-4477 if he feels dizzy." No to-do, "at 9" dropped. | **70.7 s** | Chrome |
| 8 | On-device vague note | `ok day, ate a bit` | Kept as one Note "ok day, ate a bit" (not split into meal/mood). | **45–62 s** | Chrome |
| 9 | "Where was this made?" (device) | Tapped chip | "Organized by the private AI on this device. Your note did not leave it." Model gemini-nano. Focus trap, Escape and focus return all work. | – | Chrome |
| 10 | Cloud note (BP note) | Save → consent sheet → Send | Sheet showed `[PERSON_3] gave [PERSON_1] 2 BP tablets at 9. Call the clinic [PHONE_1]…`, "3 names or numbers are hidden". Result: Medicine "Given BP tablets / 2 tablets", **Symptom "Dizzy feeling"**, To do "Call the clinic (555) 010-4477 if he feels dizzy". Names restored. | sheet 0.13 s; result 4.4 s | Pane |
| 11 | Cloud vague note | `ok day, ate a bit` → Send | Mood "Ok day", Meal "Ate a bit". Good split. | 2–7 s | Pane |
| 12 | "Where was this made?" (cloud) | Tapped chip | Model gemini-3.5-flash-lite and "Exactly what was sent" with placeholders. Very clear. | – | Pane |
| 13 | Redaction check (no send) | `Dr Ruiz visited, said Joe should rest. Nurse Priya comes Tuesday to 14 Elm Street, email priya@example.com` → read preview → Save as plain note | Address and email hidden. **"Dr Ruiz", "Joe", "Nurse Priya" not hidden.** Saved as "No AI". | – | Pane |
| 14 | Handoff, on-device | Handoff → Make handoff | Since last shift / Watch for / To do, 3 sensible to-dos incl. the clinic call. Copy → "Copied". | **~82 s** | Chrome |
| 15 | Handoff, consent Cancel | Make handoff → Cancel | "Made without AI" handoff, looks like a raw log. | ~1.5 s | Pane |
| 16 | Handoff, cloud | Regenerate → Send | Short handoff covering only the last 4 notes; dropped 2 open to-dos. | sheet 0.34 s; result ~1.8 s | Pane |
| 17 | Weekly digest, Smart, Nano device | Make digest | Cloud consent sheet "Private AI is not available here…" (digest is cloud-first by design). I pressed Cancel → partial digest written on device, labelled "Partial (offline) — Made offline from the last 48 hours". | partial digest 46–89 s after Cancel | Chrome |
| 18 | Weekly digest, cloud | Make digest → Send | Good summary, patterns, 6 neutral doctor questions. "48 names or numbers are hidden". | sheet 0.35 s; result ~2.0 s | Pane |
| 19 | AI privacy: Private only + chest pain | More → Private only → Log → `Grandpa Joe had chest pain after lunch` | **Chrome (Nano):** organized on device, chip "On this device", banner appeared only when the AI finished (not there at 5 s, there at 59 s). **Pane (no Nano):** "No AI" note, banner within ~1 s, "I understand (5…)" countdown works, `role="alert"`. No ledger rows added in either. | see left | Both |
| 20 | Privacy Ledger | More → Privacy Ledger | One row per cloud call: time, feature, characters, items hidden, model. Totals line. No note text. | – | Both |
| 21 | On-device AI card | More | Chrome: "Ready". Pane: "Not supported" + reason. | – | Both |
| 22 | About | More → About | Version 1.0.0, Apache-2.0, credits, "Source code on GitHub" link to the public repo. | – | Chrome |
| 23 | Circle switcher / Add a circle | Header button → "Create or join a circle" | Opens the welcome site with Back. Back went to Log (not More). | – | Chrome |
| 24 | Create a real circle | Switcher → Create my circle → privacy step → names "Sam" / "Uncle Theo" | Circle name suggested automatically ("Uncle Theo's care"). Empty state with 3 example notes. | ~1 s | Pane (mobile) |
| 25 | Invite code | More → Create invite code | 10-character code, "Works until Sun 6 Dec", Copy / Share link / Revoke, listed under "Active codes from this device". | 0.6 s | Pane |
| 26 | Join | /join → wrong code → real code typed lowercase with a dash → name "Nadia" → Join | Wrong code: "Code not valid. Check it, or ask for a new code." Real code accepted. Joined the circle's Log. | Find ~2 s, Join ~2.6 s | Chrome |
| 27 | Sync | Pane note (plain) → Chrome; Chrome note (on-device) → pane | Both directions work. Nothing was uploaded while the consent sheet was still open (checked). | pane→Chrome ≈1–2 s | Both |
| 28 | Remove member | Owner → Remove Nadia → confirm | "Member removed. Old codes were cancelled." Chrome showed "You're not in this circle any more" but kept showing the notes, even after reload. | instant | Both |
| 29 | Delete circle | Delete circle → type circle name → Delete for everyone | Deleted; returned to the demo circle. | 0.43 s | Pane |
| 30 | Keyboard | Tab from top of Log; sheets; Escape | Skip link first, focus ring visible everywhere, sheets trap focus, Escape closes. **Note box is the 84th Tab stop on desktop.** | – | Chrome, Pane |
| 31 | Zoom 200% | Viewport 640×400 | No sideways scroll; note box starts below the first screen. | – | Pane |
| 32 | Contrast | Measured key text | All measured ≥ 5.0:1 (chip 5.0, muted text 6.6, placeholder 7.2). | – | Pane |
| 33 | Offline (simulated) | Faked the browser's offline signal (the pane has no real network switch) → wrote a note | Header "Offline — changes will sync". But the AI chip still said "Cloud, names hidden" and the **cloud consent sheet still opened**. Saved as plain note. | – | Pane |
| 34 | Refresh during AI call | Save → Send → reload 0.4 s later | **Note lost**: not in the list, text box empty, no message. The cloud request still went out (new ledger row, 137 characters). | – | Pane |
| 35 | Leave Log during on-device AI | Save → click Timeline at once | Note finished in the background and appeared (≤ 47 s). **Pass.** | – | Chrome |

---

## 2. What a judge will like (with evidence)

1. **You can see exactly what goes to the cloud.** The consent sheet opens in 0.13 s, shows the real text with `[PERSON_n]` / `[PHONE_1]` / `[ADDRESS_1]` / `[EMAIL_1]` placeholders, and counts hidden items. Escape or "Save as plain note" sends nothing.
2. **Every result says where it was made.** The chip opens "Where was this made?" with the model name (`gemini-nano` or `gemini-3.5-flash-lite`) and, for cloud, the exact redacted text that was sent.
3. **Privacy Ledger.** One row per cloud request (time, feature, characters sent, items hidden, model) with a totals line and no note text. It matched my 5 cloud calls exactly, and stayed empty in Chrome.
4. **Real hybrid AI.** Gemini Nano really ran in Chrome 158 for notes, a handoff and a partial digest (chip "On this device", nothing in the ledger). Without Nano, the cloud path is fast: note 2–5 s, handoff ~2 s, digest ~2 s.
5. **Good cloud digest.** Example: "Could the dizziness and brief fainting episode on Saturday be related to the blood-pressure tablets or standing up?" Neutral, specific, useful for a doctor visit. "Copy questions" is there.
6. **Safety banner.** Fixed-phrase check, local numbers first ("Pakistan 1122 / 115, US 911, UK 999"), "Words noticed: chest pain", 5-second countdown, `role="alert"`, and "Possible emergency noted" stays on the note.
7. **Nothing is ever lost because AI failed.** Private only, consent Cancel and no-Nano all still save the note ("No AI") or build a "Made without AI" handoff.
8. **Family features are solid.** Create circle ~1 s, invite code 0.6 s, the code accepts lowercase and dashes, clear wrong-code message, sync in about 1–2 s, removing a member cancels old codes, and delete needs the circle name typed.
9. **Polished, calm design.** Strong typography and photos, bottom tab bar on mobile, bottom sheets on mobile, no sideways scroll at 375 px or 200% zoom, reduced motion respected, contrast ≥ 5:1, visible focus rings, skip link.
10. **Zero friction.** No sign-up, demo opens in 0.3 s, every demo note says "Demo data", the welcome site comes back with "Continue the demo", and the privacy notes sheet honestly says notes are saved through Firebase.
11. **Open source and credits** in About, with a working GitHub link.

---

## 3. Problems

Severity: **blocker** (stops the demo), **major** (a judge can notice it, or it hurts trust, safety or data), **minor**, **polish**. No blockers were found.

### Major

**M1. On-device AI takes 45–90 s for every note, not only the first.**
- Steps: Chrome with Nano "Ready", Smart mode, save notes one after another.
- Expected: first note ~1 min, later notes ~15 s (as noted in JUDGES.md / STATUS.md).
- Seen: 70.7 s, then 45–62 s (a 17-character note), up to 59 s (chest pain; still working at ~5 s), 50–146 s (Theo note), about 47 s (cricket note). Handoff ~82 s. Partial digest 46–89 s.
- Screenshot: composer with a spinner on Save and "Organizing on this device…", a grey placeholder card "Organizing note…" for about a minute. The page stays usable (scrolling and other tabs work).
- Idea (not verified): each call may build a new Nano session with the system prompt. Reusing one session could help. At minimum, say "This can take up to a minute" next to the spinner.

**M2. The emergency banner waits for the AI.**
- Steps: Chrome (Nano), Private only or Smart, save `Grandpa Joe had chest pain after lunch`.
- Expected: the banner appears at once (the check is a fixed phrase list on the raw text).
- Seen: no banner at ~5 s; it appeared together with the finished note (visible at 59 s). In the pane (no AI) it appeared within ~1 s. In the cloud path it would wait for the consent answer and the cloud reply.
- Code: in `web/src/ui/screens/Log.tsx` the banner is set only after `saveNote()` finishes, and not at all if the user has left the Log screen (`if (!alive.current) return;`). So a user who moves to another tab while Nano works never sees the banner (found in code, not tested).
- Screenshot: Log composer with the chest-pain text and "Organizing on this device…", no red banner.

**M3. Cloud AI writes a symptom that did not happen.**
- Steps: pane (cloud), save `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels dizzy.` and Send.
- Expected: medicine item and a to-do or "watch for", no symptom.
- Seen: `Symptom: Dizzy feeling`. It then fed the handoff ("Given BP tablets (2 tablets) with dizzy feeling", "Watch for: Dizzy feeling") and the digest ("Dizziness noted on 3 days").
- Also lost: who gave the tablets (Maya) and the time (9).
- Fix idea: prompt rule "if…/in case… sentences are follow-ups or watch-for, never symptoms" plus a test vector.

**M4. Names are not fully hidden before the cloud.**
- Steps: pane, Smart, type `Dr Ruiz visited, said Joe should rest. Nurse Priya comes Tuesday to 14 Elm Street, email priya@example.com`, Save, read the preview.
- Expected (from "Names hidden before the cloud"): all names hidden.
- Seen: `Dr Ruiz`, `Joe` and `Nurse Priya` in clear; only address and email hidden. In the new circle "Uncle Theo", the note `Theo walked to the shop…` also showed `Theo` in clear. The short form of the person cared for leaks every time.
- Also: a note I saved as plain (declining the cloud) was included in full in the next handoff request ("Dr Ruiz visited, said Joe should rest…"). It is visible in the preview, but easy to miss in a 25-line log.
- Fix idea (small): also hide each word of the "caring for" name except words like Grandpa/Uncle/Nani/Dad, and "Dr/Nurse + capitalised word".

**M5. Refresh during an AI call loses the note.**
- Steps: pane, type a note, Save → Send, reload within half a second.
- Expected: the note is kept (draft, plain note, or a "not saved" message).
- Seen: nothing in the list, text box empty, no message. The ledger still shows a new "Organize note" row (137 characters), so a free-tier request was used. On phones, switching apps can reload the tab, so this can happen to real users.
- Fix idea: keep the draft in localStorage until the save finishes.

**M6. Some privacy copy overclaims.**
- Seen: hero card "AI on your phone — When Chrome can run it, your note never leaves the device"; "On your device first — … organized on your phone or laptop"; device sheet "Your note did not leave it"; On-device card "never leave it"; About "your note never leaves the device".
- Problem: the note always goes to Firestore (Google Cloud) to sync with the family, and the app's own JUDGES.md says Chrome on phones has no Prompt API. A judge who knows this may see it as untrue.
- Fix: "the AI runs on your device — no cloud AI call", and "AI on your laptop" (or "on your device").

**M7. The hybrid story contradicts itself on a Nano laptop.**
- Steps: Chrome (Nano "Ready"), Smart, Weekly digest → Make digest.
- Seen: consent sheet "Private AI is not available here. CareRelay can ask Google Cloud to organize this instead." (It is available; the digest is cloud-first by design, and the sheet says "organize" for a digest.) After Cancel, the result is labelled "Partial (offline)" and "Made offline from the last 48 hours only. Make it again online…", although the browser was online. More → AI privacy also says Smart "Uses private AI on this device first", which is not true for the digest.
- Fix: feature-specific consent text ("The weekly digest uses Google Cloud for the full week…") and a "Partial (on device)" label when the user declined the cloud.

**M8. On-device AI can drop part of a note, and the original is not kept.**
- Steps: Chrome (Nano), real circle, save `Gave Theo his evening tablets at 8, he slept early`.
- Seen: only `Medicine: Gave Theo his evening tablets at 8`. "he slept early" is gone, and "Keep my original note" is off by default, so the text is lost for the family. The first BP note also lost "at 9".
- Fix idea: if the items do not cover the input, add the missing text as a Note item, or keep the original by default.

**M9. A removed member still sees the circle's notes.**
- Steps: owner removes a member; on the member's side, reload.
- Seen: red line "You're not in this circle any more." but the old notes (from the browser cache) and the note box stay on screen, also after reload. The switcher correctly drops the circle.
- Expected: the member is moved out (to another circle or the welcome site) and the cached notes are cleared.

**M10. Cloud handoff missed open to-dos (one run).**
- Steps: pane, Handoff → Regenerate → Send (24-hour window, 25 log lines).
- Seen: "Since last shift" listed only the last 4 notes; To do had only "Call the clinic…". "Collect metformin from pharmacy" and "Ask the pharmacist about timing of the tablets" were missing. The on-device handoff in Chrome did include them.
- Fix idea: always append open follow-ups from the window to "To do" in code, not only by the model.

### Minor

- **m1. Demo note times don't match their text.** Seed times are "minutes ago", so meals land at odd hours: "Lunch: chicken curry" at 20:54, "Eggs and toast" at 02:39, "Blood sugar after dinner" at 11:39, "Pharmacy says refill ready" at 05:39. The AI then repeats it ("Blood sugar was 8.1 mmol/L after dinner at 11:39 AM"). Every judge sees this. Fix: seed fixed clock times per day.
- **m2. Keyboard: the note box is Tab stop 84 on desktop Log** (filters and every timeline note come first; the skip link lands on the list). Mobile is fine. Fix: put the composer first on the Log route, or add "Skip to new note".
- **m3. Offline: notes and handoffs still offer the cloud.** With the browser offline, the chip still said "Cloud, names hidden" and the consent sheet opened. In the code only the digest checks `offline`. Accepting would wait for the 30 s cloud timeout. (Tested by faking the offline signal; the network itself stayed on.)
- **m4. The "Made without AI" handoff reads like a raw log:** `Sun 22:46 SYMPTOM: Dizzy feeling [by Guest]`, with duplicate to-dos. Plain wording would help.
- **m5. Weekly digest is hard to find on desktop.** There is no nav item; the button sits about 2.5 screens down, under the Today list.
- **m6. Desktop Log shows the notes twice** (left list pane and right "Today" list).
- **m7. On-device digest quality:** said "A refill of Metformin was collected" (the notes only say "ready tomorrow" / "Collect metformin"), and said low mood on "Sunday morning" in the summary but "Saturday morning" in the questions.
- **m8. Focus drops to the page body** after Delete note, after "I understand", and after Escape on the consent sheet (it should return to the note box or button).
- **m9. Wrong invite code:** the error is shown at the top, and the field is not marked `aria-invalid`.

### Polish

- **p1.** A dark box outlines the big headline on first load of the welcome site, and page headings after navigation (programmatic focus shows the focus ring).
- **p2.** After going to the Log or Back to the welcome site, the page is sometimes scrolled ~40–115 px, so the title sits under the top bar.
- **p3.** "Demo -- Grandpa Joe (fictional)" uses a double hyphen; an en dash would look finished.
- **p4.** Placeholder numbering starts at `[PERSON_3]` with no `[PERSON_2]` in the note preview. For `ok day, ate a bit` the sheet says "No names or numbers were found to hide" while `[PERSON_1]` is in the sent text.
- **p5.** "Get started" at the bottom only scrolls up to the hero buttons; it could start the demo.
- **p6.** On mobile the How it works / Privacy / Questions links are hidden with no menu.
- **p7.** On-device handoff time format: "00:39 AM", "17:39 PM".
- **p8.** On-device AI card repeats itself ("This device can't run private AI…" then "Reason: This device can't run private AI.").
- **p9.** Welcome footer has no GitHub or privacy link (judges like a repo link on the landing page).
- **p10.** The doctor photo shows a badge reading "Urologic Oncology Branch"; the caregiver photo is used twice.
- **p11.** After "Save as plain note" the status says only "Note saved." (MANUAL_TEST B2 expects "Saved as a plain note. AI wasn't available.").
- **p12.** Right after making a handoff, the card above it says "No notes in this window" (true, but reads oddly).
- **p13.** The landing sample question "Could the morning dizziness be related to the blood-pressure tablets?" came back word for word in the on-device digest.
- **p14.** The invite code stays usable for 7 days after someone joins (by design, but a single-use option or a hint "Revoke after they join" would help).

---

## 4. UX and copy suggestions

- Next to the device spinner: "Private AI on this device can take up to a minute. You can leave this screen; the note will still save."
- Replace "never leaves the device" with "The AI runs on your device. No cloud AI is used." Keep the honest Firestore line from the privacy notes.
- Use per-feature consent text: note "organize this note", handoff "write the handoff", digest "summarize the full week (private AI only covers 48 hours)".
- In the consent preview, highlight words that look like names but were not hidden (capitalised words), with a one-tap "Hide this word" that adds it to Private words.
- Show the emergency banner as soon as Save is pressed, before any AI or consent.
- Put "Weekly digest" in the nav (or as a second tab inside Handoff).
- Turn the "Made without AI" handoff into plain sentences: "22:46 — Guest: dizzy feeling".

---

## 5. What to fix

### Fix before the deadline (small, safe)

1. Copy: M6 and M7 wording (hero card, device sheet, On-device card, About, consent intro per feature, "Partial (offline)" → "Partial (on device)" when the user declined). Text-only changes in `strings.ts`.
2. M2: run the red-flag check and show the banner at the start of `handleSave`, before `saveNote()` (and keep it even if the user leaves Log).
3. M4: hide each word of the "caring for" name (skip Grandpa/Uncle/Nani/Dad…) and member first names; this fixes "Joe" and "Theo".
4. m1: seed demo notes at fixed clock times per day.
5. M5: keep the composer draft in localStorage until the save finishes.
6. M3: one prompt line plus one test vector for "if he feels dizzy" style sentences.
7. p3 (double hyphen) and p11 (plain-note message), if time allows.

### After the hackathon

- M1 on-device speed (session reuse, streaming, or "save now, organize later").
- M8 keep the original by default, or add uncovered text as a Note item.
- M9 clear cache and move a removed member out.
- M10 add open follow-ups to the handoff in code.
- m2 keyboard order on desktop, m3 offline routing for notes and handoffs, m4/m5/m6/m7/m8/m9, and the polish list.

---

## 6. Not tested and leftovers

- Not tested: a true first visit (both browsers had state), a real phone (mobile viewport only), real network offline (no switch in the pane), Share buttons (native share sheet), "Always allow" mode, the "Download private AI model" button, a screen reader.
- Test data left in the **owner's Chrome demo circle** (all fictional): notes at 22:28 (BP note), 22:42 (chest pain), 22:57 (cricket "navigation test"), one handoff (22:35) and one partial digest (22:41). "Delete circle" on the demo removes them before recording.
- Test data left in the **pane's demo circle**: notes 22:46, 22:47 (×2, incl. the Dr Ruiz note), 22:48 (chest pain), 22:56 ("offline test"), 22:58 ("keyboard test"); 2 handoffs, 1 digest; 7 ledger rows.
- The test circle "Uncle Theo's care" and its member were removed and deleted. Chrome's AI privacy is back to Smart + Ask every time; the pane is back to Smart.
- Console: only the known `AbortError: signal is aborted without reason`; nothing failed because of it.
