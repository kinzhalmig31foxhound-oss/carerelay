# CareRelay demo video script

> **Update 29 Nov 2026, before recording:** the owner's Chrome 158 now runs Gemini Nano (notes show
> **On this device**). Scenes 0:27-1:15 and the line "This laptop can't run Gemini Nano" (also in
> `captions.srt`) are no longer true on that laptop and must be rewritten first, as the rule below
> says. Until then, do not record scenes 3 and 4 as written.

Length: 2:48 (limit 2:50). English narration. Captions: [captions.srt](captions.srt), which matches the
narration below word for word.

## Rules for the recording

- Fictional data only: use the demo circle. Never show a real name, phone number, email or account.
- Use a clean Chrome profile or a Guest window, so no personal bookmarks, avatar or email appear.
- No music. No third-party logos.
- Show only what really happens. Jump cuts over waiting time are fine; do not speed up the UI and do
  not stage results.
- The recording laptop is expected to be one that **cannot** run Gemini Nano. If you record on a
  device where More > On-device AI says "Ready", the note will be organized on the device instead;
  then scene 3 and 4 must be re-written to show that honestly, and `docs/TESTING.md` updated first.
- Free tools only (for example the Windows Snipping Tool recorder and Clipchamp). Export 1080p MP4.
- Upload as Public, title "CareRelay -- #BuildHybridAI 2026", and add `captions.srt`.

## Before you press record

1. Open the live app (https://carerelay-hybrid-38729.web.app) in the clean profile.
2. If a demo circle already exists, delete it (More > Circle > Delete circle) and reload, so the
   welcome screen shows.
3. More > AI privacy: **Smart**, **Ask every time**. Privacy Ledger: **Clear ledger**.
4. Zoom the browser to about 110% so text is readable in the video.
5. Have the two notes ready to type:
   - `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels dizzy.`
   - `Grandpa Joe had chest pain after lunch`

## Scenes

| Time | Scene (what is on screen) | Narration |
|---|---|---|
| 0:00-0:12 | Title card: "CareRelay - private care notes for families". Small on-screen source line: "AARP and National Alliance for Caregiving, Caregiving in the US 2025". | "Sixty-three million adults in the US care for a family member. When several people share that care, the danger is in the handoff." |
| 0:12-0:27 | The welcome screen. Click **Try the demo circle**. The Log screen fills with fictional notes from Maya, Leo and Aunt Rosa. | "CareRelay is a private care log for one family circle. I'll try the demo circle. No sign-up needed. Every name here is fictional." |
| 0:27-0:55 | Type note 1 and click **Save note**. The **Send with names hidden?** sheet opens. Hold on the preview so the placeholders (`[PERSON_...]`, `[PHONE_1]`) and the hidden count are readable. Click **Send with names hidden**. | "I type a quick note, with a name and a phone number. This laptop can't run Gemini Nano. So CareRelay first hides the names and the number. Here is exactly what will be sent. Only now do I choose to send it." |
| 0:55-1:15 | The new entry appears with items and a to-do, and the real names. Its chip reads **Google Cloud, names hidden**. Tap the chip: the **Where was this made?** sheet shows the model name and the exact text that was sent. | "Firebase AI Logic asks Gemini in the cloud. It comes back as a structured entry. The real names are restored on the device. The chip says where it was made. Tap it to see the model, and the exact text that was sent." |
| 1:15-1:35 | Click **Make handoff**, then **Make handoff** on the Handoff screen. Accept the consent sheet. The handoff appears with its three parts. | "At the end of a shift, one tap writes the handoff for whoever is next. Since last shift. Watch for. To do." |
| 1:35-1:55 | Back on Log, open **Weekly digest**, click **Make digest**, accept the consent sheet. Show the summary, patterns and questions for the doctor. | "Once a week, the digest finds patterns and drafts neutral questions for the doctor visit. It is not medical advice." |
| 1:55-2:15 | More > AI privacy: choose **Private only**. Back on Log, type note 2 and save. No consent sheet. The entry shows **No AI**, and the **Possible emergency** banner appears with the emergency numbers and the 5-second countdown. | "Prefer no cloud at all? Private only mode never uses it. This note is saved as a plain note. And emergency words always raise this banner, with no AI involved." |
| 2:15-2:35 | More > Privacy Ledger: rows for the note, the handoff and the digest (counts and model, no text). Then More > On-device AI: the card says this device can't run private AI. | "The Privacy Ledger lists every cloud request, with counts, never text. With Gemini Nano in Chrome, notes are organized on the device. That path is built and unit-tested, but not yet run on real hardware." |
| 2:35-2:48 | End card: "CareRelay", the live URL (carerelay-hybrid-38729.web.app), the repo URL (github.com/kinzhalmig31foxhound-oss/carerelay), and the line "Firebase AI Logic · App Check · Firestore · Remote Config · free tiers only". | "Built on Firebase AI Logic, App Check, Firestore and Remote Config, all on free tiers. CareRelay. Private care notes your family can share." |

Word count of the narration: about 260 words, which fits 2:48 at a calm pace with pauses for the
on-screen actions.

## Facts behind each line

- "Sixty-three million adults in the US": AARP and National Alliance for Caregiving, *Caregiving in
  the US 2025* (guide section 3.1: "63 million US adults are family caregivers").
- "This laptop can't run Gemini Nano": true for the recording laptop only; check More > On-device AI
  before recording.
- "Firebase AI Logic asks Gemini in the cloud": `ONLY_IN_CLOUD` with `gemini-3.5-flash-lite`
  (`web/src/ai/router.ts`, `shared/remote-config-defaults.json`).
- "The real names are restored on the device": `restore()` in `web/src/ai/redaction.ts`.
- "Private only mode never uses it": `structureNote`, `makeHandoff` and `makeDigest` never call the
  cloud in Private mode (`web/src/ai/router.ts`).
- "with no AI involved": the banner comes from `shared/safety/red-flags.json`, checked on the raw note.
- "counts, never text": `web/src/ai/ledger.ts` stores time, feature, characters sent, redaction count
  and model only.
- "built and unit-tested, but not yet run on real hardware": `docs/TESTING.md`, "Not verified yet".
