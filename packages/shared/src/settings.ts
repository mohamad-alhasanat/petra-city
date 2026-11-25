// Petra City's own settings (Stage F8, migration 037), set in the dashboard by the owner: one so far, the pin a place to
// stay's distance is measured from (Q228 A, approved with the F8 canvas on 2026-11-25).
import { z } from 'zod';
import { IdSchema } from './model.ts';
import type { LocalizedText } from './model.ts';

/** The settings kept in the `settings` table, by key. */
export const SETTING_KEYS = ['stay_distance_from'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

/** A published place or service with a pin, which stays' distances are measured from (e.g. the Visitor Centre). */
export const StayDistanceFromSchema = z.strictObject({
  type: z.enum(['places', 'amenities'], { error: 'choice_required' }),
  id: IdSchema,
});
export type StayDistanceFrom = z.infer<typeof StayDistanceFromSchema>;

/** POST /settings/stay-distance: the pin, or null for no distances. */
export const StayDistanceRequestSchema = z.strictObject({ from: StayDistanceFromSchema.nullable() });

/** A pin the owner can pick: a published place or service with a location. */
export interface StayDistanceChoice extends StayDistanceFrom {
  readonly name: string;
}

/** GET and POST /settings/stay-distance: the pin chosen (null: none), and the pins that can be chosen. */
export interface StayDistanceView {
  readonly from: StayDistanceChoice | null;
  readonly choices: readonly StayDistanceChoice[];
}

/** The pack's `settings` file: the pin stays' distances are measured from, with its name, when one is set. */
export interface PackStayDistance {
  readonly id: 'stay_distance';
  readonly name: LocalizedText;
  readonly lng: number;
  readonly lat: number;
}

/**
 * POST /content/places/:id/official-rating (owner, Stage F8, Q165): a value of the `official_rating` list, or null for
 * none. Written to the record and its live copy at once, without review.
 */
export const OfficialRatingRequestSchema = z.strictObject({
  official_rating: z.string().trim().min(1, 'choice_required').max(64, 'choice_required').nullable(),
});
