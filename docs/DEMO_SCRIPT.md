# CareRelay demo video script (v2, 29 Nov 2026)

Length: about 2:48 (the rules evaluate only the first 3:00). English narration by the owner.
Captions: [captions.srt](captions.srt) (approximate timings) and [video-transcript.txt](video-transcript.txt)
(plain text for YouTube's auto-sync). Both match the narration below word for word.

Why v2: on 29 Nov the owner's Chrome 158 started running Gemini Nano, so the laptop now shows the
**on-device** path, and a phone (no Gemini Nano) shows the **cloud path with names hidden**. That is
the hybrid story the hackathon asks for: "make Firebase AI Logic and the on-device/cloud handoff easy
to see" (Devpost update, 27 Nov).

## Rules for the recording

- Fictional data only: the demo circle. Never show a real name, phone number, email or account.
- Record only the page area (Windows Snipping Tool > Record > select the page, not the address bar,
  bookmarks or profile picture). On the phone, use the built-in screen recorder.
- No music. No third-party logos.
- Show only what really happens. Jump cuts over waiting time are fine; do not speed up the UI and do
  not stage results.
- Free tools only (Snipping Tool, the phone recorder, Clipchamp). Export 1080p MP4.
- Upload to YouTube as **Public**, title "CareRelay -- #BuildHybridAI 2026", and add the captions.

## Before you press record

Laptop (your normal Chrome, because Gemini Nano is installed there):
1. Open https://carerelay-hybrid-38729.web.app. If a demo circle exists, delete it (More > Circle >
   Delete circle) so **Try the demo circle** seeds fresh notes.
2. More > Private AI on this device must say **Ready**. If it does not, the laptop will use the cloud;
   then record scene 3 on the cloud path and change its narration first.
3. Warm up Gemini Nano: try the demo, save one throwaway note, wait until it shows **On this device**
   (about a minute), then delete the demo circle again. Each note can still take 45 seconds to about
   2 minutes on the device (measured 29 Nov): cut the wait in editing, never speed up the UI.
4. More > AI privacy: **Smart** and **Ask every time**. Browser zoom about 110%.

Phone (Chrome on Android, or Safari on iPhone):
1. Open the same link, **Try the demo circle**.
2. More > Private AI on this device must say it **can't run private AI** (that is the point of the
   phone scenes). More > AI privacy: **Smart**, **Ask every time**. Privacy Ledger: **Clear ledger**.

Notes to type (both devices):
- `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels dizzy.`
- Laptop only, for scene 7: `Grandpa Joe had chest pain after lunch`

## Scenes

| Time | Device | On screen | Narration |
|---|---|---|---|
| 0:00-0:10 | Laptop | Welcome site hero (photo settles, cards float). Title overlay "CareRelay". Small source line: "AARP and National Alliance for Caregiving, Caregiving in the US 2025". | "Sixty-three million adults in the US care for a family member. When several people share that care, the danger is in the handoff." |
| 0:10-0:22 | Laptop | Click **Try the demo circle**. The Log fills with notes from Maya, Leo and Aunt Rosa. | "CareRelay is a private care log for one family. I'll open the demo circle. No sign-up. Every name here is fictional." |
| 0:22-0:52 | Laptop | Type note 1, click **Save note**. "Organizing on this device..." (cut the wait). The entry shows the chip **On this device**. Click the chip: **Where was this made?** | "I type a quick note. This laptop can run Gemini Nano in Chrome, so Firebase AI Logic organizes the note right here, on the device. No AI request goes to the cloud. The chip shows where it was made." |
| 0:52-1:22 | Phone | Type note 1, **Save note**. The **Send with names hidden?** sheet opens; hold on `[PERSON_...]`, `[PHONE_1]` and the hidden count. Tap **Send with names hidden**. The entry shows **Google Cloud, names hidden**; tap it to show the exact text sent. | "Most family phones can't run Gemini Nano. So here, CareRelay first hides the names and the phone number, and shows exactly what will be sent. Only when I say yes does Firebase AI Logic ask Gemini in the cloud. The real names come back only on the phone." |
| 1:22-1:42 | Phone | Handoff > **Make handoff**, accept the consent sheet. Hold on the three parts. | "At the end of a shift, one tap writes the handoff for whoever is next: since last shift, watch for, and to do." |
| 1:42-2:00 | Phone | Log > **Weekly digest** > **Make digest**, accept. Scroll over the summary, patterns and questions for the doctor. | "Once a week, the digest finds patterns and drafts questions for the doctor. It is not medical advice." |
| 2:00-2:20 | Laptop | More > AI privacy > **Private only**. Back on Log, type note 2, **Save note**. The **Possible emergency** banner appears. | "Prefer no cloud at all? Private only mode never uses it. And emergency words always raise this banner, with no AI involved." |
| 2:20-2:36 | Phone, then laptop | Phone: More > **Privacy Ledger** rows (counts and model, no text). Laptop: More > **Private AI on this device** says **Ready**. | "The Privacy Ledger lists every cloud request, with counts and never the text. And this card shows that private AI is ready on this laptop." |
| 2:36-2:48 | End card | "CareRelay", carerelay-hybrid-38729.web.app, github.com/kinzhalmig31foxhound-oss/carerelay, "Built with Firebase AI Logic, App Check, Firestore, Authentication and Remote Config. Free tiers only." | "Built with Firebase AI Logic, App Check, Firestore, Authentication and Remote Config, all on free tiers. CareRelay. Private care notes your family can share." |

About 250 words: a calm pace with pauses for the on-screen actions.

## Facts behind each line

- "Sixty-three million adults in the US": AARP and National Alliance for Caregiving, *Caregiving in
  the US 2025*.
- "This laptop can run Gemini Nano in Chrome": measured 29 Nov 2026 on the live site in the owner's
  Chrome 158 (`docs/TESTING.md`); check the **Ready** card before recording.
- "Firebase AI Logic organizes the note right here": `ONLY_ON_DEVICE` through `firebase/ai`
  (`web/src/ai/model-port.ts`, `web/src/ai/router.ts`).
- "No AI request goes to the cloud": on-device results make no cloud call and add no Privacy Ledger
  row. (The note itself is still saved to the family circle in Firestore; the narration does not
  claim otherwise.)
- "Most family phones can't run Gemini Nano": Chrome's built-in AI runs on desktop Chrome on
  supported hardware (developer.chrome.com/docs/ai/get-started); check the phone's card first.
- "shows exactly what will be sent" / "The real names come back only on the phone": consent sheet and
  `restore()` in `web/src/ai/redaction.ts`.
- "Private only mode never uses it": `structureNote`, `makeHandoff` and `makeDigest` never call the
  cloud in Private mode (`web/src/ai/router.ts`).
- "with no AI involved": the banner comes from `shared/safety/red-flags.json`, checked on the raw note.
- "counts and never the text": `web/src/ai/ledger.ts` stores time, feature, characters sent, items
  hidden and model only.
- "all on free tiers": Spark plan, no billing account (`docs/DECISIONS.md`).
