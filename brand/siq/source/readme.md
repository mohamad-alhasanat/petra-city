# SIQ Design System

**SIQ** is a premium Jordanian tech company delivering B2B and B2C digital services: websites, platforms, web apps, ERPs and virtual-reality solutions. The name comes from *The Siq*, the stone passage into Petra that ends at the Treasury — "technology is the modern pathway to miracles." Tagline: **Where History Inspires Innovation.**

Its live product is **SIQ Experience** (siqexperiance.com), a VR cinematic attraction in Petra (Meta Quest 3S, 8K 3D video of Nabataean life) plus a VR Games catalog, B2B partner offers for hotels/agencies, and custom 360°/180° VR production.

## Sources
- Codebase: `siq-experience (2)/` (local mount) — Vite + React 19 + Tailwind v4 + `motion` + `lucide-react`. Key files: `src/index.css` (theme), `src/components/{Navbar,Footer}.tsx`, `src/pages/{Home,Experience,Partners,About,Contact,Games}.tsx`, `src/data/games.json`.
- `uploads/Brand Guidline.pdf` — 11-page "Brand 2027 Guidelines": story, values, logo, misuse, palette, typography, voice. (Text extracted; pages could not be rasterized — file is 14 MB.)
- `uploads/S I Q no background.png` — primary logo lockup.
- Website: https://siqexperiance.com

## Index
- `styles.css` — entry; `@import`s only. `tokens/` — `fonts.css`, `colors.css`, `typography.css`, `spacing.css`, `effects.css`, `base.css`.
- `guidelines/` — foundation specimen cards (Colors, Type, Spacing, Effects, Brand).
- `components/` — React primitives (see Components).
- `ui_kits/website/` — click-through recreation of siqexperiance.com.
- `assets/` — logos, favicon, `images/` photography.
- `SKILL.md` — Agent Skill entry.

## Components
Namespace `window.SIQDesignSystem_322a09` (from `_ds_bundle.js`). Requires the Lucide UMD script for icons.
- core: **Icon**, **Button** (primary / secondary / glow / link), **IconButton** (social / close / overlay)
- surfaces: **GlassCard**, **FeatureCard**, **ChapterCard**, **ContactInfoCard**, **StatBlock**, **CheckList**, **GameCard**
- forms: **FormField** (input / select / textarea), **SearchInput**, **FilterChip**
- feedback: **Badge**, **Alert**, **Modal**
- navigation: **Navbar**, **Footer**

The inventory mirrors repeated patterns in the codebase (it has no formal component library; patterns are inline Tailwind). Intentional additions: **Icon** — wrapper so primitives can render Lucide without npm; **Badge** tones `sand`/`glass` and **IconButton** `overlay` are extensions of the single source styles.

## UI kits
- `ui_kits/website/` — Home, Services, Partners, About, Games (filter, search, detail modal), Contact (form with success state).

---

## CONTENT FUNDAMENTALS
**Voice** (guidelines): *Confident, Inspiring, Sophisticated* — "a skilled technical expert with an engaging narrative style." **Tone** shifts by audience: friendly on social, professional for business. **Personality:** Friendly, Bold, Modern, Reliable. **Values:** Integrity, Creativity, Innovation, Sustainability.

- **Narrative, heritage-led headlines** that pair the ancient with the futuristic: "Relive the Nabataean Legacy", "Resurrecting the Ancient City", "Ready to witness the hidden wonders of Petra?", "it's not just a movie; it's a time machine."
- **Title Case** for headings, buttons and nav ("Start Experience", "Book Your Session Now", "Quick Links"). **UPPERCASE + wide tracking** only for micro-labels (stats, "Coming Soon", tags).
- **We / you**: the company speaks as "we" ("We combine historical accuracy…"), addresses the reader as "you" ("transport you back…", "Your safety is our priority").
- One key word per headline is colour-highlighted (sand or red span): "Get in **Touch**", "**Custom** VR Productions".
- B2B copy is benefit lists, short noun phrases: "Revenue sharing models", "Priority scheduling". Coined term: "Edutainment".
- Specs used as proof: "8K", "Meta Quest 3S", "2000+ Years of History", "medical-grade sterilization".
- **No emoji.** The ★ glyph appears only in game ratings ("4.8★").
- Known source quirks (keep in copy only if quoting): lowercase sentence starts ("we offer…"), "1.The siq experience", spelling "siqexperiance".

