// The choice lists (Q88, Mohamad 2026-11-07): every dropdown's options are kept in the database (`options`) and edited
// in the dashboard (SYSTEM → Choice lists). They reach the dashboard's forms, the app's Provider Mode forms and, through
// the content pack, the words the app shows.
//
// - Open lists: Mohamad adds, renames, reorders and deletes options, built-in or his own, once no record uses them
//   (Q142, 2026-11-14), except the few the app works with (NEEDED_OPTIONS). Providers can choose every option of a list:
//   one Mohamad does not want is deleted (Q150, 2026-11-15). Their values are free text in the database.
// - Built-in lists: their values decide where a record shows in the app, its map pin, routing or safety, so the values
//   stay as they are; Mohamad renames and reorders them.
// - Providers' own options (Part 4, Q143 A, Mohamad 2026-11-16): in the app's lists of types, what is included and
//   languages, a provider may type an option the list lacks. Their listing uses it at once; it waits in Choice lists
//   ("Suggested by providers") until Mohamad approves it (renamed if he likes), or puts one of his own in its place.
import { z } from 'zod';
import {
  ACTIVITY_KINDS,
  ALERT_SEVERITIES,
  ALERT_TYPES,
  AMENITY_TYPES,
  BED_TYPE_OPTIONS,
  DIFFICULTIES,
  DateTimeSchema,
  DIETARY_OPTIONS,
  FACILITY_OPTIONS,
  FITNESS_LEVELS,
  IdSchema,
  LED_BY_OPTIONS,
  MEAL_OPTIONS,
  NODE_TYPES,
  OFFICIAL_RATINGS,
  OptionSchema,
  PLACE_CATEGORIES,
  PRICE_UNITS,
  PROVIDER_CATEGORIES,
  RESTAURANT_FEATURE_OPTIONS,
  ROOM_FEATURE_OPTIONS,
  SHADE_LEVELS,
  TRIP_INTEREST_OPTIONS,
  VEHICLE_FEATURE_OPTIONS,
} from './model.ts';

export interface OptionListRule {
  /** Mohamad may add and delete options. */
  readonly open: boolean;
  /** The built-in values, in their first order. */
  readonly builtIn: readonly string[];
}

