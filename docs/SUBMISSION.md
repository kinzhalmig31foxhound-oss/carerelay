# CareRelay - Devpost submission text

Status: submitted on Devpost on 1 Dec 2026 (about 01:15 PKT), before the 03:00 PKT deadline. Structure follows MASTER_GUIDE 16.4.
Every fact comes from the code, `docs/TESTING.md`, `docs/DECISIONS.md`, `docs/STATUS.md` or the
sourced numbers in guide section 3.1. There is no `docs/TEST_REPORT.md` and no `docs/BENCHMARK.md`:
the benchmark page (F13) was cut, so no benchmark numbers may be claimed. No feature or number may be
added that is not backed by one of these sources.

---

## Project name

CareRelay

## Tagline (max 200 characters)

Private family care notes and shift handoffs. Gemini Nano on the device when Chrome has it; otherwise cloud Gemini only after names are hidden and you approve the exact text.

(174 characters.)

## Platforms

- Web (Chrome). **Tick Web only.**

Rules:
- Do not tick Android. The Android app was cut on 28 Nov 2026 (`docs/RESCUE_PLAN.md`).
- Do not tick iOS (guide 7.3: iOS is not built). The only iPhone claim allowed is "the web app works
  in iPhone browsers", and only after the iPhone check in `docs/MANUAL_TEST.md` has passed.

## New project

Yes (created during the hackathon period).

## Submitter type

Team (two members). Every team member must be added to the project on Devpost (rules: Project Team).

---

## Story

### Inspiration

When several relatives share the care of a parent or a sick family member, the facts that keep that
person safe live in chat threads, on paper and in memory: who gave which pill at what time, what
symptom appeared, what the next person must watch for. Mistakes happen at the handoff between
people. And these notes are some of the most private text a family ever writes.

- 63 million US adults are family caregivers (AARP and National Alliance for Caregiving, *Caregiving
  in the US 2025*).
- Medication discrepancies affect "almost every patient" who moves between care settings (WHO,
  *Medication Without Harm*).
- 84% of people worry that what they type into AI tools could become public (Cisco 2024 Consumer
  Privacy Survey).

We wanted AI that helps a family keep one clear record, without asking them to trust a server with
their parent's name and phone number.

### What it does

CareRelay is a private care log for a family "circle" around one person.

- **Quick Log.** Type a messy note ("Gave 2 BP tablets at 9, ate half lunch, a bit dizzy"). AI turns
  it into a care entry: medicine, symptom, meal, mood, vitals, activity and note items, plus to-dos.
- **Timeline.** Every note from the circle, newest first, with filters. Edit or delete notes.
- **Shift handoff.** One tap writes "Since last shift / Watch for / To do" for whoever is next.
- **Weekly digest.** A summary, repeated patterns, and neutral questions to ask the doctor.
- **Circle.** Create a circle, share a 7-day invite code or link, join, remove a member, leave, or
  delete the circle.
- **Demo circle.** One tap, no sign-up, fully fictional data.
- **Source chip on every result:** "On this device", "Google Cloud, names hidden", "No AI" or "Demo
  data". Tap it to see the model and, for cloud results, the exact text that was sent.
- **Consent sheet** before any cloud call, showing the exact redacted text.
- **Private only mode**, which never uses the cloud.
- **Red-flag banner.** Emergency phrases such as "chest pain" or "can't breathe" show emergency numbers
  (Pakistan 1122 / 115, US 911, UK 999). This is a fixed phrase check, not AI, so it works even when
  AI fails.
- **On-device AI card** with live status from Chrome and a model download button.
- **Privacy Ledger**, kept only on the device: one row per cloud request with counts, never text.

Every AI failure falls back to a rule-based result labelled "Made without AI", or a plain note.

CareRelay is not a medical device and does not give medical advice.

### How we built it

- **Web app:** React 19, Vite 8, TypeScript 6 and Tailwind 4. Screens are code-split; the JavaScript
  loaded before the first screen is about 75 KB gzip, and the Firebase SDK loads after the first
  render.
