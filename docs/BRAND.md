# Brand: Petra City

> **Status:** colors, color roles, dark theme (default) and light theme approved by Mohamad (2026-11-02). Fonts and icons proceed as proposed (Q41). Logo concepts in progress. The logo and any color or font change are presented as options and never chosen on Mohamad's behalf.

## Principle
- Petra City is an independent brand that borrows from SIQ's design system, with a calm luxury inspired by Petra's rock.
- English only for now. Arabic may come later.
- "by SIQ" is not shown anywhere (2026-11-02).

## Source of truth
- **`brand/tokens.json`:** the single source for colors, fonts, spacing, radii, and motion. No literal values in components.
- **`brand/scripts/build.mjs`:** checks every contrast rule against WCAG AA and syncs `brand/preview.html`. It fails if any pair falls below AA.
- **`brand/preview.html`:** the colors on a sample app screen, with usage rules and the contrast table.
- **SIQ design system:** `brand/siq/source/` (from `SIQ Design System.zip`, received 2026-11-02). siqexperiance.com is the reference for **how** the colors are used.

## Colors: these five only (chosen 2026-11-02)
| Color | Hex | Use (as on siqexperiance.com, mapped to app roles) |
|---|---|---|
| Black | `#000000` | Page background |
| Dark | `#1b1d26` | Cards, sheets, alternate sections |
| Red | `#932207` | **Primary action fill only**, e.g. the Go button, always with a white label |
| Ember | `#d45e22` | **Attention:** warnings, closures, off-route (not used on the website; proposed role) |
| Sand | `#fac56e` | Highlighted words, card titles, active tabs and filters, links, secondary buttons (black label), fine gold details |

Text neutrals, as on the website (proposal, Q40): white `#ffffff` for headings, grey `#d1d5db` for body, grey `#9ca3af` for supporting text, white at 10% for 1px hairlines.

**Contrast findings** (why the roles above):
- Red is **2.47:1 on black** and **1.98:1 on dark**, so it fails AA as text or as an icon color. The website uses red for icons and stat numbers; the app will not. Red stays a fill with a white label (8.49:1).
- Ember is 5.42:1 on black (fine for text) but 4.34:1 on dark (icons and large text only). Labels on ember are black (5.42:1); white on ember fails (3.87:1).
- Sand passes everywhere (10.6:1 or more).

**Themes:** dark is the default, like the website. A light theme is also available (approved 2026-11-02):
- Page `#f9fafb` (neutral grey), cards white, 1px black-at-10% hairlines.
- Headings `#1b1d26`, body `#374151`, supporting `#6b7280`.
- Red is the text accent in light theme (8.49:1 on white), as SIQ highlights words in red. Sand stays a fill with a black label (sand text on white fails at 1.58:1).
- Ember for icons and badges only (3.87:1 on white).

**Status colors** (safety alerts and so on) use only these five. They will be designed with the alert screens in Phase 5.

## Fonts (proposal, Q41)
- **Cinzel** for headings, **Arimo** for everything else, as in SIQ Brand Guidelines p.7.
- Both are free (SIL Open Font License) and can be bundled in the app.
- Arabic fonts will be chosen when Arabic is added.

## Icons (proposal, Q41)
- **Lucide**, outline, 2px stroke: the same set siqexperiance.com uses.

## Images
- Exclusive library: AI-generated art and real photos only. See `docs/IMAGE_STYLE.md`.

## Logo
- 3 distinct SVG concepts in `brand/logo-concepts/`, built after the colors and fonts are approved.
- Directions: abstract architectural mark, monogram, or rock strata (Q04).
- `preview.html` shows each concept:
  - on dark and on light
  - app icon at 1024 and 48 px
  - splash screen
  - the name "Petra City"
- Then stop and wait for Mohamad's choice → at most 2 revision rounds → export every Android and iOS size.
- Requirements:
  - Readable at 48 px.
  - Must not resemble the logo of any official body.

## Look and feel
- Dark UI by default, as on siqexperiance.com; light theme available.
- Large imagery, generous whitespace.
- One primary action per screen.
- The "Go" button within thumb reach.
- Touch targets of at least 44pt.
- WCAG AA contrast (checked automatically from `tokens.json`).

## Decision log
- **2026-11-02:** Round 1 options (palettes A/B/C, Arabic pairings) superseded. Mohamad chose five colors: `#000000`, `#932207`, `#d45e22`, `#1b1d26`, `#fac56e`, used as on siqexperiance.com.
- **2026-11-02:** Product is English only for now.
- **2026-11-02:** Color roles approved; light theme added next to the default dark theme; no "by SIQ"; logo concepts requested.
