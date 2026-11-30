# CareRelay

Private care notes and shift handoffs for families who share the care of one person.

CareRelay is a web app. Family members join a private circle for the person they care for. They log
quick notes, see one shared timeline, write a shift handoff for whoever is next, and make a weekly
digest before a doctor visit. AI organizes the notes. It runs on the device when Chrome can run
Gemini Nano. Otherwise it uses cloud Gemini only after names and numbers are hidden, and only after
the user has seen the exact text that will be sent.

> **Not a medical device. Not medical advice.** AI can make mistakes. Check with a clinician or
> pharmacist. In an emergency, call your local emergency number.

- Live app: https://carerelay-hybrid-38729.web.app
- Demo video: https://www.youtube.com/watch?v=w4OwErtTtZg
- Source code: https://github.com/kinzhalmig31foxhound-oss/carerelay
- Two-minute tour for judges: [docs/JUDGES.md](docs/JUDGES.md)

Built for Google #BuildHybridAI 2026. Platform: web.

## The problem

When several relatives share the care of a parent or a sick family member, the facts that keep that
person safe live in chat threads, on paper and in memory: who gave which pill, what symptom
appeared, what the next person must watch for. Mistakes happen at the handoff. And these notes are
some of the most private text a family writes.

- 63 million US adults are family caregivers. (AARP and National Alliance for Caregiving,
  *Caregiving in the US 2025*)
- Medication discrepancies affect "almost every patient" who moves between care settings. (WHO,
  *Medication Without Harm*, transitions of care)
- 84% of people worry that what they type into AI tools could become public. (Cisco 2024 Consumer
  Privacy Survey)

## What it does

Everything in this table is built and covered by automated tests.

| # | Feature | What you can do |
|---|---|---|
| F1 | Quick Log | Type a short note ("Gave 2 BP tablets at 9, ate half lunch, a bit dizzy"). It is saved as a care entry with items (medicine, symptom, meal, mood, vitals, activity, note) and to-dos. |
| F2 | Timeline | See every note from the circle, newest first, with filters (meds, symptoms, follow-ups and more). Open, edit or delete a note. |
| F3 | Shift handoff | Pick a window (since the last handoff, 6 h, 12 h or 24 h). Get a short handoff with three parts: "Since last shift", "Watch for", "To do". Copy or share it. |
| F4 | Circle | Create a circle, make 10-character invite codes that work for 7 days, join with a code or a link, remove a member, leave, or delete the circle. |
| F5 | Demo circle | One tap, no sign-up. A fictional circle with 18 notes over the last 3 days. It is single-user and cannot invite anyone. |
| F6 | Source chip, consent and Private mode | Every result shows where it was made: "On this device", "Google Cloud, names hidden", "No AI" or "Demo data". Before any cloud call, a consent sheet shows the exact redacted text. "Private only" mode never uses the cloud. |
| F7 | Red-flag banner | Emergency phrases (for example "chest pain", "can't breathe", "fainted") raise a banner with emergency numbers (Pakistan 1122 / 115, US 911, UK 999). No AI is involved. The note is still saved. |
| F8 | On-device status card | Shows whether this browser can run Gemini Nano, and offers a download when the model is downloadable. |
| F9 | Weekly digest | A summary of the week, repeated patterns, and neutral questions to ask the doctor. |
| F11 | Privacy Ledger | A list, kept only on this device, of every cloud request: time, feature, characters sent, items hidden, model. It never stores note text. |

**Not built.** These were cut on 28 Nov 2026 to finish on time ([docs/RESCUE_PLAN.md](docs/RESCUE_PLAN.md)):
the Android app, medicine label scan (F10), account upgrade and delete (F12), the on-device
benchmark page (F13) and Google sign-in. CareRelay is not an installable app yet: there is no web app
manifest or service worker.

## How the hybrid AI works

All AI goes through one router, the Gatekeeper, in [web/src/ai/router.ts](web/src/ai/router.ts). It
calls Firebase AI Logic in [web/src/ai/model-port.ts](web/src/ai/model-port.ts).

