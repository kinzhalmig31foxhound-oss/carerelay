# CareRelay video shot list (design v2.1)

What to capture on screen for each scene of [DEMO_SCRIPT.md](DEMO_SCRIPT.md). The narration and
[captions.srt](captions.srt) do not change; this list only says how to film each scene with the
new light design. All rules from DEMO_SCRIPT.md still apply (fictional demo data, Guest window,
no music, no staged results, free tools only).

## Setup

- Chrome Guest window, maximized on a 1920x1080 screen, browser zoom 110%.
- Record the browser window only (Windows Snipping Tool, "Record"). Hide the bookmarks bar.
- Before recording: delete any old demo circle (More > Circle > Delete circle) and reload, so the
  welcome site shows. More > AI privacy: **Smart** and **Ask every time**. Privacy Ledger: **Clear
  ledger**.
- Move the mouse slowly. Pause about one second after every click so the viewer sees the result.
- Record each scene as its own clip; cut them together in Clipchamp (free) and export 1080p MP4.

## Shots

| Time | Shot | What to capture |
|---|---|---|
| 0:00-0:12 | 1. Welcome hero | Load the welcome site with the mouse off the page. Let the hero photo settle (slow zoom) and the floating cards drift for about 6 s. Put the title "CareRelay - private care notes for families" and the source line over this clip in Clipchamp. |
| 0:12-0:20 | 2. Scroll the site | Scroll down slowly once: "From a quick note to a calm handoff" (three photo cards), then the privacy section with the consent preview. Scroll back to the top. |
| 0:20-0:27 | 3. Start the demo | Click **Try the demo circle**. Hold on the Log screen while it fills: the "Caring for" card and the notes from Maya, Leo and Aunt Rosa. |
| 0:27-0:55 | 4. Note and consent | Click the note box, type note 1 at normal speed, click **Save note**. When **Send with names hidden?** opens, zoom in during editing (Clipchamp "zoom") on the preview so `[PERSON_...]`, `[PHONE_1]` and the hidden count are readable. Click **Send with names hidden**. |
| 0:55-1:15 | 5. Result and source chip | Hold on the new entry (items, to-do, real names back). Point at the chip **Google Cloud, names hidden**, click it, hold on **Where was this made?** (model name and the exact text sent). Close the sheet. |
| 1:15-1:35 | 6. Handoff | Click **Make handoff**, then **Make handoff** on the Handoff screen (the photo banner is at the top). Accept the consent sheet. Hold on the three parts. |
| 1:35-1:55 | 7. Weekly digest | Open **Weekly digest**, click **Make digest**, accept. Scroll slowly over the summary, patterns and questions for the doctor. |
| 1:55-2:15 | 8. Private only and emergency | More > AI privacy: choose **Private only**. Back on Log, type note 2, **Save note**. No consent sheet. Hold on the **Possible emergency** banner and its countdown, and on the **No AI** chip. |
| 2:15-2:35 | 9. Ledger and on-device card | More > Privacy Ledger: hold on the rows (counts and model, no text). Then More > On-device AI: hold on the card that says this device can't run private AI. |
| 2:35-2:48 | 10. End card | Plain card on the site background color (#F3F6FA) with "CareRelay", the live URL, the repo URL and the line "Built on Firebase AI Logic, App Check, Firestore and Remote Config, free tiers only". |

## Checks before export

- Every on-screen name is from the demo circle. No email, avatar, phone number or real account.
- The chip in shot 5 really says **Google Cloud, names hidden** (if it says **On this device**,
  the laptop ran Gemini Nano: rewrite scenes 3 and 4 first, as DEMO_SCRIPT.md says).
- Captions line up with the narration (`captions.srt`); total length is under 2:50.
- If the AI call in shot 4 is slow, cut the wait. Do not speed up the UI.
