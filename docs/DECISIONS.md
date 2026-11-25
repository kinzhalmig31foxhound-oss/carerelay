# Decisions log

Format: date (PKT) · item · source · result. Items marked VERIFY in the master guide are logged here when checked.

| Date | Item | Source | Result |
|---|---|---|---|
| 26 Nov 2026 | Text copy of guide | `pdftotext -layout` (poppler, Git for Windows mingw64) | `docs/MASTER_GUIDE.txt`, 2,281 lines, all 46 pages incl. Appendix C. |
| 26 Nov 2026 | LICENSE | https://www.apache.org/licenses/LICENSE-2.0.txt | Full Apache-2.0 text, unmodified, 202 lines, sha256 `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30`. |
| 26 Nov 2026 | Default branch | Manager | `main` (matches release step R4 `git push -u origin main`). |
| 26 Nov 2026 | Devpost "Built with" tags (16.4) | Guide 7.3 (iOS not built) | Drop `apple-foundation-models`, `swift`, `swiftui` from the tag list; claiming them would be untrue. docs-writer to apply. |
| 26 Nov 2026 | Root copies of the PDFs | Manager | Git-ignored to avoid duplicates; canonical copy is `docs/MASTER_GUIDE.pdf`. |

## Open questions for the owner (decide before release, HC4)

1. `docs/MASTER_GUIDE.pdf/.txt` contain personal context (the owner's personal context). Rules forbid PII in the repo. Proposal: keep them out of the public push (git-ignore before HC5) or publish a redacted copy. **Owner decides.**

## VERIFY items still pending (first agent touching each must check and log here)

- Web: `systemInstruction` / `responseConstraint` placement in HybridParams typings (11.3); SDK on-device path uses `LanguageModel` (15.4); Chrome flag need (7.1).
- Cloud model IDs `gemini-3.5-flash-lite`, `gemini-3.8-flash` are current and billing-not-required (7.5).
- `@fontsource/atkinson-hyperlegible` package name (9.2).
- Android: nested list support in `@Generable` (6.3); PREVIEW_FAST → STABLE fallback error type (12); Firebase BoM / Compose BOM versions (7.2); exact Android version of the owner's Android phone (1.3); Android reCAPTCHA Enterprise App Check provider availability (8.6).
- Console path for AI Logic per-user rate limit (8.7).
