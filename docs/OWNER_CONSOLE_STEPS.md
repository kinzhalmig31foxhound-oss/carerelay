# Owner console steps — Human Checkpoint HC2

Prepared by the firebase-backend agent on 26 Nov 2026 from master guide 8.1, 8.6 and 8.7. Console paths were
checked against the official Firebase / Google Cloud docs on that day (sources at the end). Any path marked
**VERIFY** could not be confirmed word for word in the docs. If the screen looks different, stop and tell the
Manager what you see. Do not guess.

> **STOP RULE (applies to every step):** **STOP if any screen asks for billing, a card, Blaze or upgrade.**
> That includes "Upgrade project", "Link a billing account", "Start free trial", "Add payment method",
> "Pay as you go", "Activate full account" and any card form. Click **Cancel** or close the tab, do nothing else,
> and tell the Manager the exact screen and wording. CareRelay must stay on the free **Spark** plan, with
> no billing account and no card. A free-tier quota running out is fine. Paying is never fine.

Other rules for the whole session:

- You do every sign-in yourself. Never type a password, debug token or API key into the Claude chat.
- **Debug tokens are secrets.** Copy them only from DevTools or Logcat straight into the Firebase console.
  Never paste them into chat, a file, a screenshot or a commit.
- **Never copy the "Gemini Developer API key (auto created by Firebase)"** anywhere. Leave it alone.
- The web config object, `google-services.json` and the reCAPTCHA **site key** are public values (the
  Firebase docs say config is OK in code). You may save them into the repo files named below.
- Use Chrome on the Windows PC, signed in to your own Google account. Times below are PKT.
- In these steps, `PROJECT` means your final project ID (for example `carerelay-hybrid`).

---

## Part A — Project setup (guide 8.1)

### A1. Create the project (8.1 step 1)

1. Open https://console.firebase.google.com and sign in.
2. Click **Create a project** (older wording: **Add project**). **VERIFY** the button wording.
3. Name: `carerelay-hybrid`. Under the name, the console shows the project ID it will use.
   - **Verify:** write down the exact project ID. If `carerelay-hybrid` is taken, the console suggests a
     suffix such as `carerelay-hybrid-1a2b3`. Accept it and give the final ID to the Manager. It goes into
     `docs/DECISIONS.md` and `firebase/.firebaserc`.
4. If there is a terms checkbox, read it and tick it. Click **Continue**.
5. Google Analytics screen: **turn Analytics off**. AI Logic does not need it (confirmed in the AI Logic
   get-started doc). Leave any other optional extras off. Click **Create project** / **Continue**.
6. **STOP if any screen asks for billing, a card, Blaze or upgrade.** A new project should be created on
   Spark without asking.
7. **Verify:** the project opens. The plan name in the console (usually at the bottom of the left menu, **VERIFY**)
   reads **Spark** / "No-cost". If it says Blaze, stop and tell the Manager.

### A2. Optional second project for development (8.1 step 2)

1. Recommended, but optional: repeat A1 with the name `carerelay-dev`. Attack tests (guide 14.2) then run
   against the dev project and never touch the judges' project.
2. If you want only one project, say so to the Manager. Destructive tests then run only on the local
   emulators. (They already do: the rules tests use the offline `demo-carerelay` project.)
3. **Verify:** the second project is also on **Spark**. **STOP if any screen asks for billing, a card, Blaze or upgrade.**

### A3. Register the apps (8.1 step 3)

1. In the project, open **Project Overview** (top of the left menu). Click the **Web** icon (`</>`) under
   "Get started by adding Firebase to your app", or open **Project settings > General > Your apps > Add app**.
   **VERIFY** the exact wording.
2. Web app nickname: `CareRelay Web`. **Leave "Also set up Firebase Hosting" unticked.** Click **Register app**.
   - **Verify:** a code box with `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ... }` appears.
     You can copy it now or later (A9). Click **Continue to console**.
3. Add the Android app: **Add app > Android**.
   - Package name: `app.carerelay.android` (exact, lower case, case-sensitive).
   - App nickname: `CareRelay Android`.
   - Debug signing certificate SHA-1: the Manager gives you this from `gradlew.bat signingReport` once the
     Android project exists (Phase 3). If it is not ready yet, leave it empty and add it later under
     **Project settings > General > Your apps > CareRelay Android > Add fingerprint**.
   - Click **Register app**. Download `google-services.json` when offered (or later in A9). Click through
     the remaining "Add SDK" screens with **Next / Continue to console**. The agents do the code.
4. **Do not add an Apple app.** iOS is not built (guide 7.3).
5. **Verify:** **Project settings > General > Your apps** lists exactly two apps: one Web and one Android
   (`app.carerelay.android`).

