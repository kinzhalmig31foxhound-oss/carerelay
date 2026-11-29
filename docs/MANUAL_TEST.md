# Manual test checklist (live app)

For the owner, before submitting. Test the live app on a **laptop** (Chrome) and a **phone**. Some
steps need a **second browser**: a Chrome Incognito window or another browser on the laptop counts as
a separate person, because each browser profile gets its own anonymous account.

Live app: https://carerelay-hybrid-38729.web.app

Rules while testing:

- Use fictional data only. The phone number in the examples, (555) 010-4477, is a fictional number.
- Never copy an App Check debug token, a password or an API key into this file or any other file.
- Write results as pass / fail with a short note. Describe devices generically ("Android phone,
  Chrome"), with no device names or account details.
- If a step fails, stop, note what you saw, and report it.

Start state: More > AI privacy is **Smart** and **Ask every time** (the defaults).

## A. First start and demo (laptop)

- [ ] **A1.** Open the live app. **Expected:** the welcome screen offers "Try the demo circle",
      "Create my circle" and "Join with a code". No sign-up is asked for.
- [ ] **A2.** Click **Try the demo circle**. **Expected:** "Setting up the demo circle…", then the Log
      screen of "Demo -- Grandpa Joe (fictional)" with fictional notes from Maya, Leo and Aunt Rosa.
      Demo notes carry the **Demo data** chip.
- [ ] **A3.** Look at the bottom of Log. **Expected:** "AI can make mistakes. CareRelay is not medical
      advice. Check with a clinician or pharmacist."
- [ ] **A4.** Open **More > On-device AI** and write down the status (Ready, Not downloaded,
      Downloading or Not supported). **Expected:** a status appears after "Checking this device…".
      The rest of this list assumes "Not supported" or "Not downloaded" unless a step says otherwise.
- [ ] **A5.** More > Circle. **Expected:** a note says the demo circle is fictional and only for you;
      the invite block says the demo circle cannot invite people.

## B. Note with the consent sheet (laptop)

- [ ] **B1.** On Log, type `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477
      if he feels dizzy.` and click **Save note**. **Expected:** the **Send with names hidden?**
      sheet opens. The preview shows placeholders such as `[PERSON_1]` and `[PHONE_1]` instead of the
      names and the number, a count of hidden items, and the free-tier notice.
- [ ] **B2. Consent cancel.** Click **Save as plain note**. **Expected:** the note is saved at once
      with the **No AI** chip and the message "Saved as a plain note. AI wasn't available." No new row
      appears in More > Privacy Ledger.
- [ ] **B3.** Save the same note again; this time press **Escape** (or click outside the sheet).
      **Expected:** same as B2: plain note, nothing sent.
- [ ] **B4.** Save the same note again and click **Send with names hidden**. **Expected:** "Organizing
      with Google Cloud (names hidden)…", then an entry with separate items and a to-do. The real
      names are shown (not placeholders). Chip: **Google Cloud, names hidden**.
- [ ] **B5.** Tap that chip. **Expected:** the **Where was this made?** sheet shows the model
      (`gemini-3.5-flash-lite`), "Exactly what was sent" with the placeholders, the free-tier notice
      and an **Open Privacy Ledger** button.
- [ ] **B6.** Reload the page and tap the same chip again. **Expected:** the sent text is no longer
      shown: "The sent text is kept only until CareRelay is closed. It is no longer available."
- [ ] **B7.** More > Privacy Ledger. **Expected:** one row for "Organize note" with time, characters
      sent, items hidden and model. No note text anywhere.

## C. Red-flag note

- [ ] **C1.** Save `Grandpa Joe had chest pain after lunch` (either consent choice). **Expected:** the
      **Possible emergency** banner appears with "Pakistan 1122 / 115, US 911, UK 999" and "Words
      noticed: chest pain". **I understand** shows a countdown and only works after 5 seconds. The
      note is saved and shows "Possible emergency noted".
- [ ] **C2.** Save `No chest pain today`. **Expected:** the banner appears too. This is by design:
      the check does not read negation and prefers false alarms.

## D. Handoff

- [ ] **D1.** Open **Handoff**. **Expected:** window choices "Since last handoff", "6 h", "12 h",
      "24 h", and a line counting the notes and their authors.
- [ ] **D2.** Click **Make handoff**. **Expected:** a consent sheet with **Cancel** as the second
      button. Click **Send with names hidden**. **Expected:** a handoff with "Since last shift",
      "Watch for" and "To do". It appears under "Earlier handoffs". A new ledger row "Handoff".
- [ ] **D3.** Click **Copy**. **Expected:** "Copied". On the phone, **Share** opens the share sheet.
- [ ] **D4. Consent cancel.** Click **Regenerate**, then **Cancel** in the sheet. **Expected:** a
      handoff still appears, starting with "Made without AI". No new ledger row.
- [ ] **D5.** On Log, the "Last handoff: … by …" link now shows.

## E. Weekly digest

- [ ] **E1.** Log > **Weekly digest**, keep **This week**, click **Make digest**, send.
      **Expected:** Summary, Patterns and "Questions for the doctor". **Copy questions** works. A new
      ledger row "Weekly digest".
- [ ] **E2.** Choose **Last week** in the demo circle and click **Make digest**. **Expected:** "Nothing
      logged in these 7 days." and "Nothing was sent or saved." (demo notes cover only the last 3
      days). No consent sheet and no ledger row.

