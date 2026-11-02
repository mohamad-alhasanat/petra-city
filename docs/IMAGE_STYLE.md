# Image style and image library

> **Status: draft, waiting for Mohamad's approval.** No image is generated before the brand (logo, colors, fonts) is approved and this style is approved. The master style prompt below is used, unchanged, in every request.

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
- **Any generated image of a real landmark** shows a small "Artistic image" label in the app and is never presented as a real photo. Label scope: Q38.
- **No image is used in the app before its status is `approved`.**

## Master style prompt (proposal)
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

## Models (checked on ai.google.dev on 2026-11-02; re-check before the first run)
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
1. **Key:** `GEMINI_API_KEY` lives only in `.env`. Mohamad creates the key and enables billing in Google AI Studio himself; Claude opens the page in the browser and stops.
2. **List:** every slot is defined in `images/manifest.json`.
3. **Generate:** `scripts/images/generate.ts` makes **3 alternatives at 1K** per slot and records, for every image:
   - slot and section
   - full prompt and model
   - aspect ratio and resolution
   - date and revision round
   - references used
   - status (`draft` | `approved` | `rejected`) and `approved_by`
4. **Review:** each batch appears in `images/review.html`: the image, where it goes in the app, and a preview inside the real screen. The app is dark only for now.
5. **Choose:** Claude stops and waits. Mohamad picks one alternative per slot. At most **2 revision rounds** per image.
6. **Final:** the chosen image is re-rendered at 2K or 4K, using it as the reference with the same prompt, and reviewed once more.
7. **Consistency:** approved images become reference images for the next batches, so the whole set keeps one style. Mohamad's real photos may be used as references for composition and color, with landmark shapes kept exactly as they are.
8. **Export:** approved images are converted to WebP at 1x, 2x and 3x, sized with the hosting's disk limits in mind (Q28).

**Proposal:** keep raw drafts out of git (they are large) and commit only the approved WebP files plus `manifest.json`.

## Budget
- Maximum monthly cost of generation: Q36.

## Schedule
- **Phase 0** (after brand approval): approve this file, build the generator, then a style trial of the home image (proposed: sunset) and the splash screen.
- **Phase 2:** the rest of the list, in batches.
- **Phase 6:** a full consistency review of all images, plus store graphics.
