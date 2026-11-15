// The app's visuals edited in the dashboard (Mohamad, 2026-11-07: SYSTEM → App visuals): a photo for each slot replaces
// the image built into the app (approved AI art, images/manifest.json) once phones get the next content update. Without
// one, the built-in image stays. The slots are the pictures the app shows today: the nine category covers and the
// Trails and My Trip covers. The splash screen and the first-run screens stay in the app itself: they show before any
// content is on the phone.
import { z } from 'zod';
import { APP_CATEGORIES } from './categories.ts';
import { IdSchema } from './model.ts';

export const APP_VISUAL_SLOTS = [
  // The Explore screen's category covers (also at the top of each category's list).
  ...APP_CATEGORIES.map((category) => `cover.${category}` as const),
  // Section covers.
  'cover.trails',
  'cover.my_trip',
] as const;
export type AppVisualSlot = (typeof APP_VISUAL_SLOTS)[number];
export const isAppVisualSlot = (value: string): value is AppVisualSlot =>
  (APP_VISUAL_SLOTS as readonly string[]).includes(value);

/** The image built into the app for a slot (images/manifest.json slot), when it has one. */
export const BUILT_IN_VISUALS: Partial<Record<AppVisualSlot, string>> = {
  'cover.archaeological_sites': 'cover-archaeological-site',
  'cover.things_to_do': 'cover-experiences-events',
  'cover.viewpoints': 'cover-nature-viewpoints',
  'cover.services': 'cover-services',
  'cover.trails': 'cover-trails',
  'cover.my_trip': 'cover-my-trip',
};

/**
 * Each built-in experience type's picture (images/manifest.json slot): the app shows it on the experience's cards and
 * page when the experience has no photos of its own, and Choice lists shows it beside the type (Q150), so a new name
 * can match it. Viator tours and Mohamad's own types have none.
 */
export const EXPERIENCE_ART: Partial<Record<string, string>> = {
  petra_by_night: 'experience-petra-by-night',
  cooking: 'experience-cooking',
  turkish_bath: 'experience-turkish-bath',
  bedouin_dinner: 'experience-bedouin-dinner',
  horses: 'experience-horse-riding',
  craft_workshop: 'experience-craft-workshops',
  siq_experience: 'experience-siq',
};

/** A slot as the dashboard shows it: its own photo, if Mohamad gave it one. */
export interface AppVisualView {
  readonly slot: AppVisualSlot;
  readonly media: {
    readonly id: string;
    readonly url: string;
    readonly width: number | null;
    readonly height: number | null;
  } | null;
  readonly updated_at: string | null;
}

/** POST /visuals/:slot: the photo (already uploaded) that the slot shows from now on. */
export const SetVisualRequestSchema = z.strictObject({ media_id: IdSchema });
