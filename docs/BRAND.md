# Brand: Petra City

> **Status: proposal. Nothing is approved yet.** Every item needs Mohamad's approval. The logo and any color or font change are presented as options and never chosen on his behalf.

## Principle
- Petra City is an independent brand that borrows part of SIQ's design system (fonts, rhythm, some colors), with a calm luxury inspired by Petra's rock.
- What stays from SIQ and what changes: Q02.
- Whether "by SIQ" appears, and where: Q03.

## Source of truth
- **SIQ design system:** `brand/siq/source/`, extracted from `SIQ Design System.zip` (received 2026-11-02). Never guess SIQ values, and never take them from SIQ's website.
  - Colors: Brand Guidelines PDF p.6 and `tokens/colors.css`.
  - Fonts: Cinzel (headlines) and Arimo (H2 and body), Brand Guidelines p.7. Both are OFL Google Fonts.
  - Spacing, radii, motion: `tokens/spacing.css`, `tokens/effects.css`.
  - SIQ logo rules (Brand Guidelines p.4–5): never stretch, rotate, flip, recolor, re-set in another font, or add effects.
- **`brand/tokens.json`:** the single source for Petra City colors, fonts, spacing, radii, and motion. Each value is tagged `siq` (exact SIQ value), `derived` (adjusted from an SIQ color for contrast), or `new` (Petra City proposal). No literal values in components.
- **`brand/scripts/build.mjs`:** checks WCAG AA for every palette in dark and light mode, and syncs `brand/options.html`. It fails if any pair falls below AA.

## Proposed direction
- One accent color from the rose rock. Gold (SIQ sand `#fac56e`) for fine details only.
- Dark mode by default, for night navigation, plus a light mode.
- A display font with an architectural feel for headings, and a clear UI font, in Arabic and English.

## Options presented (round 1, 2026-11-02): `brand/options.html`
- **Palettes** (each with dark and light mode, all AA):
  - **A · SIQ Night Rose:** pure SIQ values: SIQ rose `#c19684` on SIQ's cool blacks.
  - **B · Rose City:** a brighter rose-rock accent `#e08a74` (new) on warm stone darks (new).
  - **C · Treasury Clay:** SIQ clay `#af6a4c` on umber-tinted blacks (derived), with SIQ cream type.
- **Arabic type pairings** (Latin stays Cinzel + Arimo from SIQ):
  - **1 · Kufi Stone:** Reem Kufi (headings) + IBM Plex Sans Arabic (UI).
  - **2 · Calm Kufi:** Noto Kufi Arabic (headings) + Noto Sans Arabic (UI).
  - **3 · Classic Naskh:** Amiri (headings) + Readex Pro (UI).
  - SIQ has no Arabic typeface, and Cinzel and Arimo have no Arabic letters, so this choice is needed (Q29). All candidates are OFL.

## Logo
- 3 distinct SVG concepts in `brand/logo-concepts/`, built after the palette and fonts are chosen.
- Directions: abstract architectural mark, monogram, or rock strata (Q04).
- `preview.html` shows each concept:
  - light and dark
  - app icon at 1024 and 48 px
  - splash screen
  - the name in Arabic (Q05) and English
- Then stop and wait for Mohamad's choice → at most 2 revision rounds → export every Android and iOS size.
- Requirements:
  - Readable at 48 px.
  - Must not resemble the logo of any official body.

## Look and feel
- Large imagery, generous whitespace.
- One primary action per screen.
- The "Go" («انطلق») button within thumb reach.
- RTL first.
- Touch targets of at least 44pt.
- WCAG AA contrast (checked automatically from `tokens.json`).

## Decision log
No approved decisions yet.