```
note typed by the user (raw text)
  |
  +--> red-flag check on the raw text (local rules, no AI, always runs)
  |
  v
Is Gemini Nano available in this Chrome?  (LanguageModel.availability() == "available")
  |
  +-- yes --> Firebase AI Logic, ONLY_ON_DEVICE, raw text --> result stays on the device
  |            chip: "On this device"
  |
  +-- no, or the on-device call failed
        |
        +-- Private only mode --> plain note, nothing is sent          chip: "No AI"
        |
        +-- Smart mode
              |
              v
            Redaction Shield on the device: names, phone numbers, emails, IDs, cards,
            dates of birth and the user's private words become [PERSON_1], [PHONE_1], ...
              |   (if the shield cannot run safely, it blocks: nothing is sent)
              v
            Consent sheet shows the exact redacted text
              |   "Save as plain note" / "Cancel" --> nothing is sent
              v   "Send with names hidden"
            Firebase AI Logic, ONLY_IN_CLOUD, with App Check --> Gemini Developer API
              |
              v
            placeholders restored to real names on the device
            one Privacy Ledger row (counts only)                       chip: "Google Cloud, names hidden"

Any failure on any path --> deterministic result labelled "Made without AI" (or a plain note).
```

| Feature | First choice | Then | Last resort |
|---|---|---|---|
| F1 organize a note | On device (raw text) | Smart mode: cloud with names hidden, after consent | Plain note, "No AI" |
| F3 handoff | On device | Smart mode: cloud with names hidden, after consent | Rule-based handoff, "Made without AI" |
| F9 digest, Smart mode and online | Cloud with names hidden, after consent | On device, last 48 hours only, marked "Partial" | Rule-based counts, "Made without AI" |
| F9 digest, Private mode or offline | On device, last 48 hours only, marked "Partial" | - | Rule-based counts, "Made without AI" |

Details that matter:

- The router uses only the `ONLY_ON_DEVICE` and `ONLY_IN_CLOUD` modes, never the `PREFER_*` modes.
  So the SDK can never fall back to the cloud with unredacted text on its own.
- The source chip comes from the SDK's `response.inferenceSource`, not from a guess.
- Cloud models come from Remote Config: `cr_model_fast` and `cr_model_smart`. Both default to
  `gemini-3.5-flash-lite`. The app accepts only Gemini text model names; anything else falls back to
  the built-in default. The digest tries `cr_model_smart` first and, if that call fails, sends the
  same redacted text once to `cr_model_fast`.
- Why flash-lite for the digest too: on 29 Nov 2026, on the development project, `gemini-3.8-flash`
  ran past the 30-second cloud timeout, and its free tier allows only 20 requests a day per project.
- Cloud requests time out after 30 seconds. Invalid JSON gets exactly one retry.
- Model output is validated against the schemas in [shared/schemas](shared/schemas), clipped to the
  Firestore limits, and rendered as plain text only.

**Honest status of the on-device path.** The on-device (Gemini Nano) path is implemented and
unit-tested with a fake model and a fake `LanguageModel` global. On 29 Nov 2026, on the live site, the owner's Chrome 158 (Windows laptop) reported Gemini Nano `available`, and two real notes were organized on the device (chip **On this device**, no cloud request, Privacy Ledger empty): the first took about a minute while the model loaded, the next 15 seconds. A longer real-user test that evening (seven on-device requests) was slower: most notes took about a minute (45 seconds to about 2.5 minutes), an on-device handoff about 82 seconds and a partial on-device digest 46 to 89 seconds. Since 30 Nov the app says "This can take a minute or two" next to the spinner, the emergency banner appears at once, and the note still saves if you leave the screen. Earlier that day the same Chrome still sent notes to the cloud. Real cloud calls were
verified on the development project and on the live site on 29 Nov 2026 (`source=cloud`,
`gemini-3.5-flash-lite`, 3 to 5 seconds per note).

## Privacy in short

- When Gemini Nano runs in Chrome, the note text does not leave the device for AI.
- Before any cloud call, names of circle members, the cared-for person's alias, phone numbers,
  emails, IDs, card numbers, dates of birth and your private words are replaced with placeholders.
  You see the exact text first. The placeholder-to-name map stays in memory on the device.
- "Private only" mode never uses the cloud.
- The cloud uses the free tier of the Gemini Developer API. On the free tier, Google may use what is
  sent to improve its products, and people may review it. CareRelay hides names and numbers before
  sending. Please avoid typing real identifying details.
- Organized notes are stored in Firestore so your circle can see them. Only circle members can read
  them (enforced by Firestore security rules).
- AI settings, private words and the Privacy Ledger are stored only in this browser.

Full details: [docs/PRIVACY.md](docs/PRIVACY.md). Security: [docs/SECURITY.md](docs/SECURITY.md).

## Architecture