export const OPTION_LISTS = {
  // Things To Do's types. Tour Guides does not depend on them (Q149): its mark is TOUR_GUIDE_KIND, never an option.
  activity_kind: { open: true, builtIn: ACTIVITY_KINDS },
  accommodation_type: { open: true, builtIn: [] },
  restaurant_type: { open: true, builtIn: [] },
  transport_type: { open: true, builtIn: [] },
  price_unit: { open: true, builtIn: PRICE_UNITS },
  // A listing's details (B1, Q96, 2026-11-09): empty until Mohamad adds his options (CLAUDE.md: invent nothing).
  included_item: { open: true, builtIn: [] },
  language: { open: true, builtIn: [] },
  // A tour's answers (Stage F3, 2026-11-19): how visitors get around, what to bring and who it is not suitable for
  // start empty, as What's included did (CLAUDE.md: invent nothing); the fitness levels are built in.
  tour_transport: { open: true, builtIn: [] },
  bring_item: { open: true, builtIn: [] },
  not_suitable: { open: true, builtIn: [] },
  fitness: { open: false, builtIn: FITNESS_LEVELS },
  // A food experience's dietary options (Stage F4, Q187) and who leads an experience (Q191): the approved plan's four
  // each, which Mohamad renames, adds to or deletes.
  dietary: { open: true, builtIn: DIETARY_OPTIONS },
  led_by: { open: true, builtIn: LED_BY_OPTIONS },
  // A licence document's type (Stage F6, Q202): starts empty; Mohamad adds each as he confirms Q174 (invent nothing).
  document_type: { open: true, builtIn: [] },
  // A place to stay's facilities, a room type's features and its bed types (Stage F8, Q224 A): the starter options on
  // the F8 canvas (approved 2026-11-25), which Mohamad renames, adds to or deletes.
  facility: { open: true, builtIn: FACILITY_OPTIONS },
  room_feature: { open: true, builtIn: ROOM_FEATURE_OPTIONS },
  bed_type: { open: true, builtIn: BED_TYPE_OPTIONS },
  // A place to stay's official rating (Q164–Q167): 5 to 1 stars and "not rated" built in, and Mohamad's own classes.
  official_rating: { open: true, builtIn: OFFICIAL_RATINGS },
  // A restaurant's seating and features (Stage F10, Q242 A): the starter options on the F10 canvas (approved
  // 2026-11-27), which Mohamad renames, adds to or deletes; the meals it serves (Q241 A): built in, so the Meals filter
  // always works, renamed and reordered only.
  restaurant_feature: { open: true, builtIn: RESTAURANT_FEATURE_OPTIONS },
  meal: { open: false, builtIn: MEAL_OPTIONS },
  // The trip planner's interests (Stage G1, Q284 A): the G canvas's six, which Mohamad renames, adds to or deletes; each
  // keeps what it includes in the option's `rules` (planner/interests.ts). Visitors never add their own.
  trip_interest: { open: true, builtIn: TRIP_INTEREST_OPTIONS },
  // A driver's Vehicle features and services (Stage H, Q339 A): the design's four, which Mohamad renames, adds to or
  // deletes; drivers add their own (Q143). Visitors see them as bullets on the driver's page.
  vehicle_feature: { open: true, builtIn: VEHICLE_FEATURE_OPTIONS },
  place_category: { open: false, builtIn: PLACE_CATEGORIES },
  amenity_type: { open: false, builtIn: AMENITY_TYPES },
  alert_type: { open: false, builtIn: ALERT_TYPES },
  alert_severity: { open: false, builtIn: ALERT_SEVERITIES },
  node_type: { open: false, builtIn: NODE_TYPES },
  difficulty: { open: false, builtIn: DIFFICULTIES },
  shade: { open: false, builtIn: SHADE_LEVELS },
  provider_category: { open: false, builtIn: PROVIDER_CATEGORIES },
} as const satisfies Record<string, OptionListRule>;

export type OptionList = keyof typeof OPTION_LISTS;
export const OPTION_LIST_NAMES = Object.keys(OPTION_LISTS) as OptionList[];
export const isOptionList = (value: string): value is OptionList => Object.hasOwn(OPTION_LISTS, value);

/**
 * The open lists' options the app works with, which cannot be deleted (Q142): a booking's total is counted per person,
 * per hour or per night. They can still be renamed.
 */
export const NEEDED_OPTIONS: Partial<Record<OptionList, readonly string[]>> = {
  price_unit: ['person', 'hour', 'night'],
  // The stars and "not rated" (Q164): cards, filters and sort read them; Mohamad's own classes can go.
  official_rating: OFFICIAL_RATINGS,
};
export const isNeededOption = (list: OptionList, value: string): boolean =>
  NEEDED_OPTIONS[list]?.includes(value) ?? false;

/** Whether an option may be deleted, records aside: any option of an open list except the needed ones. */
export const canDeleteOption = (list: OptionList, value: string): boolean =>
  OPTION_LISTS[list].open && !isNeededOption(list, value);

/** The sub-type list of a place's category or a service's type, if it has one (a hotel or a camp, a taxi or a jeep). */
export function kindListOf(type: 'places' | 'amenities', group: string | null | undefined): OptionList | null {
  if (type === 'places')
    return group === 'food' ? 'restaurant_type' : group === 'accommodation' ? 'accommodation_type' : null;
  return group === 'transport' ? 'transport_type' : null;
}

export type OptionRecord = z.infer<typeof OptionSchema>;

/** An option as the forms show it. */
export interface OptionView {
  readonly id: string;
  readonly value: string;
  readonly label: string;
  readonly system: boolean;
  /** A provider's own option waiting for Mohamad's review (Part 4): only that provider's listings use it. */
  readonly waiting: boolean;
  /** What the option includes: only Trip interests have it (Stage G1, Q284; read with interestRulesOf). */
  readonly rules: Readonly<Record<string, unknown>> | null;
  readonly updated_at: string;
}

