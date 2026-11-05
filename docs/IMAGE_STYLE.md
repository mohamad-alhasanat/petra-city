# Image style and image library

> **Status: approved by Mohamad on 2026-11-02.** The master style prompt below is used, unchanged, in every request.
>
> **2026-11-02:** Mohamad asked to generate images in the Gemini app now. Round 1 of the style trial (splash and home-sunset, 3 options each) was generated before brand approval and is in `images/review.html`.

## Principles
- **Every image in the app is exclusive to Petra City.** No images from the internet, no stock images.
- **Two kinds of images:**
  1. **AI-generated art** (`ai_generated: true`), made with Gemini (Nano Banana):
     - splash screen and onboarding screens
     - home image by time of day (morning, sunset, night)
     - section covers
     - mood images for experiences and events
     - empty states, offline screen, pack download
     - alert illustrations
     - store marketing graphics
  2. **Real photos only**, taken by Mohamad:
     - the first image in every place's gallery
     - node photos (junctions, stair starts, AR points, safe points)
     - service photos
     - store screenshots (real app screens)

     Real photos may only get light and color correction, and only after Mohamad approves it. Never add or remove any architectural or natural element.
- **No "Artistic image" label** is shown on any image (Mohamad, 2026-11-05, Q38). Generated images of a real landmark are allowed as covers and backgrounds, never as a place's photo (a place's first photo is always a real one). No note about AI images in the app's credits either (Mohamad declined it on 2026-11-05, after Claude mentioned EU AI Act transparency for realistic images of real places). The manifest's `artistic_label` only records that an image resembles a real landmark.
- **No image is used in the app before its status is `approved`.**

## Master style prompt (approved 2026-11-02)
Used verbatim at the start of every request, followed by the slot's subject:

