# CareRelay video shot list (v2: laptop on the device, phone in the cloud)

What to capture for each scene of [DEMO_SCRIPT.md](DEMO_SCRIPT.md). Narration and captions are in
that file, [captions.srt](captions.srt) and [video-transcript.txt](video-transcript.txt). All rules
there apply (fictional demo data, no music, no staged results, free tools only).

## Setup

- **Laptop:** your normal Chrome (Gemini Nano is installed there), window maximized, zoom 110%,
  bookmarks bar hidden. Record only the page area with Windows Snipping Tool > Record.
- **Phone:** Chrome (Android) or Safari (iPhone), the built-in screen recorder, portrait.
- Do the "Before you press record" list in DEMO_SCRIPT.md on both devices first (delete old demo,
  warm up Gemini Nano on the laptop, set Smart + Ask every time, clear the phone's ledger).
- Record each shot as its own clip; join them in Clipchamp (free). Put the phone clips in the middle
  of a 16:9 frame on the site background colour (#F3F6FA). Export 1080p MP4.

## Shots

| Time | Shot | What to capture |
|---|---|---|
| 0:00-0:10 | 1. Welcome hero (laptop) | Load the site, mouse away, let the hero photo settle and the cards drift for about 8 s. Add the title "CareRelay" and the source line in Clipchamp. |
| 0:10-0:22 | 2. Start the demo (laptop) | Click **Try the demo circle**; hold on the Log while the notes appear. |
| 0:22-0:52 | 3. On-device note (laptop) | Type note 1 at normal speed, **Save note**, show "Organizing on this device..." for 2 s, cut, then the new entry with **On this device**. Click the chip and hold on **Where was this made?** |
| 0:52-1:22 | 4. Cloud note with names hidden (phone) | Type note 1, **Save note**. Hold 3 s on the consent sheet so `[PERSON_...]`, `[PHONE_1]` and the hidden count are readable (zoom in during editing). Tap **Send with names hidden**, show the entry with **Google Cloud, names hidden**, tap the chip, show the exact text sent. |
| 1:22-1:42 | 5. Handoff (phone) | Handoff tab > **Make handoff** > accept. Hold on Since last shift / Watch for / To do. |
| 1:42-2:00 | 6. Weekly digest (phone) | Log > **Weekly digest** > **Make digest** > accept. Scroll slowly over summary, patterns, questions for the doctor. |
| 2:00-2:20 | 7. Private only + emergency (laptop) | More > AI privacy > **Private only**. Log, type note 2, **Save note**. Hold on the **Possible emergency** banner. |
| 2:20-2:36 | 8. Ledger and private AI card | Phone: More > **Privacy Ledger** rows. Laptop: More > **Private AI on this device** = **Ready**. |
| 2:36-2:48 | 9. End card | Site background colour, "CareRelay", the live URL, the repo URL, "Built with Firebase AI Logic, App Check, Firestore, Authentication and Remote Config. Free tiers only." |

## Checks before export

- Every name on screen is from the demo circle. No email, avatar, phone number or real account.
- Shot 3 really shows **On this device**; shot 4 really shows **Google Cloud, names hidden**.
- Total length under 3:00 (target 2:48). Cut waiting time; never speed up the UI.
- YouTube: Public; Subtitles > Add language English > Upload file > **Without timing** > choose
  `docs/video-transcript.txt` (YouTube lines it up with your voice). Or upload `captions.srt` with
  timing and fix any drift in YouTube Studio.