## F. Private only mode

- [ ] **F1.** More > AI privacy > **Private only**. **Expected:** "Saved on this device." The consent
      choices say "Not used in Private only mode."
- [ ] **F2.** Save a note. **Expected:** no consent sheet. Chip **No AI** (or **On this device** if A4
      said Ready). No new ledger row.
- [ ] **F3.** Make a handoff and a digest. **Expected:** no consent sheet; results start with "Made
      without AI" (or come from the device if A4 said Ready). No new ledger rows.
- [ ] **F4.** Save a note longer than 120 characters. **Expected:** the plain note keeps the whole
      text, split into several short items; nothing is cut off.
- [ ] **F5.** Switch back to **Smart**.

## G. Own circle, invite and join (laptop + second browser or phone)

- [ ] **G1.** Laptop: open the circle switcher at the top and choose "Create or join a circle", then
      **Create my circle**. Go through "How privacy works" (or Skip), enter your name, what you call
      the person (for example "Dad") and a circle name. **Expected:** Log of the new, empty circle
      with example notes to start from.
- [ ] **G2.** More > Invite someone > **Create invite code**. **Expected:** a 10-character code,
      "Works until …" about 7 days ahead, **Copy code** and **Share link**, and the code under
      "Active codes from this device".
- [ ] **G3.** Second browser (for example an Incognito window on the laptop): open the shared link,
      or choose Join with a code and type the code (spaces and dashes are fine). **Expected:** "Join
      <circle name>?", a name field, then **Join circle** opens the circle's Log.
- [ ] **G4.** Phone: join the same circle the same way, with a different name. In the rest of this
      list, "the phone" is this member.
- [ ] **G5.** Type a wrong code in Join (any browser). **Expected:** "Code not valid. Check it, or ask
      for a new code."
- [ ] **G6.** Save a note on the laptop. **Expected:** it appears on the phone within a few seconds,
      with the laptop user's name. Then save one on the phone and check the laptop.
- [ ] **G6b.** On the phone, open More. **Expected:** "Only the circle owner can invite people."
      There is a **Leave circle** button and no Delete circle.
- [ ] **G7.** First cloud use on the phone, with **Always allow** chosen there. **Expected:**
      the consent sheet still appears the first time. After you send once, the next cloud note does
      not ask.
- [ ] **G8.** Optional: join from a third browser using the owner's exact name. **Expected:** the
      owner sees "A new member uses the same name as …", and the two names are told apart by
      "(joined <date>)" and the Owner badge.

## H. Offline note (phone)

- [ ] **H1.** With the circle open on the phone, switch on airplane mode. Do **not** reload the page.
      **Expected:** the app shows that it is offline.
- [ ] **H2.** Save a note. If the consent sheet opens, choose **Save as plain note**. **Expected:** the
      note appears at once with "Waiting to sync". It is a plain note (**No AI**) unless private AI
      runs on the device.
- [ ] **H3.** More while offline. **Expected:** "You are offline. Inviting and removing people need a
      connection."
- [ ] **H4.** Switch airplane mode off. **Expected:** "Waiting to sync" goes away and the note appears
      on the laptop.
