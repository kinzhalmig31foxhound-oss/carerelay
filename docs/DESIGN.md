# CareRelay design: "Sky & Navy" (v2.1, 29 Nov 2026)

**Update v2.1:** light only (dark mode switched off, `applyTheme('light')` in `main.tsx`), and the
welcome step is now a full welcome site: floating navbar with section links, light photo hero with
floating glass cards, a moving marquee, "How it works" photo cards, note kinds, privacy (with a
look at the real consent sheet), weekly digest, honest facts, questions and a final call. Motion:
scroll reveal (IntersectionObserver), marquee, gently floating cards, hero photo settle; all off
with reduced motion. No invented numbers or testimonials.

The owner chose this direction from reference shots of healthcare sites ("Healora" and similar):
calm sky and navy, a warm photo of real family care, glass cards, pill controls and serif headings.
It replaces v1 ("Mulberry & Marigold", same day). Tokens live in `shared/design-tokens.json` and are
generated into `web/src/styles/tokens.css` (`node scripts/gen-tokens.mjs`). Photo and font credits:
[CREDITS.md](CREDITS.md).

## Subject

A family shares the care of one older person. Notes pass from one carer to the next, day and
night. People read them on a phone, often tired, sometimes with weak eyesight.

## Colour

| Role | Light | Dark | Use |
|---|---|---|---|
| Mist (bg) | `#F3F6FA` | `#0A1324` | Page, with a soft sky haze at the top |
| Ink | `#0F1E3A` | `#EEF3FB` | Text |
| Navy (primary) | `#1D3A6B` | `#A9C3F5` | Buttons, active tab, links, "On this device" |
| Teal (cloud) | `#0E6F86` | `#7FD6E8` | "Google Cloud, names hidden" (kept apart from navy) |
| Amber (accent) | `#8A5200` | `#F7BE63` | Follow-ups |
| Sunlight (highlight) | `#F4B860` | `#F4B860` | Decorative only: the newest note's glow |

The welcome hero uses a fixed navy (`#0A1324`) veil over the photo in both themes, so its white text
keeps at least 4.5:1 contrast. Every token pair is checked by `shared/tests/contrast.test.ts`.

## Type

- **Instrument Serif** (OFL) for screen titles and the hero headline, the last word in italic.
  It has one weight, so titles are never fake-bolded.
- **Atkinson Hyperlegible Next** (OFL, variable) for everything people read: built for low vision.

## Layout

- **Welcome:** full-width photo hero (a daughter and her mother), navy veil, white pill navbar with
  the brand and "Join with a code", kind pills, serif headline, a white "Try the demo circle" pill,
  and a glass card with the relay thread, the family avatars and the privacy promise.
- **App:** floating white pill header, floating pill tab bar (active tab is a navy pill), glass
  cards (`.cr-glass`, `.cr-panel`) for the composer, controls and quick actions, a "Caring for"
  card with a small photo and the circle's avatars, notes on the relay thread (no boxed cards).
- No middle-dot meta strings and no all-caps labels.

## Motion

- One orchestrated moment: the relay thread in the hero card draws itself, the family appears, and
  one care note travels from the first person to the last, once.
- Motion that answers a tap: sheets rise with a spring curve, a saved note rises onto the thread,
  buttons press to 0.98.
- `prefers-reduced-motion`: short fades only; the hero shows its finished state.
