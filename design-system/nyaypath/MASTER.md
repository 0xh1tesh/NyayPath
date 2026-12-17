# NyayPath design system

A person who has received a difficult letter should be able to check one number at a time, correct a misread date, then see what to do next. The paper itself is the visual anchor.

Derived from [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/b8120d26abb98dd435d8fdc47f780e44475b357b) on 17 December 2026. The legal aid search returned the Accessible & Ethical style, a navy and ochre palette and an English type pairing. We adapted it to a multilingual utility. The skill's typography search had no matching Hindi pairing, so the Indian script fonts below follow the NyayPath brief.

## Mobile flow

1. **Read a notice**. Language picker with native names, camera first, file and text alternatives, and a clearly labeled synthetic heater refund sample. Explain upload deletion before selection. Allow cancellation throughout.
2. **Check details**. Show one labeled source crop with its editable value, in reading order. Keep the amount and currency together. Separate purchase or incident, notice and receipt dates. Never fill one from another. Offer a full page zoom and manual entry when a crop is uncertain. Show day, named month and four-digit year.
3. **Review**. Give the notice's demand and any verified deadline separate labels. Present the first actionable step, then possible discrepancies, sources, reviewed judgments and a draft. Explain the reason for every warning with words and a Lucide symbol. Keep an explicit legal aid path visible even when no match exists.
4. **Briefcase**. A separate, clearly labeled synthetic day list. Each matter has a hearing date, a three-line order summary, source page, optionally a discrepancy and a language-specific client update. Do not imply a live eCourts connection.

## Color palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#1E3A8A` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#1E40AF` | `--color-secondary` |
| On Secondary | `#FFFFFF` | `--color-on-secondary` |
| Accent/CTA | `#B45309` | `--color-accent` |
| On Accent/CTA | `#FFFFFF` | `--color-on-accent` |
| Background | `#F8FAFC` | `--color-background` |
| Foreground | `#0F172A` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Card Foreground | `#0F172A` | `--color-card-foreground` |
| Muted | `#E9EEF5` | `--color-muted` |
| Muted Foreground | `#475569` | `--color-muted-foreground` |
| Border | `#CBD5E1` | `--color-border` |
| Destructive | `#DC2626` | `--color-destructive` |
| On Destructive | `#FFFFFF` | `--color-on-destructive` |
| Ring | `#1E3A8A` | `--color-ring` |

Use navy for primary actions, slate for body text and ochre for discrepancies on white. Reserve red for failed validation and destructive actions. The light border is decorative. Inputs use the muted foreground for their boundary and a 3px navy focus outline with a 3px gap. Never depend on color alone.

## Type and language

| Context | Family | Size and leading |
|---|---|---|
| English title | EB Garamond 600 | 32–40 px, 1.2 |
| Body and controls | Lato 400 or 700 | 18 px, 1.55 |
| Hindi, Telugu and Tamil | Noto Sans Devanagari, Noto Sans Telugu, Noto Sans Tamil | 18 px or larger, 1.65 |
| Sources and metadata | Same family as active language | 16 px, 1.5 |

Serve only needed Fontsource subsets from the build. Set lang on each change of script and preserve entered values on language changes. No fixed-height text boxes. Localize verified strings using named variables. Keep the exact digits visible where a user compares them with a crop.

### Spacing Variables

| Token | Value | Usage |
|-------|-------|-------|
| `--space-xs` | `4px` / `0.25rem` | Tight gaps |
| `--space-sm` | `8px` / `0.5rem` | Icon gaps, inline spacing |
| `--space-md` | `16px` / `1rem` | Standard padding |
| `--space-lg` | `24px` / `1.5rem` | Section padding |
| `--space-xl` | `32px` / `2rem` | Large gaps |
| `--space-2xl` | `48px` / `3rem` | Section margins |
| `--space-3xl` | `64px` / `4rem` | Hero padding |

## Layout and interaction

- Start at 320 px. Use a single 40rem reading column with 16 px gutters. At 768 px allow the document beside the editor. Keep evidence and value associated by label and source page at any width. Use 8 px corners, 1 px dividers and flat white surfaces.
- Provide 48 px tap targets with 8 px between them. Changes in state get brief color transitions up to 160 ms. Respect reduced motion. Support keyboard tab order, Enter, Escape, visible back and cancel, and a skip link.
- Keep React fields controlled. On submit, focus a linked error summary and keep every entered value, with a localized inline correction. Announce processing and failure once per change. Return focus after closing the zoom dialog.
- Never silently replace a missing field with a guess. On a failed upload offer retry or text entry. On missing support for a legal conclusion, explain what is missing and show help. When voice fails, leave reviewed text on screen.
- On 320, 375, 768, 1024 and 1440 px verify no horizontal scroll, keyboard-only completion, zoom, long Telugu strings, reduced motion, screen reader labels and focus visibility. Test at 200% zoom and run axe. Check all three scripts with native readers before calling a pack reviewed.

Run `npm run check:design` for color pair contrast and local font files. Those checks cannot establish usability or translation quality.
