# CareRelay design: "Mulberry & Marigold" (29 Nov 2026)

The owner asked for a premium look that does not read as template-made. This file records the
choices so later changes stay consistent. Tokens live in `shared/design-tokens.json` and are
generated into `web/src/styles/tokens.css` (`node scripts/gen-tokens.mjs`).

## Subject

A family shares the care of one older person. Notes pass from one carer to the next, day and
night. People read them on a phone, often tired, sometimes with weak eyesight.

## Colour

| Role | Light | Dark ("night shift") | Why |
|---|---|---|---|
| Paper (bg) | `#FBF9FC` | `#171119` | A faint mulberry tint, not cream, not grey |
| Ink | `#221726` | `#F4EEF5` | Aubergine ink instead of black |
| Mulberry (primary) | `#6B2D6F` | `#E3A8E6` | Purple is the colour of dementia awareness and of dignity in care |
| Marigold (highlight, decorative) | `#F0A030` | `#F7BE63` | Warmth; the "now" and the handoff moments |
| Amber text (accent) | `#8A5200` | `#F7BE63` | Follow-ups that need doing |
| Google Cloud (cloud) | `#285A9A` | `#9FC0F0` | Kept apart from mulberry, so "on this device" and "cloud" never look alike |

Every text and icon pair is checked by `shared/tests/contrast.test.ts` (4.5:1 text, 3:1 UI), light
and dark. `highlight` and `line` are decorative only.

## Type

One family: Atkinson Hyperlegible Next (Braille Institute, OFL), variable 200 to 800, self-hosted.
It was drawn for low vision, which fits the people who use this app. Hierarchy comes from weight
and tracking: display 760 at -0.035em, titles 740 at -0.025em, body 400 at 1.6 line height.

## Layout

- **The relay thread.** Notes are not boxed cards. They hang on one continuous line, each with a
  node in the colour of its first kind. The newest note's node glows once in marigold.
- **One container style.** Soft panels (`.cr-panel`, surface2, radius 24) hold controls. Results
  you can copy or share (handoff, digest) sit on raised paper with the one floating shadow.
- **Floating tab bar** on phones, a quiet rail on larger screens; the active tab's pill moves.
- No middle-dot meta strings and no all-caps labels.

## Motion

- One orchestrated moment: the welcome illustration draws the thread, the family appears on it,
  and one marigold care note travels from the first person to the last, once.
- Motion that answers a tap: sheets rise with a spring curve, a saved note rises onto the thread,
  buttons press to 0.98.
- `prefers-reduced-motion`: movement is replaced by short fades and the illustration shows its
  finished state.