> Quiet-luxury travel editorial photograph, in the manner of a high-end travel magazine. Golden-hour or blue-hour light with deep, soft shadows. Warm rose-red sandstone. Natural 35mm or 50mm lens perspective with true-to-life proportions. Simple, uncluttered composition with calm empty space in the upper part of the frame for text. Few or no people; any people are small in the frame. Color grade: shadows fall to pure black (#000000) and deep blue-charcoal (#1b1d26); midtones of deep rust red (#932207) and ember orange (#d45e22); highlights of warm sand gold (#fac56e). Photorealistic, fine detail, clean and calm. No text, letters, numbers, signage, logos, watermarks or borders.

The hex values are the five brand colors in `brand/tokens.json`. If the palette changes, this prompt changes with it.

## Variants
- **Alert illustrations (flood, heat, trail closure):** same palette, clear and calm. Show the condition plainly (e.g. water in a dry riverbed, strong sun on stone, a closed path) without drama, fear, injury or people in danger.
- **Empty, offline, download states:** same palette, quiet and simple. One subject, lots of empty space.
- **Experience moods:** same style. People are allowed but remain small or seen from behind or at a distance.

## People
- Every generated person is fictional and must not resemble any real person.
- Local dress and culture are accurate and respectful. No stereotypes.

## Never
- Text inside images. All text lives in the app UI (English now, other languages later).
- Logos of any official body or company.
- Imitating a named artist's style or a protected brand style.
- Dramatic or frightening scenes in safety images.
- Removing or hiding the SynthID watermark.
- Changing the shape of a real landmark when a real photo is used as a reference.

## Generation tool (decided 2026-11-02)
- **Gemini app** at gemini.google.com, driven by Claude in Chrome on Mohamad's account: "Pro" mode + "Create image" tool, a fresh chat per slot, then "Try again" or a new prompt for each extra option.
  - The app offers 1:1, 9:16, 3:4, 4:3 and 16:9. **4:5 is made by cropping 3:4.**
  - The app does not show which image model it used; the manifest records this.
  - Output sizes seen so far: 1536×2752 (9:16) and 1792×2400 (3:4). No visible watermark seen; SynthID is invisible and stays.
  - Downloads land in `Downloads/` and are moved to `images/drafts/<slot>/<slot>-r<round>-<option>.jpg`.
- **Before release (Phase 6):** review the Gemini app's current terms for commercial use of generated images.
- The Gemini API (`@google/genai`, `GEMINI_API_KEY`) and `scripts/images/generate.ts` remain an option for large batches later. Not needed now.

## Models available through the API (checked on ai.google.dev on 2026-11-02; re-check before any API run)
- **Finals and heroes:** Nano Banana Pro, `gemini-3-pro-image` (1K default, 2K and 4K; up to 3 style references, 6 object references, 5 character references).
- **Fast drafts:** Nano Banana 2.1, `gemini-nano-banana-2.1` (Google's recommendation for new projects; 1K/2K/4K), or Nano Banana 2, `gemini-3.1-flash-image`.
- SDK: `@google/genai`. All Gemini images carry a SynthID watermark.

## Aspect ratios
| Use | Ratio |
|---|---|
| Splash and onboarding | 9:16 |
| Home image | 4:5 |
| Cards (experiences, states, alerts) | 3:2 (or 4:3, decided per screen in Phase 2) |
| Wide covers (sections) | 16:9 |
| Google Play feature graphic | Per Google's current requirement, checked before generating (generate wide, then crop) |

## Workflow
1. **Tool:** the Gemini app (see above). If the API is used later: `GEMINI_API_KEY` lives only in `.env`, and Mohamad creates the key and enables billing in Google AI Studio himself (Claude opens the page and stops).
2. **List:** every slot is defined in `images/manifest.json`.
3. **Generate:** **2 alternatives** per slot (3 until batch 1; Mohamad, 2026-11-05). For every image the manifest records:
   - slot and section
   - full prompt and model
   - aspect ratio and resolution
   - date and revision round
   - references used
   - status (`draft` | `approved` | `rejected`) and `approved_by`
4. **Review:** `node scripts/images/build-review.mjs` syncs `images/review.html` from the manifest: each option, where it goes in the app, and a preview inside the app screen.
5. **Choose:** Claude stops and waits. Mohamad picks one alternative per slot. At most **2 revision rounds** per image.
6. **Final:** the Gemini app's output is already above 2K on the long side. A 4K re-render is only needed if an image looks soft at 3x.
7. **Consistency:** approved images become reference images for the next batches, so the whole set keeps one style. Mohamad's real photos may be used as references for composition and color, with landmark shapes kept exactly as they are.
8. **Export:** approved images are converted to WebP at 1x, 2x and 3x, sized with the hosting's disk limits in mind (Q28).

Raw drafts stay out of git (`images/drafts/` is ignored; each is about 3 MB). Only approved WebP files and `manifest.json` are committed.

## Budget
- The Gemini app runs on Mohamad's existing Google plan. A separate budget (Q36) only matters if the API is used.

## Decisions
- **2026-11-02:** The Gemini app is the generation tool (Mohamad's request).
- **2026-11-02:** Style trial round 1: Mohamad chose splash A (layered strata) and home-sunset C (rock-cut facades at sunset). Both exported to `images/approved/` as WebP at 450, 900 and 1350 px wide. Home C carries the "Artistic image" label because it resembles real Petra tombs.
- **2026-11-05:** Batch 1 of Phase 2 (onboarding-1 to 3, home-morning, home-night): subjects confirmed by Mohamad, who wants these without the "Artistic image" label. So they show natural landscape only (sandstone mountains, valleys, paths, stone steps), no carved façades or other real landmark, and the label is not needed (the CLAUDE.md rule stays for any image that does show one).
- **2026-11-05:** Mohamad chose splash B (in place of A), onboarding-1 C, onboarding-2 B, onboarding-3 C, home-morning A, home-night A, and kept home-sunset C. Exported to `images/approved/` as WebP q82 at 450, 900 and 1350 px wide (Home cropped 3:4 to 4:5 from the top), and copied into the app with `pnpm images:app`.
- **2026-11-05:** Mohamad: no "Artistic image" label on any image, including home-sunset C and the coming archaeological-site cover (rock-cut façades, option A). Removed from Home, onboarding, place galleries, the dashboard preview and the review page. Batch 2 (8 section covers) with 2 options each.
- **2026-11-05:** Batch 2 approved: explore B, archaeological-site A (closely resembles the Monastery, Ad Deir; chosen knowingly), district-villages B, nature-viewpoints A, trails B, experiences-events B, services B, my-trip A. WebP q82 at 450, 900 and 1350 px wide, no crop.
- **2026-11-05:** Batch 3 approved (all 28 slots now approved): Petra by Night A (closely resembles the Treasury; chosen knowingly), cooking A, Turkish bath B, Bedouin dinner A, horse riding A, craft workshops A, SIQ A, empty A, offline B, download B, flood B, heat B, trail closure A. Generated at 4:3 and cropped to 3:2 around the centre; WebP q82 at 450, 900 and 1350 px wide.

## Schedule
- **Phase 0:** style trial of the splash and the home image (sunset). Round 1 generated 2026-11-02 and waiting for Mohamad's choice; then approve this file.
- **Phase 2:** the rest of the list, in batches.
- **Phase 6:** a full consistency review of all images, plus store graphics.