### A4. AI Logic with the Gemini Developer API (8.1 step 4)

1. In the left menu open **AI Services > AI Logic**. (The guide says "Build > AI Logic". The current doc says
   **AI Services > AI Logic**.) Click **Get started**.
2. When asked for the **Gemini API provider**, choose **Gemini Developer API**. The doc describes this as
   "get started quickly at no cost".
   - **Never choose "Agent Platform Gemini API" / "Vertex AI Gemini API".** Those need billing.
3. Continue through the workflow. It turns on the required APIs and **automatically enforces App Check for
   AI Logic** (doc-confirmed). If the workflow asks you to register an app, pick the apps from A3.
4. **STOP if any screen asks for billing, a card, Blaze or upgrade.**
5. **Verify:** the AI Logic page shows the provider **Gemini Developer API** as set up. Do not open, copy or
   reveal any API key it mentions. The auto-created "Gemini Developer API key" must never leave the console.

### A5. Firestore database (8.1 step 5)

1. In the left menu open **Databases & Storage > Firestore** (guide wording: "Build > Firestore Database"; current
   doc wording: **Databases & Storage > Firestore**). Click **Create database**.
2. If asked for an edition, choose **Standard edition**. **VERIFY:** the official quickstart does not show
   an edition step, so it may not appear.
3. Location: choose `nam5` (United States multi-region) or `eur3` (Europe multi-region), as in guide 8.1.
   **The location cannot be changed later.** Tell the Manager which one you picked so it can be logged.
   **STOP if any location option says it needs billing.**
4. Starting mode: choose **Start in production mode** (denies all client reads and writes). Do **not** pick
   test mode. The real rules are deployed from the repo later, and only after you give a deploy command.
5. Click **Create**.
6. **Verify:** the Firestore **Data** tab is empty, and the **Rules** tab shows a deny-all rule
   (`allow read, write: if false;`).

### A6. Authentication (8.1 step 6)

1. In the left menu open **Security > Authentication** (the guide says Build; the current doc says **Security**).
   Click **Get started** if it is shown.
2. **Sign-in method** tab. Enable each of these and click **Save** after each one:
   - **Anonymous**. **VERIFY:** the name in the provider list.
   - **Email/Password** (doc-confirmed). Leave "Email link (passwordless sign-in)" **off**.
   - **Google** (web only). It asks for a project support email: pick your own address from the list. Do not
     type anything else.
   - Do **not** enable Phone. It is not available on Spark (guide 7.6).
3. **Settings** tab > **User actions**: **Verify** that **Email enumeration protection** is **on**.
   (The doc says it is on by default for projects created after 15 Sep 2023.) If it is off, turn it on and save.
4. **Settings** tab > **Authorized domains** (**VERIFY** the location):
   - Judges' project: keep `PROJECT.web.app` and `PROJECT.firebaseapp.com`. Remove `localhost` only if
     you made the separate dev project in A2. If you have one project, keep `localhost` for now and ask
     the Manager.
   - Dev project: keep `localhost`.
5. **Verify:** the Sign-in method list shows Anonymous, Email/Password and Google as **Enabled**.

### A7. Remote Config (8.1 step 7) — no clicks for you now

The template is ready in `firebase/remoteconfig.template.json`. An agent publishes it with the Firebase CLI
**only after you explicitly tell it to in chat**, because publishing counts as a deploy. Nothing to click today.
(Optional check: open **Remote Config** in the console and confirm it is empty. **VERIFY** the menu group.)

### A8. App Check — see Part B (8.1 step 8)

### A9. Download the config (8.1 step 9)

1. **Project settings** (gear icon) > **General** > **Your apps**.
2. **CareRelay Web** > **SDK setup and configuration** > **Config**. Copy the `firebaseConfig` object.
   The web-frontend agent tells you where it goes (`web/src/firebase-config.ts`). This is public config, not a secret.
3. **CareRelay Android** > download **google-services.json**. Save it as `android/app/google-services.json`.
   Public config, OK in the repo (guide 8.1 step 9). The API key restrictions in Part C still apply.
4. **Verify:** the `projectId` in both files equals the project ID you wrote down in A1.

---

## Part B — App Check (guide 8.6)

Background: the docs say App Check has been enforced automatically for AI Logic since 2 Nov 2026. So the app
only gets AI answers when it sends a valid App Check token: a **debug token** on your PC or phone, or a
**reCAPTCHA Enterprise** token on the hosted site.

### B1. Web debug token (localhost development)

Do this when the Manager says the web app runs locally (after task P1-W2).

1. The Manager starts the web app on `http://localhost:5173`. Open it in Chrome and press **F12** > **Console**.
2. Look for a line like `AppCheck debug token: "123a4567-b89c-..."` (doc wording). Select **only the
   token** inside the quotes and copy it. **Do not paste it into chat or any file.**