- **Firebase AI Logic** (Firebase JS SDK 13.4.0, Gemini Developer API backend) for hybrid inference.
  One router, the "Gatekeeper" (`web/src/ai/router.ts`), calls `getGenerativeModel` with
  `InferenceMode.ONLY_ON_DEVICE` for Gemini Nano in Chrome, or `InferenceMode.ONLY_IN_CLOUD` for
  `gemini-3.5-flash-lite`. The source chip comes from the SDK's `response.inferenceSource`.
  Structured output uses the same JSON schema in the cloud (`responseSchema`) and on the device
  (`responseConstraint`).
- **Chrome Prompt API** (`LanguageModel.availability()` and a user-started download) for the
  on-device status card.
- **App Check** with reCAPTCHA Enterprise, so every AI request carries a token.
- **Firebase Authentication**, anonymous, so there is no sign-up.
- **Cloud Firestore** with an offline cache, and security rules backed by 618 emulator tests.
- **Remote Config** for model names, prompts and token limits, with the same values built in and a
  guard that rejects image, audio, Live and billing-only models.
- **Firebase Hosting** for the judges' site (https://carerelay-hybrid-38729.web.app).
- A platform-neutral `shared/` folder holds the prompts, schemas, redaction rules, red-flag phrases,
  demo seed and test vectors, with its own 363 tests.
- Built with Claude Code. Specialised agents (AI engine, Firebase rules, web, security review, docs)
  did parts of the work, and every decision went into a written log with its source.

### Hybrid design (why)

- **On-device first, with the raw text.** When Chrome can run Gemini Nano, the note never needs to
  leave the device for AI. That is the strongest privacy promise we can make.
- **Cloud only with names hidden and with consent.** Most family phones and many laptops cannot run
  Gemini Nano. For them, a deterministic Redaction Shield replaces names, phone numbers, emails, IDs,
  dates of birth and the user's private words with placeholders on the device. The user sees the
  exact text, chooses to send it, and the names are restored on the device afterwards.
- **No silent fallback.** We use only the `ONLY_*` modes, never `PREFER_*`, so the SDK can never send
  unredacted text to the cloud on its own.
- **The digest prefers the cloud** in Smart mode because it reads a whole week; offline or in Private
  mode it uses the device for the last 48 hours and is marked "Partial".
- **Safety never depends on AI.** The red-flag banner runs on the raw note before any model call.
- **Free and honest.** We use the Gemini Developer API free tier. On the free tier, Google may use what
  is sent to improve its products, and people may review it. The app says so in the consent sheet,
  which is one more reason names and numbers are hidden first.

### Challenges

- **Cloud model timeouts.** On our development project, `gemini-3.8-flash` ran past our 30-second
  timeout for the digest, twice, and its free tier allows only 20 requests a day. We switched the
  default to `gemini-3.5-flash-lite` for all cloud features, kept the model switchable in Remote
  Config, and added a one-time fallback to the fast model.
- **Gemini Nano arrived late.** For almost the whole build our Chrome sent notes to the cloud, so we
  built the on-device path behind a model port and tested it with a fake model and a fake
  `LanguageModel` global. On 29 Nov, Chrome 158 on the same laptop reported the model available and
  our real notes ran on the device. Speed varies a lot: one note took 15 seconds, but in a longer
  real-user test most notes took about a minute (45 seconds to about 2.5 minutes) and a handoff about
  82 seconds. So the app now says it can take a minute or two, shows the emergency banner at once,
  and keeps the note if the page reloads.
- **Redaction is hard.** Security review found leaks through Urdu and Arabic-Indic digits, invisible
  characters, full-width text, decomposed accents and numbers glued to short numbers. We fixed them,
  made every pattern bounded, and made the shield fail closed. We also learned not to use NFKC
  normalization, because it changes medical text such as 10⁹/L.
- **Firestore rules limits.** Rules may evaluate at most 1,000 expressions per write and make a limited
  number of document reads per batch. Our first item checks went over the limit, so we rewrote them
  and capped every batch at 6 documents.
- **Anonymous auth and removed members.** A removed person could sign in again under a new uid and
  reuse an old invite code. We added a server-time revocation stamp that cancels every older code
  when a member is removed.
- **Time.** On 28 Nov we cut the Android app, label scan, account upgrade and delete, the benchmark
  page and Google sign-in, to finish the web app properly.

### Accomplishments