```
web/        React 19 + Vite 8 + TypeScript 6 + Tailwind 4 web app
  src/ai/       Gatekeeper router, model port (Firebase AI Logic + dev fake), on-device status,
                Redaction Shield, red flags, validation, compaction, fallbacks, ledger, settings
  src/data/     Firestore reads and writes, exactly as docs/CLIENT_WRITE_CONTRACT.md
  src/ui/       screens (Onboarding, Join, Log, Timeline, Handoff, Digest, More) and components
  src/firebase.ts   Firebase init: main app (Auth -> Firestore -> Remote Config); AI app (App Check -> AI, lazy)
shared/     platform-neutral contract: prompts, JSON schemas, redaction rules, red-flag phrases,
            demo seed, Remote Config defaults, design tokens, test vectors and their tests
firebase/   firestore.rules, indexes, Remote Config template, firebase.json (Hosting headers,
            emulators) and the Firestore rules tests
scripts/    check-forbidden.mjs (bans HTML sinks and eval), check-shared.mjs, gen-tokens.mjs
.github/    CI workflow: shared tests, web typecheck/lint/test/build, rules tests, gitleaks, CodeQL
```

Firebase products used:

| Product | Use |
|---|---|
| Firebase AI Logic (Gemini Developer API backend) | Hybrid inference: Gemini Nano in Chrome on device, Gemini in the cloud |
| App Check (reCAPTCHA Enterprise on the web) | Every AI request carries an App Check token |
| Authentication (anonymous) | No sign-up; each browser gets an anonymous account |
| Cloud Firestore + security rules | Circles, members, invites, entries, handoffs, digests; offline cache |
| Remote Config | Model names, prompts and token limits, with the same defaults built in |
| Hosting | Serves the judges' site at https://carerelay-hybrid-38729.web.app |

The JavaScript loaded before the first screen is about 75 KB gzip (74.6 KB measured on 28 Nov 2026).
The Firebase SDK loads after the first render.

## Run it locally (emulators and the fake model)

This mode needs no Firebase project, no account and no network access to Google. It uses the offline
project `demo-carerelay`, the local Auth and Firestore emulators, and a clearly labelled fake AI model
(`FakeModelPort`) that never calls a real model.

**Prerequisites**

- Node.js 24 or later
- Java 21 (for the Firestore emulator; CI uses Temurin 21)
- Firebase CLI 15.37.0: `npm install -g firebase-tools@15.37.0`
- Git

**PowerShell users:** PowerShell may block the `.ps1` shims. Use `firebase.cmd`, `npm.cmd` and
`npx.cmd` instead of `firebase`, `npm` and `npx`. On macOS and Linux, drop the `.cmd`.

**Steps**

1. Clone and install the web app:

   ```powershell
   git clone https://github.com/kinzhalmig31foxhound-oss/carerelay.git carerelay
   cd carerelay/web
   npm.cmd ci
   cd ..
   ```

2. Terminal 1, at the repo root, start the emulators:

   ```powershell
   firebase.cmd emulators:start --only auth,firestore --project demo-carerelay --config firebase/firebase.json
   ```

   Auth runs on port 9099, Firestore on 8080, and the Emulator UI on http://localhost:4000.

3. Terminal 2, start the web app in emulator mode:

   ```powershell
   cd web
   npx.cmd vite --mode emulator --port 5173 --strictPort
   ```

   `--mode emulator` loads `web/.env.emulator` (`VITE_USE_EMULATORS=1`). These two commands are the
   `emulators` and `web-emulator` entries in [.claude/launch.json](.claude/launch.json).

4. Open http://localhost:5173 and click **Try the demo circle**.

What emulator mode does:

- App Check is skipped and Remote Config is not fetched. The built-in defaults are used.
- Every AI answer comes from `FakeModelPort` in `web/src/ai/model-port.ts`. It is deterministic and
  has no network access. Results are useful for clicking through the flow, not for judging AI
  quality.
- The consent sheet, Redaction Shield, source chip, red-flag banner and ledger all behave as in
  production.

## Run the tests

Latest recorded local results: web unit and component tests **1162 passed**, web emulator tests
**22 passed**, shared contract tests **363 passed**, Firestore rules tests **618 passed**. CI
(`.github/workflows/ci.yml`) runs the same suites, but only after the repo is pushed, so it has not
run yet. Details: [docs/TESTING.md](docs/TESTING.md).

```powershell
# Shared contract tests (prompts, schemas, redaction and red-flag vectors, contrast)
cd shared; npm.cmd ci; npx.cmd vitest run; cd ..

# Web: types, lint, unit and component tests, production build
cd web; npx.cmd tsc --noEmit; npx.cmd eslint .; npx.cmd vitest run; npm.cmd run build; cd ..

# Web emulator tests (Firebase init and the data layer on the emulators)
cd firebase; firebase.cmd emulators:exec --only firestore,auth --project demo-carerelay "cd ../web && npm run test:emu"; cd ..

# Firestore rules tests (emulator only, offline project demo-carerelay)
cd firebase; npm.cmd ci; npm.cmd run test:rules:emu; cd ..

# Repo checks: forbidden HTML sinks, its self-test, shared consistency, Remote Config template
node scripts/check-forbidden.mjs
node --test scripts/check-forbidden.test.mjs
node scripts/check-shared.mjs
cd firebase; node tests/check-config.mjs; cd ..
```

