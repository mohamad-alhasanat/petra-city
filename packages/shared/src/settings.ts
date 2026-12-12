// Petra City's own settings (Stage F8, migration 037), set in the dashboard by the owner: the pin a place to stay's
// distance is measured from (Q228 A, approved with the F8 canvas on 2026-11-25), and the trip planner's numbers (Stage
// G1, Q283, Q290–Q300).
import { z } from 'zod';
import { START_TIME_PATTERN } from './booking.ts';
import { IdSchema } from './model.ts';
import type { LocalizedText } from './model.ts';

/** The settings kept in the `settings` table, by key. */
export const SETTING_KEYS = ['stay_distance_from', 'trip_planner'] as const;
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

// ── The trip planner (Stage G1; Mohamad, 2026-12-11, Q283, Q290–Q300) ───────────────────────────────────────────────

/** The settings key of the trip planner's numbers. */
export const TRIP_PLANNER_KEY = 'trip_planner';

/** The three paces visitors choose in step 4 of Plan my trip (Q283). */
export const PACES = ['easy', 'moderate', 'full'] as const;
export type Pace = (typeof PACES)[number];

/** A time of day as visitors and Mohamad type it ("08:00"). */
const clock = z.string({ error: 'time_invalid' }).regex(START_TIME_PATTERN, 'time_invalid');
/**
 * The smallest and largest whole number each Trip planner box takes: planning margins, not facts about Petra. The
 * dashboard names the range when a box is refused.
 */
export const TRIP_PLANNER_LIMITS = {
  stops: [1, 8],
  km: [1, 40],
  min_per_km: [5, 40],
  climb_min: [0, 60],
  after_stop_min: [0, 120],
  between_bookings_min: [0, 240],
  site_min: [5, 600],
  viewpoint_min: [5, 600],
  meal_min: [15, 240],
} as const satisfies Record<string, readonly [number, number]>;
export type TripPlannerLimit = keyof typeof TRIP_PLANNER_LIMITS;

const whole = (limit: TripPlannerLimit) => {
  const [min, max] = TRIP_PLANNER_LIMITS[limit];
  return z.int({ error: 'number_invalid' }).min(min, 'number_too_small').max(max, 'number_too_big');
};

/** One pace (Q283, Q290): stops a day, walking a day at most (km), and minutes per km on the flat. */
export const PaceSettingsSchema = z.strictObject({
  stops: whole('stops'),
  km: whole('km'),
  min_per_km: whole('min_per_km'),
});
export type PaceSettings = z.infer<typeof PaceSettingsSchema>;

/** A meal's length and when it may start (Q293, Q299, Q300). */
export const MealSettingsSchema = z.strictObject({
  min: whole('meal_min'),
  from: clock,
  to: clock,
});
export type MealSettings = z.infer<typeof MealSettingsSchema>;

/**
 * The official site where visitors buy the Petra entry ticket (Mohamad, 2026-12-12, Q302 A): Petra City never sells the
 * ticket on its own, and a plan's ticket line links here. Mohamad can change it in Settings → Trip planner.
 */
export const PETRA_TICKET_URL = 'https://petrapass.pdtra.gov.jo/Online/Index';

/**
 * The trip planner's numbers, set by Mohamad in the dashboard (Settings → Trip planner): each pace, the minutes each
 * 100 m climbed adds (Q290), the day's usual hours (Q294), the time kept free after every stop and between two bookings
 * (Q295), the time at a site and at a viewpoint without a Time to allow of their own (Q291), the meals (Q293, Q300),
 * and the official ticket site (Q302: an https link, or null for none; settings saved before it read the starting one).
 */
export const TripPlannerSettingsSchema = z
  .strictObject({
    paces: z.strictObject({ easy: PaceSettingsSchema, moderate: PaceSettingsSchema, full: PaceSettingsSchema }),
    climb_min: whole('climb_min'),
    day_start: clock,
    day_end: clock,
    after_stop_min: whole('after_stop_min'),
    between_bookings_min: whole('between_bookings_min'),
    site_min: whole('site_min'),
    viewpoint_min: whole('viewpoint_min'),
    lunch: MealSettingsSchema,
    dinner: MealSettingsSchema,
    ticket_url: z
      .url({ protocol: /^https$/, error: 'url_invalid' })
      .max(2048, 'text_too_long')
      .nullable()
      .default(PETRA_TICKET_URL),
  })
  .superRefine((value, ctx) => {
    if (value.day_end <= value.day_start)
      ctx.addIssue({ code: 'custom', path: ['day_end'], message: 'ends_before_start' });
    for (const meal of ['lunch', 'dinner'] as const) {
      if (value[meal].to < value[meal].from) {
        ctx.addIssue({ code: 'custom', path: [meal, 'to'], message: 'ends_before_start' });
      }
    }
  });
export type TripPlannerSettings = z.infer<typeof TripPlannerSettingsSchema>;

/**
 * The starting numbers Mohamad approved (Q283, Q299 A and Q300 A, 2026-12-10/11), used until he saves his own: planning
 * margins, not facts about Petra.
 */
export const TRIP_PLANNER_DEFAULTS: TripPlannerSettings = {
  paces: {
    easy: { stops: 2, km: 5, min_per_km: 15 },
    moderate: { stops: 3, km: 10, min_per_km: 12 },
    full: { stops: 4, km: 15, min_per_km: 12 },
  },
  climb_min: 10,
  day_start: '08:00',
  day_end: '18:00',
  after_stop_min: 15,
  between_bookings_min: 60,
  site_min: 45,
  viewpoint_min: 20,
  lunch: { min: 60, from: '12:00', to: '14:30' },
  dinner: { min: 90, from: '18:30', to: '20:30' },
  ticket_url: PETRA_TICKET_URL,
};

/**
 * The saved settings, or the content pack's settings row, read safely. Only the keys this version knows are read: the
 * pack row's `id`, or a key a later version adds, is left aside (otherwise the strict check would refuse the whole row,
 * and phones would plan with the starting numbers instead of Mohamad's). Anything missing or damaged reads as the
 * starting numbers.
 */
export function tripPlannerSettingsOf(value: unknown): TripPlannerSettings {
  const known =
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).filter(([key]) => key in TRIP_PLANNER_DEFAULTS))
      : value;
  const parsed = TripPlannerSettingsSchema.safeParse(known);
  return parsed.success ? parsed.data : TRIP_PLANNER_DEFAULTS;
}

/** A tour or Things To Do listing left out of plans because it has no How long (Q292). */
export interface LeftOutListing {
  readonly id: string;
  readonly name: string;
  /** Its provider's name; null for Petra City's own. */
  readonly provider: string | null;
}

/** GET and POST /settings/trip-planner: the numbers in use, whether Mohamad saved his own, and what plans leave out. */
export interface TripPlannerView {
  readonly settings: TripPlannerSettings;
  readonly saved: boolean;
  readonly left_out: readonly LeftOutListing[];
}

/** POST /settings/trip-planner: the new numbers. */
export const TripPlannerRequestSchema = z.strictObject({ settings: TripPlannerSettingsSchema });

/** The pack's `settings` file: the trip planner's numbers (always there, the starting numbers until saved). */
export type PackTripPlanner = TripPlannerSettings & { readonly id: typeof TRIP_PLANNER_KEY };