## VISUAL FOUNDATIONS
- **Colour vibe:** "the gloom of the rocky passage and the light of the Treasury". Pure **black** pages, **#1b1d26 dark** for alternating sections and footer, **siq-red #932207** for primary actions, icons and stat numerals, **sand #fac56e** for highlighted words, card titles, active nav and filter states. Secondary rocky hues (ember #d45e22, clay #af6a4c, umber #7c4633, rose #c19684, cream #fef7de) come from the guidelines and are not used on the site; reserve them for illustration, print and data viz.
- **Type:** Cinzel (serif, all caps letterforms) for H1–H4 and card titles, usually Bold; Arimo for body, labels, numerals. Hero 72px, page H1 60px, section H2 36px, card H3 20–30px, lead 18–20px at 1.625 line-height. Body text is grey (#d1d5db lead, #9ca3af supporting), never pure white.
- **Backgrounds:** full-bleed warm photography (Petra sandstone, golden haze) under black protection gradients (`--scrim-hero` bottom-up black→50%→transparent; CTA band at 30% image opacity with top/bottom black). Otherwise flat black/dark. No patterns, textures or illustration; the logomark itself is the only illustrative asset.
- **Imagery:** warm, saturated, orange-red rock and gold light; cinematic, AI-rendered/stylised feel. No b&w, no cool tones.
- **Cards:** "glass" = white/5 fill, 1px white/10 border, 16px radius, 12px backdrop blur, no shadow. Image cards: black body, white/5 border, 16px radius, 192px image. Game tiles: 12px radius, dark fill. Feature panels: 24px radius on #1b1d26.
- **Borders:** always 1px translucent white (5% or 10%). Accent framing: 4px red/20 border around a feature image.
- **Radii:** buttons and chips are full pills; inputs 8px; icon tiles 8px; tags 2–4px.
- **Shadows:** minimal. `shadow-lg` on social circles/badges; `shadow-2xl` black/50 on framed photos; **sand glow** (`0 0 15–30px rgba(250,197,110,.3–.5)`) marks active filter chips and the sand CTA. A soft blurred red radial glow sits behind the About image.
- **Transparency & blur:** nav is black/80 + 16px blur, fixed, 112px tall, white/10 bottom border. Modal backdrop black/80 + 4px blur. Rating pill on images black/80 + 4px blur.
- **Hover:** buttons scale 1.05 and drop to 90% fill; links grey→sand (nav) or grey→white (footer); glass cards white/5→white/10; images scale 1.10 (500ms) inside overflow-hidden; game card border→sand/50; social circles→red fill.
- **Press/focus:** no press shrink defined. Inputs focus to red border (contact) or sand/50 (search); outline removed.
- **Motion:** `motion` fade-ups — pages enter opacity 0→1, y 20→0 over 400ms; hero copy slides x −50→0 over 800ms; in-view cards stagger 200ms; modals scale .95→1. Easing default ease-out; hovers 300ms. No bounces, no loops.
- **Layout:** 1280px max container, 16/24/32px side padding, sections 96px (stats 80px) vertical, 32px grid gaps; 3-up feature grids, 2-col text/image splits, 4-up stats and game grids. Content centred for section intros.
- **Logo rules:** never flip, rotate, recolour, add effects or re-set the wordmark in another font; keep on high-contrast grounds.

## ICONOGRAPHY
- The site uses **Lucide** exclusively (`lucide-react` ^0.546). Here it's loaded from CDN (`https://unpkg.com/lucide@0.546.0/dist/umd/lucide.min.js`) and rendered by the `Icon` component — same set, same 2px stroke, outline style.
- Icons in use: ArrowRight, Play, History, ShieldCheck, Users, Film, Cuboid, Cpu, MonitorPlay, HeartPulse, Building2, TrendingUp, Award, CheckCircle2, AlertCircle, Target, Eye, Rocket, Mail, Phone, MapPin, Send, Search, Star (filled), Calendar, ArrowLeft, X, Menu, Facebook, Instagram.
- Colour: siq-red for feature/contact/check icons; sand for service list icons and the Award mark; grey for utility (search, modal meta). Sizes 16/20/24/32/40/48/64.
- No icon font, sprite or custom SVGs in the codebase. No emoji. Unicode ★ only in ratings.
- **Logos** (`assets/`): `logo-siq.png` — lockup with black Cinzel wordmark, for light grounds; `logo-siq-experience.png` — site logo, white wordmark, for dark grounds (large transparent padding; site renders it at 150×150); `favicon.png`.

## Fonts
Cinzel and Arimo are Google Fonts, loaded by `@import` in `tokens/fonts.css` exactly as the production site does — no local binaries were provided.