/**
 * The lists a provider may add their own option to (Q143): the types, what is included, the languages, and the lists of
 * a tour's and a Things To Do listing's own questions (Stages F3, F4).
 */
export const SUGGESTION_LISTS: readonly OptionList[] = [
  'activity_kind',
  'accommodation_type',
  'restaurant_type',
  'transport_type',
  'included_item',
  'language',
  'tour_transport',
  'bring_item',
  'not_suitable',
  'dietary',
  'led_by',
  'vehicle_feature',
];

/**
 * The lists of a category's own questions a provider may add their own option to (Stages F3, F4, F7, F8, F10), by the
 * questions it asks: a tour's, a Things To Do's, a restaurant's dietary options, a driver's Vehicle features (Stage H);
 * a place to stay uses none (it picks from Mohamad's lists).
 */
export const ANSWER_OPTION_LISTS: Readonly<
  Record<'tour' | 'experience' | 'transport' | 'stay' | 'restaurant', readonly OptionList[]>
> = {
  tour: ['tour_transport', 'bring_item', 'not_suitable', 'dietary'],
  experience: ['tour_transport', 'bring_item', 'not_suitable', 'dietary', 'led_by'],
  // A driver's Vehicle features (Stage H, Q339 A), with their own (Q143).
  transport: ['vehicle_feature'],
  // A place to stay's facilities, room features and bed types (Stage F8): providers pick from Mohamad's lists only.
  stay: [],
  // A restaurant's dietary options (Stage F10, Q243): the Things To Do list, with a provider's own (Q143); its features
  // and meals come from Mohamad's lists only.
  restaurant: ['dietary'],
};

/** The same words, whatever the letter case and spacing ("vegan  kitchen" is "Vegan Kitchen"). */
export const sameOptionWords = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** A suggestion as Choice lists shows it: the words, who typed them, and the listings that use them. */
export interface OptionSuggestionView {
  readonly id: string;
  readonly list: OptionList;
  readonly value: string;
  readonly label: string;
  readonly created_at: string;
  readonly updated_at: string;
  /** The provider who typed it (null once their account is gone). */
  readonly provider: { readonly id: string; readonly name: string } | null;
  readonly listings: readonly {
    readonly type: 'places' | 'activities' | 'amenities';
    readonly id: string;
    readonly name: string;
  }[];
}

/** GET /options, GET /account/options: the lists, each in its order. */
export type OptionLists = Partial<Record<OptionList, readonly OptionView[]>>;

/** A value made from a label: lower case, letters and digits joined by underscores ("Hot-air balloon" → hot_air_balloon). */
export function optionValueOf(label: string): string {
  const value = label
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  return value || 'option';
}

const label = z.string().trim().min(1, 'text_required').max(80, 'text_too_long');
export const CreateOptionRequestSchema = z.strictObject({
  list: z.string().refine(isOptionList, 'choice_required'),
  label,
});
/** Rename an option, with the version shown. */
export const SaveOptionRequestSchema = z.strictObject({
  updated_at: DateTimeSchema,
  label,
});
export const OrderOptionsRequestSchema = z.strictObject({
  list: z.string().refine(isOptionList, 'choice_required'),
  ids: z.array(IdSchema).max(500),
});

/** POST /account/options: a provider's own option for one of their lists (Part 4). */
export const SuggestOptionRequestSchema = z.strictObject({
  list: z.string().refine(isOptionList, 'choice_required'),
  label,
});
/** POST /options/:id/approve: a provider's option joins the list, under these words if given (Rename and approve). */
export const ApproveOptionRequestSchema = z.strictObject({
  updated_at: DateTimeSchema,
  label: label.optional(),
});
/** POST /options/:id/swap: one of Mohamad's options of the same list takes the provider's option's place. */
export const SwapOptionRequestSchema = z.strictObject({
  updated_at: DateTimeSchema,
  to: IdSchema,
});