Without running emulators, the emulator test files are skipped inside `npx vitest run`.

## Use your own Firebase project

This is a summary. The full click-list, with screen names and stop rules, is in
[docs/OWNER_CONSOLE_STEPS.md](docs/OWNER_CONSOLE_STEPS.md).

**Stop rule:** if any screen asks for billing, a card, Blaze or an upgrade, stop. CareRelay is built
to run on the free Spark plan.

1. Create a Firebase project. It starts on the Spark plan. Leave Analytics off.
2. Register a web app.
3. **AI Logic:** choose the **Gemini Developer API** provider. Do not choose the Vertex AI provider.
4. **Firestore:** create the database in production mode. The location cannot be changed later.
5. **Authentication:** enable **Anonymous**. It is the only provider the app uses.
6. **App Check:** create a score-based reCAPTCHA Enterprise website key for your hosting domains and
   register it for the web app. Never add `localhost` to that key; use a separate development
   project and key for local work.
7. Put your web app's public config into `web/src/firebase-config.ts` (the `dev` or `prod` entry).
   Copy `web/.env.example` to `web/.env.local` and set `VITE_RECAPTCHA_KEY` to your site key.
   The judges' build uses `web/.env.release` instead (`npm run build:release` in `web/`): prod
   project, its public reCAPTCHA site key and the site URL for share previews.
8. Deploy the rules and indexes from `firebase/`:

   ```powershell
   firebase.cmd deploy --only firestore:rules,firestore:indexes --project <your-project-id>
   ```

   `firebase/.firebaserc` points `default` at the offline `demo-carerelay` project on purpose, so a
   stray deploy cannot reach a real project. Always pass `--project`.

   To publish the site itself (the judges' build), from the repo root:

   ```powershell
   npm.cmd --prefix web run build:release
   node scripts/stage-hosting.mjs
   cd firebase; firebase.cmd deploy --only hosting --project <your-project-id>
   ```

   `stage-hosting.mjs` copies `web/dist` into `firebase/hosting-public` and refuses any build that
   is not a prod release build.
9. Start the dev server without emulator mode (`npx.cmd vite --port 5174 --strictPort` in `web/`).
   The App Check SDK prints a debug token in the browser DevTools console. Register it in the
   console under App Check, Manage debug tokens. **A debug token is a secret: never paste it into a
   file, a commit, a screenshot or a chat.**
10. Recommended: restrict the browser API key and lower the AI Logic per-user rate limit
    (OWNER_CONSOLE_STEPS.md Part C).

Publishing `firebase/remoteconfig.template.json` is optional: the app ships the same values.

## Cost: free tier only

CareRelay uses only free services. Nothing in this repo needs a billing account.

- **Firebase Spark plan.** When a Spark product reaches its no-cost quota, it stops working until the
  quota resets. It is not billed. Linking a billing account (including a free trial) moves the
  project to Blaze, so do not do it.
- **Gemini Developer API free tier** through Firebase AI Logic. `gemini-3.5-flash-lite` is listed as
  "billing not required" (Firebase AI Logic models page, checked 28 Nov 2026). Free-tier limits read
  on the development project: 15 requests per minute and 500 requests per day, per project. When the
  quota runs out, cloud calls fail and CareRelay falls back to plain notes and "Made without AI"
  results.
- **Free-tier data use.** On the free tier, Google may use what is sent to improve its products, and
  people may review it. CareRelay hides names and numbers before sending, but please do not type real
  identifying details.
- **App Check with reCAPTCHA Enterprise.** Keys in projects without billing get the free Essentials
  tier (10,000 assessments per month per organization). Beyond that, requests fail; there is no
  charge.
- **GitHub Actions and CodeQL** are free for public repositories.

## Disclaimer

CareRelay is a hackathon prototype. It is not a medical device and does not give medical advice. AI
can make mistakes. The red-flag banner is a simple phrase check and can miss emergencies or raise
false alarms. Always check medicines and symptoms with a clinician or pharmacist.

## Licence and credits

Apache License 2.0. See [LICENSE](LICENSE).

Third-party code: React (MIT), React Router (MIT), Firebase JavaScript SDK (Apache-2.0), Lucide icons
(ISC), Atkinson Hyperlegible font (SIL Open Font License 1.1).

Built with Firebase AI Logic and Gemini, with help from Claude Code.