- A working hybrid flow where every result says where it was made, and the user sees the exact text
  before anything goes to the cloud.
- Real cloud calls verified on our development project on 29 Nov 2026: note, handoff and digest all
  returned `source=cloud` from `gemini-3.5-flash-lite`.
- Tests: 1162 web unit and component tests, 22 web emulator tests, 363 shared contract tests and 618
  Firestore rules tests, all passing in our latest local runs. Rules mutation tests: 18 of 18 mutants
  killed after the retest fixes.
- axe-core accessibility checks with 0 violations on every UI component state.
- Everything runs on free tiers: Spark plan, no billing account, free Gemini models.

### What we learned

- Design the fallback first. Every AI call in CareRelay has a deterministic result that is still
  useful, so a quota error or a timeout never loses a note.
- Hybrid AI needs explicit routing. Choosing `ONLY_ON_DEVICE` or `ONLY_IN_CLOUD` ourselves made the
  privacy rules simple to state and to test.
- Read the free-tier limits before choosing a model; a 20-requests-a-day model cannot carry a demo.
- Security rules are code. Writing the client contract next to the rules, and testing both on the
  emulator, caught problems early.
- Write decisions down. A decision log with sources kept a multi-agent build honest.

### What's next

Not built yet:

- Run and measure the on-device path on hardware that supports Gemini Nano.
- Hide the names of former circle members automatically in handoffs and digests.
- The Android app, medicine label scan, account upgrade and delete, Google sign-in, and an on-device
  benchmark page.
- Lower the per-user AI rate limit, enforce App Check for Firestore, and move the Content Security
  Policy from report-only to enforced.
- An installable web app with offline start.

---

## Built with

Guide 16.4 list with the three Apple/iOS-only tags removed (iOS is not built - guide 7.3,
DECISIONS.md 26 Nov). Android is not submitted, so `kotlin` and `jetpack-compose` are dropped too.
Before pasting, confirm each remaining tag matches what actually ships.

- firebase-ai-logic
- gemini-nano (notes ran on the device in Chrome 158 on 29 Nov; handoff and digest on the device
  are not tested, and the text above says so)
- gemini
- firestore
- firebase-auth
- firebase-app-check
- firebase-remote-config
- firebase-hosting (only if the final judges URL is on Firebase Hosting)
- react
- typescript
- vite
- tailwindcss
- claude-code

---

## Links

- Hosted URL: https://carerelay-hybrid-38729.web.app
- GitHub repo: https://github.com/kinzhalmig31foxhound-oss/carerelay
- YouTube video: https://www.youtube.com/watch?v=w4OwErtTtZg (Public, 2:00)

## Thumbnail

- Aspect ratio 3:2 (e.g. 1500 x 1000 PNG), max 5 MB.
- File: `docs/media/devpost-thumbnail.png` (1500 x 1000 PNG, about 0.9 MB): the welcome photo, the
  headline and both source chips (**On this device**, **Google Cloud, names hidden**). Fictional data
  only.

---

## Testing instructions

No credentials needed. Paste this (it is the short form of `docs/JUDGES.md`):

1. Open https://carerelay-hybrid-38729.web.app in Chrome. Click **Try the demo circle**. No sign-up; all data is
   fictional.
2. On Log, save: `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels
   dizzy.` If the consent sheet opens, check that names and the number are placeholders, then click
   **Send with names hidden**.
3. Tap the new entry's chip to see where it was made and, for cloud results, the exact text sent.
4. On Log click **Make handoff**, then click **Make handoff** on the Handoff screen. Back on Log, open
   **Weekly digest** and click **Make digest**.
5. In More > AI privacy choose **Private only**. Save `Grandpa Joe had chest pain after lunch`: the
   emergency banner appears, and nothing is sent to the cloud.
6. Open More > Privacy Ledger (one row per cloud request, no text) and More > On-device AI (live
   Gemini Nano status from Chrome).

On-device Gemini Nano works only in desktop Chrome on supported hardware
(https://developer.chrome.com/docs/ai/get-started). The on-device path is implemented and unit-tested
and ran real notes, a handoff and a partial digest in Chrome 158 on 29 Nov (each took about a minute).
Without it, the app uses the cloud with names hidden or, in Private only mode, plain notes. Not medical
advice.