- [ ] **H5.** Known limit: reloading while offline does not open the app (there is no service worker).
      Note what happens; it is not a failure of this checklist.

## I. Private words and original note

- [ ] **I1.** More > Private words: add `Ward 7`. Save `Moved to Ward 7 today` in Smart mode.
      **Expected:** the consent preview shows `[PRIVATE_1]` instead of "Ward 7".
- [ ] **I2.** Turn on **Keep my original note**, save a note, open it in Timeline. **Expected:** an
      "Original note" section with the exact text, also visible on the phone. Turn it off again.

## J. Timeline, edit and delete

- [ ] **J1.** Timeline: filters (Meds, Symptoms, Follow-ups and so on) narrow the list; **Load earlier
      notes** works or says you reached the first note.
- [ ] **J2.** Open your own note, **Edit note**, change an item, **Save changes**. **Expected:** "Changes
      saved." and an "Edited" mark.
- [ ] **J3.** On the phone (member), open the owner's note. **Expected:** no Edit button.
- [ ] **J4.** As owner, delete one of the phone's notes. **Expected:** the confirmation "Delete this
      note for everyone in the circle? This cannot be undone.", then the note is gone on both devices.

## K. Privacy Ledger and on-device card

- [ ] **K1.** More > Privacy Ledger: the summary line counts requests, characters sent and items
      hidden. **Clear ledger** asks first, then the list is empty. Notes are unchanged.
- [ ] **K2.** Phone: More > On-device AI. **Expected:** "Not supported" and "This device can't run
      private AI. CareRelay will use Google Cloud with names hidden, or plain notes in Private mode."
- [ ] **K3.** Only on a laptop where A4 said "Not downloaded": click **Download private AI model** on
      Wi-Fi. **Expected:** a percentage, then "Ready". Then save a note: no consent sheet, chip **On
      this device**, no ledger row. **If this works, it is the first real-hardware run: record the
      result in docs/TESTING.md.**

## L. Remove, rejoin and leave

- [ ] **L1.** Owner (laptop): More > Members > **Remove** the second-browser (Incognito) member and
      confirm.
      **Expected:** "Member removed." with a note that old codes were cancelled. The code from G2 is no
      longer listed.
- [ ] **L2.** Second browser: reload. **Expected:** the circle's notes no longer load and the circle
      is gone from its list.
- [ ] **L3.** Second browser: try the old code from G2. **Expected:** "Code not valid. Check it, or ask
      for a new code."
- [ ] **L4.** Owner creates a new code; the removed browser tries it. **Expected:** "You can't rejoin
      this circle. Ask the owner."
- [ ] **L5. Leave circle.** On the phone, More > **Leave circle** > confirm. **Expected:** "You left
      <circle name>." The circle is gone on the phone. On the laptop, the member list no longer shows
      the phone's member, and their notes stay, marked "(former member)".

## M. Delete circle

- [ ] **M0.** To see the member side of a delete, let the phone join again with a new code first
      (a member who left is not banned).
- [ ] **M1.** Owner: More > **Delete circle**. **Expected:** **Delete for everyone** only works after
      you type the exact circle name. Then "Deleting notes. Keep this page open…" and "<name> was
      deleted."
- [ ] **M2.** The phone. **Expected:** "This circle was deleted by its owner".
- [ ] **M3.** Delete the demo circle (if it still exists). **Expected:** no typing needed; the demo is
      removed.

## N. Layout and other checks

- [ ] **N1.** Phone in portrait: no sideways scrolling on Log, Timeline, Handoff, Digest and More; the
      tab bar works.
- [ ] **N2.** Laptop, wide window: Timeline shows the list and the details side by side.
- [ ] **N3.** Open `/scan` on the live site. **Expected:** "Page not found".
- [ ] **N4.** Keyboard only on the laptop: Tab reaches every button, the consent sheet keeps focus
      inside, Escape closes it.
- [ ] **N5.** iPhone Safari, if one is available: A1-A3, B1, B4 and C1. Only if these pass may the
      Devpost text say "the web app works in iPhone browsers".

## Results

| Date | Device and browser (generic) | Steps passed | Steps failed | Notes |
|---|---|---|---|---|
| | | | | |
