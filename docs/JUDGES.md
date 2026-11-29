# CareRelay: two-minute tour for judges

Live app: https://carerelay-hybrid-38729.web.app

No sign-up and no credentials. The app signs you in anonymously in the background. All demo data is
fictional. Use Chrome. A laptop shows the most; a phone works too.

CareRelay is not a medical device and does not give medical advice.

## Before you start: which AI path will you see?

CareRelay picks the AI path per browser:

- **Gemini Nano available** (some desktop Chrome installs): notes are organized on the device, with
  the raw text. The chip says **On this device**. Nothing is sent to the cloud for AI.
- **Gemini Nano not available** (most phones and many laptops): in Smart mode, CareRelay hides names
  and numbers, shows you the exact text, and only then asks cloud Gemini. The chip says
  **Google Cloud, names hidden**.

More > On-device AI tells you which case you are in. See "Chrome and Gemini Nano" at the end.

## The path (about two minutes)

| Step | Do this | What it proves |
|---|---|---|
| 1 | Open the live app. Click **Try the demo circle**. | Anonymous Firebase Auth and Firestore work with no sign-up. A fictional circle ("Demo -- Grandpa Joe (fictional)") is created with 18 notes from three fictional family members over the last 3 days. Demo entries carry a **Demo data** chip. |
| 2 | On **Log**, look at the chip next to the note box. It says where your next note will be organized: private AI on this device, cloud with names hidden, or no AI. | The router decides before you type, and tells you. |
| 3 | Type this note and save it: `Maya gave Grandpa Joe 2 BP tablets at 9. Call the clinic (555) 010-4477 if he feels dizzy.` | A free-text note becomes a structured care entry. |
| 4 | If the **Send with names hidden?** sheet opens (cloud path), read the text. Names and the phone number are replaced with placeholders such as `[PERSON_1]` and `[PHONE_1]`. The sheet also shows how many items were hidden and the free-tier data notice. Click **Send with names hidden**. | The Redaction Shield runs on the device, and you see exactly what will be sent before anything leaves. The first cloud use on a device always asks, even if you later choose "Always allow". |
| 5 | The new entry shows items (for example a medicine item and a to-do) with the real names back in place. Tap its chip (**Google Cloud, names hidden** or **On this device**). | The **Where was this made?** sheet shows the source and the model name. For cloud results it shows the exact redacted text that was sent. Placeholders were restored on the device. |
| 6 | Click **Make handoff** (on Log, or the Handoff tab). Keep **Since last handoff** and click **Make handoff**. Accept the consent sheet if it opens. | One tap writes a handoff with three parts: Since last shift, Watch for, To do. It is saved for the circle and can be copied or shared. |
| 7 | Open **Weekly digest** from Log. Keep **This week** and click **Make digest**. | The week is summarized with patterns and neutral questions for the doctor. **Copy questions** copies them. |
| 8 | Open **More > AI privacy**. Choose **Private only**. | The setting is stored only in this browser. Private only never uses the cloud. |
| 9 | Back on **Log**, save: `Grandpa Joe had chest pain after lunch`. | If this device cannot run Gemini Nano, the note is saved as a plain note with the **No AI** chip and no consent sheet appears: nothing was sent. The **Possible emergency** banner appears with emergency numbers (Pakistan 1122 / 115, US 911, UK 999). Its **I understand** button unlocks after 5 seconds. The banner is a fixed phrase check, not AI. |
| 10 | Open **More > Privacy Ledger**. | One row per cloud request from steps 4-7 (if they used the cloud): time, feature, characters sent, items hidden, model. No note text is stored. The ledger lives only in this browser. Nothing was added in step 9. |
| 11 | Open **More > On-device AI**. | The card shows the live status from Chrome: Ready, Not downloaded (with **Download private AI model**), Downloading, or Not supported. |
| 12 | Optional: switch back to **Smart** in More > AI privacy. Optional: **Delete circle** removes the demo circle and its fictional notes. | Settings and the demo are easy to undo. |

## If something fails

Every AI failure has a fallback, so a note is always saved:

- A note that AI cannot organize is saved as a plain note (**No AI**). A plain note keeps the whole
  text, split into short items, plus up to 4 to-dos found by a simple rule.
- A handoff or digest that AI cannot write is built by rules and starts with **Made without AI**.

The live app uses free tiers only. If the daily free Gemini quota for the project runs out, cloud
results stop for the rest of that day and you will see the fallbacks above. That is the expected
behaviour, not a crash.

## Chrome and Gemini Nano

- **What the app checks.** CareRelay looks for Chrome's built-in Prompt API (the `LanguageModel`
  global) and calls `LanguageModel.availability()`. The answer is one of `available`,
  `downloadable`, `downloading` or `unavailable`. You can run
  `await LanguageModel.availability()` in the DevTools console to see the same value.
- **Where it can work.** Chrome on desktop. Chrome on phones and other browsers do not expose this
  API, so they use the cloud path (Smart mode) or plain notes (Private only).
- **Hardware and version requirements.** These are set by Chrome, not by CareRelay. Check the current
  list at https://developer.chrome.com/docs/ai/get-started before trying.
- **Downloading the model.** More > On-device AI > **Download private AI model**. Chrome needs a tap
  to start the download. The app warns that the model is several GB and that the download can take
  a long time, so use Wi-Fi. During the download, Smart mode keeps using the cloud with names hidden.
- **When it is not available.** The card says "This device can't run private AI. CareRelay will use
  Google Cloud with names hidden, or plain notes in Private mode."

**Honest status.** The on-device path is implemented with Firebase AI Logic (`ONLY_ON_DEVICE`) and is
unit-tested with a fake model. On 29 Nov 2026, on the live site, the owner's Chrome 158 (Windows laptop) reported Gemini Nano `available`, and two real notes were organized on the device (chip **On this device**, no cloud request, Privacy Ledger empty): the first took about a minute while the model loaded, the next 15 seconds. A longer real-user test that evening (seven on-device requests) was slower: most notes took about a minute (45 seconds to about 2.5 minutes), an on-device handoff about 82 seconds and a partial on-device digest 46 to 89 seconds. Since 30 Nov the app says "This can take a minute or two" next to the spinner, the emergency banner appears at once, and the note still saves if you leave the screen. Earlier that day the same Chrome still sent notes to the cloud. The cloud path was verified with real calls on the
development project and on the live site on 29 Nov 2026.

## Where to look in the code

- Router (Gatekeeper): `web/src/ai/router.ts`
- Firebase AI Logic calls: `web/src/ai/model-port.ts`
- On-device status and download: `web/src/ai/ondevice.ts`
- Redaction Shield: `web/src/ai/redaction.ts` with rules in `shared/redaction/rules.json`
- Red-flag phrases and banner text: `shared/safety/red-flags.json`
- Firestore rules: `firebase/firestore.rules`