3. Firebase console > **Security > App Check** > **Apps** tab > find **CareRelay Web** > three-dot
   overflow menu (**⋮**) > **Manage debug tokens** > **Add debug token**. Give it a name such as
   `owner-pc-chrome`, paste the token as the value, and click **Save** / **Done**.
4. **Verify:** the token is listed under the name you chose. Reload the app. The Manager confirms that AI calls
   no longer fail with an App Check error.
5. If a token ever leaks (for example a screenshot), delete it right away in **Manage debug tokens** (doc instruction).

### B2. Web production key: reCAPTCHA Enterprise, score-based

1. Open https://console.cloud.google.com. In the project picker at the top, choose **your Firebase project**
   (same project ID as A1).
2. Open the reCAPTCHA page. The current Firebase doc calls it the **"Fraud Defense"** page in the Google
   Cloud console. The guide says "Security > reCAPTCHA". Use the search bar and type **reCAPTCHA** if needed.
   **VERIFY** the menu name.
3. If prompted, **enable the reCAPTCHA Enterprise API**.
   **STOP if any screen asks for billing, a card, Blaze or upgrade.** This is the guide's "day-1 check". If
   enabling the API asks for billing, cancel and tell the Manager. The web then falls back to the documented
   plan in guide 8.6, and nothing else is changed.
4. **Create key**:
   - Display name: `CareRelay Web`.
   - Platform / key type: **Website** (Web).
   - Domains: `PROJECT.web.app` and `PROJECT.firebaseapp.com`. **Never add `localhost`** (doc and guide).
   - **Leave "Use checkbox challenge" unticked.** App Check needs a score-based key.
   - Click **Create key**.
5. **Verify:** the key shows type Website, the two domains and no checkbox challenge. Copy the **key ID
   (site key)**. It is public, because it ships in the web code, so you may give it to the Manager.
6. Firebase console > **Security > App Check** > **Apps** tab > **CareRelay Web** > choose provider
   **reCAPTCHA Enterprise** > paste the site key > leave the token TTL at the default (1 hour) > **Save**.
7. **Verify:** CareRelay Web shows **reCAPTCHA Enterprise** as registered.
   **STOP if any screen asks for billing, a card, Blaze or upgrade.**
   (The doc says Spark projects get 4 score levels and charges apply only above the no-cost quota, which on
   Spark means requests fail instead of being billed.)

### B3. Android debug token

Do this when the Manager has installed the debug APK on the test phone over USB (Phase 3).

1. With the phone connected and the app opened once, the Manager shows you Logcat. Use the Android Studio
   **Logcat** window filtered by `DebugAppCheckProvider`, or in a terminal run
   `adb logcat -s DebugAppCheckProvider`. Find the line
   `Enter this debug secret into the allow list in the Firebase Console for your project: <token>` (doc wording).
2. Copy **only the token**. **Do not paste it into chat or any file.**
3. Firebase console > **Security > App Check** > **Apps** > **CareRelay Android** > **⋮** > **Manage debug tokens** >
   **Add debug token** > name `owner-phone` > paste > **Save**.
4. **Verify:** the token is listed. The Manager confirms that AI calls from the phone work.
5. **Never use Play Integrity.** It needs a paid Google Play Console account (guide 8.6).
6. Android reCAPTCHA Enterprise provider: the AI Logic App Check doc (26 Nov 2026) lists **reCAPTCHA
   Enterprise as a supported Android provider**. Its doc asks for an **Android**-type key with the package
   name `app.carerelay.android`. Create it only if the Manager asks, using the same Fraud Defense / reCAPTCHA
   page as B2 with key type **Android**. **STOP if any screen asks for billing, a card, Blaze or upgrade.**

### B4. Firestore App Check enforcement — later, not at HC2

**Security > App Check > APIs** tab: **Firebase AI Logic** should already show **Enforced** (automatic).
**Do not enforce Cloud Firestore yet.** The Manager asks for that later, once both apps send valid tokens
(first check the "verified requests" metric). **VERIFY** the tab name.

---

## Part C — API keys and the AI rate limit (guide 8.7)

### C1. Restrict the Firebase API keys

1. Google Cloud console (project picker = your project) > **APIs & Services > Credentials** (doc-confirmed path).
2. Under **API keys** you will see keys auto-created by Firebase, for example "Browser key (auto created by
   Firebase)" and "Android key (auto created by Firebase)" (**VERIFY** the names). You will also see
   **"Gemini Developer API key (auto created by Firebase)"**: **do not open, copy or change that one.**
3. Open the **Browser** (web) key:
   - **Application restrictions:** **Websites** (HTTP referrers). Add `https://PROJECT.web.app/*` and
     `https://PROJECT.firebaseapp.com/*`. Add `http://localhost:5173/*` **only on the dev project** (A2).
     If you have one project, ask the Manager before saving.
   - **API restrictions:** **Restrict key**, then select only these APIs. Display names may differ, so
     **VERIFY** each one by the `*.googleapis.com` ID shown next to it:
     - `firebase.googleapis.com`, `logging.googleapis.com` (all Firebase products)
     - `firestore.googleapis.com`, `datastore.googleapis.com` (Cloud Firestore)
     - `identitytoolkit.googleapis.com`, `securetoken.googleapis.com` (Authentication)
     - `firebaseremoteconfig.googleapis.com`, `firebaseremoteconfigrealtime.googleapis.com` (Remote Config)
     - `firebaseinstallations.googleapis.com` (Installations, used by Remote Config)
     - `firebaseappcheck.googleapis.com` (App Check)
     - `firebasevertexai.googleapis.com` (**Firebase AI Logic API**, which must be on the list)
     - If reCAPTCHA (B2) does not work after saving, tell the Manager. Do not add APIs on your own.
   - **Never add "Generative Language API"** (`generativelanguage.googleapis.com`) to this key.
   - Click **Save**.
4. Open the **Android** key:
   - **Application restrictions:** **Android apps**. Add package `app.carerelay.android` with the debug SHA-1
     (and later the release SHA-1, both from the Manager).
   - **API restrictions:** same list as the web key, again **without** the Generative Language API. **Save**.
5. **Verify:** the Credentials list shows a restriction icon / "Restricted" for both keys. The Gemini Developer
   API key is unchanged. The Manager then checks that the web app still signs in and loads. Key changes can
   take a few minutes to apply.

### C2. Lower the AI Logic per-user rate limit from 100 to 20 requests per minute

The path below is from the official AI Logic quotas doc (26 Nov 2026). It differs from the guide's wording
("Cloud console > Firebase AI Logic API > Quotas").

1. Google Cloud console (project picker = your project). In the search bar type **Firebase AI Logic API**
   and open its API page.
2. Click **Manage**. Lower on the page, click the **Quotas & System Limits** tab.
3. Filter the table to the quota **"Generate content requests"** per user, per region, per minute.
   The doc says the default is **100 RPM per user**. There may be one row per region (filter example in the doc:
   `Dimension:region:asia`).
4. Tick the row's checkbox. At the end of the row open the **⋮** options menu > **Edit quota**.
5. In **New value** enter `20`. Fill any other required field (reason: "lower per-user abuse limit for a free
   hackathon prototype"), click **Done**, then **Submit request**.
6. Repeat for every region row of that quota that exists. **VERIFY** how many rows appear, and tell the Manager.
7. **STOP if any screen asks for billing, a card, Blaze or upgrade.** Lowering a limit should never need billing.
8. **Verify:** the quota value column shows **20**. The Manager logs the exact path you used in `docs/DECISIONS.md`
   (it closes the 8.7 VERIFY item).

---

## Hand back to the Manager (say these in chat; no secrets)

1. Final project ID(s) (A1, A2).
2. Firestore location chosen (A5).
3. "Web and Android apps registered; config files saved" (A3, A9).
4. "AI Logic set up with Gemini Developer API" (A4).
5. "Auth providers enabled; enumeration protection on" (A6).
6. Which debug tokens you registered, **by name only** (B1, B3).
7. The reCAPTCHA site key (public) and whether enabling the API asked for billing (B2).
8. "API keys restricted" plus the per-user quota value and number of region rows (C1, C2).
9. Any screen that asked for billing or looked different from this list.

## Sources checked (26 Nov 2026)

- AI Logic set-up and provider choice: https://firebase.google.com/docs/ai-logic/get-started
- AI Logic per-user rate limit: https://firebase.google.com/docs/ai-logic/quotas
- AI Logic production checklist (key allowlist, App Check): https://firebase.google.com/docs/ai-logic/production-checklist
- AI Logic App Check providers (Android reCAPTCHA Enterprise listed): https://firebase.google.com/docs/ai-logic/app-check
- Web reCAPTCHA Enterprise provider: https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider
- Android reCAPTCHA Enterprise provider: https://firebase.google.com/docs/app-check/android/recaptcha-enterprise-provider
- Web debug provider: https://firebase.google.com/docs/app-check/web/debug-provider
- Android debug provider: https://firebase.google.com/docs/app-check/android/debug-provider
- API keys and per-product API list: https://firebase.google.com/docs/projects/api-keys
- Firestore create database: https://firebase.google.com/docs/firestore/quickstart
- Email/password and enumeration protection: https://firebase.google.com/docs/auth/web/password-auth
