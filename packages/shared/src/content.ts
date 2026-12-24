// Content editing (task 1.3): what each dashboard form may send, the status workflow, and the checks a record
// must pass before it is published. One definition: the API enforces it, the dashboard explains it.
//
// Field and problem messages are codes (`text_required`, `source_missing`…); the dashboard words them.
import { z } from 'zod';
import { PhoneSchema } from './accounts.ts';
import type { AvailabilityDay } from './availability.ts';
import {
  BOOKING_TIMINGS,
  MAX_BOOK_UNTIL_HOURS,
  MAX_CHILD_AGE,
  MAX_GUESTS,
  MAX_PLACES,
  MAX_PRICE_FILS,
  MAX_START_TIMES,
  MEETING_POINT_MAX,
  START_TIME_PATTERN,
  STAY_CANCELLATIONS,
  VERSION_ID_PATTERN,
  VERSION_NAME_MAX,
} from './booking.ts';
import { CancellationSchema, VersionsInputSchema, versionColumns, versionProblems } from './versions.ts';
import type { Permission } from './auth.ts';
import type { QualityLevel } from './quality.ts';
import type { ListingRank } from './ranking.ts';
import { can } from './auth.ts';
import { containsPosition } from './boundary.ts';
import { LISTING_TEXT_FIELDS, contactInText } from './contact.ts';
import { CONFIDENCE_VALUES, TBD_MARKER } from './content-check.ts';
import { PETRA_DISTRICT } from './district.ts';
import type {
  Activity,
  Alert,
  Amenity,
  ContentEvent,
  ContentStatus,
  Offer,
  Place,
  ProviderCategory,
  ProviderStatus,
  Role,
  SafePoint,
  SourceType,
  Trail,
} from './model.ts';
import {
  ALCOHOL_CHOICES,
  ALERT_SEVERITIES,
  ALERT_TYPES,
  AMENITY_TYPES,
  BREAKFAST_CHOICES,
  CHILDREN_RULES,
  DIFFICULTIES,
  DISH_DESCRIPTION_MAX,
  DISH_NAME_MAX,
  FITNESS_LEVELS,
  IdSchema,
  MAX_BED_KINDS,
  MAX_BEDROOMS,
  MAX_BEDS_OF_TYPE,
  MAX_CHILD_FROM_AGE,
  MAX_CHILD_SEATS,
  MAX_DAY_HOURS,
  MAX_DRIVE_MIN,
  MAX_EXTRA_BEDS,
  MAX_KINDS,
  MAX_MENU_DISHES,
  MAX_MENU_SECTIONS,
  MAX_RESTAURANT_OPTIONS,
  MAX_ROOM_PHOTOS,
  MAX_ROOM_SIZE_M2,
  MAX_MIN_NIGHTS,
  MAX_ROOM_SLEEPS,
  MAX_ROOM_TYPES,
  MAX_ROOMS_OF_TYPE,
  MAX_SEASONS,
  MAX_STAY_OPTIONS,
  MAX_STOP_MINUTES,
  MAX_TOUR_STOPS,
  MAX_TRIP_HOURS,
  MAX_CAR_BAGS,
  MAX_CAR_PASSENGERS,
  MAX_ROUTE_MINUTES,
  MAX_ROUTES,
  MIN_ROUTE_MINUTES,
  MAX_VEHICLE_BAGS,
  MAX_VEHICLE_COUNT,
  MAX_VEHICLE_SEATS,
  MAX_VEHICLES,
  MENU_MAX,
  MENU_SECTION_NAME_MAX,
  MENU_TAX_CHOICES,
  NODE_TYPES,
  PARTICIPATION,
  PARTIES_RULES,
  PETS_RULES,
  PLACE_CATEGORIES,
  POINT_WORDS_MAX,
  PRICE_LEVELS,
  RESERVATION_CHOICES,
  ROUTES_SERVICE,
  SHADE_LEVELS,
  SMOKING_RULES,
  SOURCE_TYPES,
  TOUR_ENDS,
  TOUR_GUIDE_KIND,
  TRAIL_PLACE_ROLES,
  TRANSPORT_SERVICES,
  TRIP_WORDS_MAX,
  VENUES,
} from './model.ts';
import { seasonProblem, stayColumns, stayInputOf, stayOf, stayProblems } from './questions/stay.ts';
import {
  dishCount,
  restaurantColumns,
  restaurantInputOf,
  restaurantOf,
  restaurantProblems,
} from './questions/restaurant.ts';
import { STAY_BOOK_UNTIL_HOURS } from './questions/stayBooking.ts';
import { experienceOf, experienceProblems, tourOf, tourProblems } from './questions/tour.ts';
import {
  isBookedService,
  transportColumns,
  transportInputOf,
  transportOf,
  transportProblems,
} from './questions/transport.ts';

// ── Building blocks ─────────────────────────────────────────────────────────────────────────────

/** A field the form left empty arrives as null; text is trimmed. */
function emptyToNull(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToNull, schema.nullable());

const isBlankText = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v !== 'string' || v.trim() === ''));

const textObject = (max: number, required: boolean) =>
  z.strictObject({
    en: required
      ? z.string().trim().min(1, 'text_required').max(max, 'text_too_long')
      : z.string().trim().max(max, 'text_too_long'),
    ar: z.string().trim().max(max, 'text_too_long').optional(),
  });
/** Visitor-facing text that must be filled in (only `en` for now). */
const requiredText = (max: number) => textObject(max, true);
/** Visitor-facing text that may stay empty: an empty text is stored as null. */
const optionalText = (max: number) =>
  z.preprocess((value) => (isBlankText(value) ? null : value), textObject(max, false).nullable());

const UrlInput = z.url({ protocol: /^https?$/, error: 'url_invalid' }).max(2048, 'text_too_long');
const DateInput = z.iso.date({ error: 'date_invalid' });
const DateTimeInput = z.iso.datetime({ offset: false, error: 'datetime_invalid' });
const LngInput = z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid');
const LatInput = z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid');
const choice = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: 'choice_required' });

/**
 * The old provenance fields (source, link, verifier, date, confidence). Mohamad removed the sources system on 2026-11-07
 * (Q84): no form shows them and nothing requires them; they stay optional so older records keep their values.
 */
const provenanceInput = {
  source_id: optional(IdSchema),
  source_url: optional(UrlInput),
  verified_by: optional(z.string().max(120, 'text_too_long')),
  last_verified: optional(DateInput),
  confidence: z.preprocess((value) => value ?? 'needs_check', choice(CONFIDENCE_VALUES)),
};

const location = { lng: optional(LngInput), lat: optional(LatInput) };

/**
 * Contact and one price in JOD (in fils) with its unit (Q83; M2, migration 012): filled by a provider for their listing,
 * or by the dashboard.
 */
const contactAndPrice = {
  phone: optional(PhoneSchema),
  whatsapp: optional(PhoneSchema),
  price_fils: optional(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(10_000_000, 'number_invalid')),
  price_unit: optional(z.string().max(32, 'choice_required')),
};

/** A value of an open choice list (Q88): checked against the list by the API. */
const OptionValueInput = z
  .string({ error: 'choice_required' })
  .trim()
  .min(1, 'choice_required')
  .max(64, 'choice_required');

/** A restaurant's, a place to stay's or a transport's types (Part 5, Q144 B): up to MAX_KINDS; none is null. */
const OptionKindsInput = z.preprocess(
  (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
  z.array(OptionValueInput).max(MAX_KINDS, 'too_many_kinds').nullable(),
);

/** Several values of an open choice list (checked by the API); none chosen is stored as null. */
const OptionValuesInput = z.preprocess(
  (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
  z.array(OptionValueInput).max(40, 'choice_required').nullable(),
);

/**
 * A listing's details (B1, Q96, 2026-11-09): what is included and not included (the `included_item` list), the
 * languages it is offered in (`language`), and who can join. Filled by the provider in the app, or here.
 */
const listingDetailsInput = {
  included: OptionValuesInput,
  not_included: OptionValuesInput,
  languages: OptionValuesInput,
  wheelchair: optional(z.boolean()),
  stroller: optional(z.boolean()),
};

/**
 * A bookable listing's booking rules (C1, 2026-11-10; booking.ts): filled by the provider in the app, or here. Start
 * times are Petra time; none given is stored as null.
 */
const bookingInput = {
  booking_timing: optional(z.enum(BOOKING_TIMINGS, { error: 'choice_required' })),
  start_times: z.preprocess(
    (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
    z
      .array(z.string().trim().regex(START_TIME_PATTERN, 'time_invalid'))
      .max(MAX_START_TIMES, 'times_too_many')
      .nullable(),
  ),
  book_until_hours: optional(
    z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_BOOK_UNTIL_HOURS, 'number_invalid'),
  ),
  max_guests: optional(z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_GUESTS, 'number_invalid')),
  instant_confirm: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
  meeting_point: optionalText(MEETING_POINT_MAX),
  places: optional(z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_PLACES, 'number_invalid')),
  // Versions, children and cancellation (Stage F5; versions.ts): the first version's name, child price and group size,
  // the children's ages, the second and third versions, the cancellation rule (free until 24 hours before when none).
  version_name: optionalText(VERSION_NAME_MAX),
  child_price_fils: optional(
    z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_PRICE_FILS, 'number_invalid'),
  ),
  group_size: optional(z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_GUESTS, 'number_invalid')),
  child_age_from: optional(
    z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_CHILD_AGE, 'number_invalid'),
  ),
  child_age_to: optional(
    z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_CHILD_AGE, 'number_invalid'),
  ),
  versions: z.preprocess(
    (value) => (value === undefined || value === '' || (Array.isArray(value) && value.length === 0) ? null : value),
    // Stored as the provider's are: each version's name in its words object. Fields that do not fit how a version's
    // price counts are kept, and read as empty (versions.ts).
    VersionsInputSchema.nullable().transform((list) =>
      list ? list.map((v) => versionColumns(v, 'start_times')) : null,
    ),
  ),
  cancellation: z.preprocess(
    (value) => (value === undefined || value === null || value === '' ? 'free_24h' : value),
    CancellationSchema,
  ),
};

/** A spot on the map, [longitude, latitude]. */
const SpotInput = z.tuple([LngInput, LatInput]);

/** One stop of a tour (Stage F3, Q183): its name and its spot are needed, the minutes are not. */
const TourStopInput = z.strictObject({
  name: requiredText(120),
  location: z.tuple([LngInput, LatInput], { error: 'spot_needed' }),
  minutes: optional(
    z.int({ error: 'number_invalid' }).min(1, 'number_too_small').max(MAX_STOP_MINUTES, 'number_too_big'),
  ),
});

/** A tour's answers (Stage F3, Q182–Q184), every one optional: filled by the tour guide in the app, or here. */
const TourAnswersInput = z.strictObject({
  private: optional(z.boolean()),
  transport: OptionValuesInput,
  pickup: optional(z.boolean()),
  pickup_info: optionalText(200),
  end: optional(choice(TOUR_ENDS)),
  end_info: optionalText(200),
  end_location: optional(SpotInput),
  entry_ticket: optional(z.boolean()),
  fitness: optional(choice(FITNESS_LEVELS)),
  uneven: optional(z.boolean()),
  after_dark: optional(z.boolean()),
  bring: OptionValuesInput,
  not_suitable: OptionValuesInput,
  stops: z.preprocess(
    (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
    z.array(TourStopInput).max(MAX_TOUR_STOPS, 'too_many_stops').nullable(),
  ),
  trail_id: optional(IdSchema),
  // Food served, its sample menu in words and its dietary options (Stage F4, Q185–Q187, Q193).
  food: optional(z.boolean()),
  menu: optionalText(MENU_MAX),
  dietary: OptionValuesInput,
});

/** A Things To Do listing's answers (Stage F4, Q185–Q192): a tour's and its own. */
const ExperienceAnswersInput = TourAnswersInput.extend({
  venue: optional(choice(VENUES)),
  venue_info: optionalText(200),
  venue_location: optional(SpotInput),
  participation: optional(choice(PARTICIPATION)),
  led_by: optional(z.string().trim().min(1, 'choice_required').max(64, 'choice_required')),
});

const wholeInput = (min: number, max: number) =>
  optional(z.int({ error: 'number_invalid' }).min(min, 'number_invalid').max(max, 'number_invalid'));

/** One vehicle of a transport trip (Stage F7, Q212, Q218): its name in words and its numbers. */
const VehicleAnswersInput = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  name: optionalText(VERSION_NAME_MAX),
  seats: wholeInput(1, MAX_VEHICLE_SEATS),
  bags: wholeInput(0, MAX_VEHICLE_BAGS),
  child_seats: wholeInput(0, MAX_CHILD_SEATS),
  air_con: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
  wheelchair: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
  count: wholeInput(1, MAX_VEHICLE_COUNT),
  price_fils: wholeInput(0, MAX_PRICE_FILS),
});

/** A route's meeting or drop-off point (Stage H, Q327): the driver's words and its pin, in Jordan when published. */
const RoutePointAnswersInput = z.strictObject({
  words: requiredText(POINT_WORDS_MAX),
  lng: LngInput,
  lat: LatInput,
});

/** One of the new Driver's routes (Stage H, Q319): its two places in words, its prices, its time and its points. */
const RouteAnswersInput = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  from: optionalText(POINT_WORDS_MAX),
  to: optionalText(POINT_WORDS_MAX),
  car_fils: wholeInput(0, MAX_PRICE_FILS),
  seat_fils: wholeInput(0, MAX_PRICE_FILS),
  minutes: wholeInput(MIN_ROUTE_MINUTES, MAX_ROUTE_MINUTES),
  meeting: optional(RoutePointAnswersInput),
  dropoff: optional(RoutePointAnswersInput),
});

/**
 * A transport trip's answers (Stage F7, Q212–Q218): filled by the driver in the app, or here. Kept as the app keeps
 * them: only what the service uses (questions/transport.ts, transportColumns). The new Driver's (Stage H) too: its
 * rides, routes, car and features.
 */
const TransportAnswersInput = z
  .strictObject({
    service: optional(choice(TRANSPORT_SERVICES)),
    from: optionalText(TRIP_WORDS_MAX),
    to: optionalText(TRIP_WORDS_MAX),
    both_ways: optional(z.boolean()),
    area: optionalText(TRIP_WORDS_MAX),
    drive_min: wholeInput(1, MAX_DRIVE_MIN),
    min_hours: wholeInput(1, MAX_TRIP_HOURS),
    day_hours: wholeInput(1, MAX_DAY_HOURS),
    vehicles: z.preprocess(
      (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
      z
        .array(VehicleAnswersInput)
        .max(MAX_VEHICLES, 'too_many_vehicles')
        .refine((list) => new Set(list.map((v) => v.id)).size === list.length, 'value_invalid')
        .nullable(),
    ),
    private_rides: optional(z.boolean({ error: 'choice_required' })),
    shared_rides: optional(z.boolean({ error: 'choice_required' })),
    routes: z.preprocess(
      (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
      z
        .array(RouteAnswersInput)
        .max(MAX_ROUTES, 'too_many_routes')
        .refine((list) => new Set(list.map((r) => r.id)).size === list.length, 'value_invalid')
        .nullable(),
    ),
    passengers: wholeInput(1, MAX_CAR_PASSENGERS),
    large_bags: wholeInput(0, MAX_CAR_BAGS),
    small_bags: wholeInput(0, MAX_CAR_BAGS),
    features: z.preprocess(
      (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
      z
        .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
        .max(40, 'choice_required')
        .nullable(),
    ),
  })
  .transform((answers) => transportColumns(transportInputOf(answers)));

const listOf = <T extends z.ZodType>(item: T, max: number, error: string) =>
  z.preprocess((value) => value ?? [], z.array(item).max(max, error));
const OptionWord = z.string().trim().min(1, 'choice_required').max(64, 'choice_required');
const StayTimeInput = optional(z.string().regex(START_TIME_PATTERN, 'time_invalid'));

/** A room type's price for chosen dates (Q233, Stage F9): its first and last night, and its price per night. */
const SeasonAnswersInput = z.strictObject({
  from: DateInput,
  to: DateInput,
  price_fils: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_PRICE_FILS, 'number_invalid'),
});

/** One room type of a place to stay (Stage F8, Q220–Q226): its name in words, its numbers and its choices. */
const RoomAnswersInput = z
  .strictObject({
    id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
    name: optionalText(VERSION_NAME_MAX),
    count: wholeInput(1, MAX_ROOMS_OF_TYPE),
    whole_place: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
    bedrooms: wholeInput(1, MAX_BEDROOMS),
    beds: listOf(
      z.strictObject({
        type: OptionWord,
        count: z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_BEDS_OF_TYPE, 'number_invalid'),
      }),
      MAX_BED_KINDS,
      'too_many_beds',
    ),
    sleeps: wholeInput(1, MAX_ROOM_SLEEPS),
    max_adults: wholeInput(1, MAX_ROOM_SLEEPS),
    size_m2: wholeInput(1, MAX_ROOM_SIZE_M2),
    features: listOf(OptionWord, MAX_STAY_OPTIONS, 'choice_required'),
    breakfast: optional(choice(BREAKFAST_CHOICES)),
    extra_beds: wholeInput(0, MAX_EXTRA_BEDS),
    extra_bed_fils: wholeInput(0, MAX_PRICE_FILS),
    cribs: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
    photos: listOf(IdSchema, MAX_ROOM_PHOTOS, 'too_many_photos'),
    price_fils: wholeInput(0, MAX_PRICE_FILS),
    /** Booking (Stage F9): the fewest nights (Q235) and prices for chosen dates (Q233). */
    min_nights: optional(
      z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_MIN_NIGHTS, 'min_nights_too_many'),
    ),
    seasons: listOf(SeasonAnswersInput, MAX_SEASONS, 'too_many_seasons'),
  })
  .superRefine((room, ctx) => {
    // No more adults than the room type sleeps (Q221): typed wrong, so refused on Save (F8 try-out, 2026-11-26).
    if (typeof room.sleeps === 'number' && typeof room.max_adults === 'number' && room.max_adults > room.sleeps) {
      ctx.addIssue({ code: 'custom', path: ['max_adults'], message: 'number_too_big' });
    }
    // Prices for chosen dates (Q233): each ends on or after it starts, and none overlaps another.
    const season = seasonProblem(room.seasons);
    if (season) {
      const box = season.message === 'ends_before_start' ? 'to' : 'from';
      ctx.addIssue({ code: 'custom', path: ['seasons', season.index, box], message: season.message });
    }
  });

/**
 * A place to stay's answers (Stage F8, Q220–Q227): filled by the provider in the app, or here. Kept as the app keeps
 * them (questions/stay.ts, stayColumns).
 */
const StayAnswersInput = z
  .strictObject({
    check_in_from: StayTimeInput,
    check_in_until: StayTimeInput,
    check_out_until: StayTimeInput,
    facilities: listOf(OptionWord, MAX_STAY_OPTIONS, 'choice_required'),
    children: optional(choice(CHILDREN_RULES)),
    children_from_age: wholeInput(1, MAX_CHILD_FROM_AGE),
    pets: optional(choice(PETS_RULES)),
    smoking: optional(choice(SMOKING_RULES)),
    parties: optional(choice(PARTIES_RULES)),
    quiet_from: StayTimeInput,
    quiet_until: StayTimeInput,
    rooms: z.preprocess(
      (value) => (value === undefined || (Array.isArray(value) && value.length === 0) ? null : value),
      z
        .array(RoomAnswersInput)
        .max(MAX_ROOM_TYPES, 'too_many_rooms')
        .refine((list) => new Set(list.map((r) => r.id)).size === list.length, 'value_invalid')
        .nullable(),
    ),
  })
  .transform((answers) => stayColumns(stayInputOf(answers)));

/** One dish of a restaurant's menu (Stage F10, Q238): its words, its price as on the menu (optional) and its tags. */
const DishAnswersInput = z.strictObject({
  name: optionalText(DISH_NAME_MAX),
  description: optionalText(DISH_DESCRIPTION_MAX),
  price_fils: wholeInput(0, MAX_PRICE_FILS),
  dietary: listOf(OptionWord, MAX_RESTAURANT_OPTIONS, 'choice_required'),
});

/** A section of a restaurant's menu (Stage F10, Q238): its name and its dishes, in the restaurant's order. */
const MenuSectionAnswersInput = z.strictObject({
  name: optionalText(MENU_SECTION_NAME_MAX),
  dishes: listOf(DishAnswersInput, MAX_MENU_DISHES, 'too_many_dishes'),
});

/**
 * A restaurant's answers (Stage F10, Q238–Q245): filled by the owner in the app, or here. Kept as the app keeps them
 * (questions/restaurant.ts, restaurantColumns).
 */
const RestaurantAnswersInput = z
  .strictObject({
    meals: listOf(OptionWord, MAX_RESTAURANT_OPTIONS, 'choice_required'),
    price_level: optional(choice(PRICE_LEVELS)),
    features: listOf(OptionWord, MAX_RESTAURANT_OPTIONS, 'choice_required'),
    dietary: listOf(OptionWord, MAX_RESTAURANT_OPTIONS, 'choice_required'),
    alcohol: optional(choice(ALCOHOL_CHOICES)),
    reservations: optional(choice(RESERVATION_CHOICES)),
    menu_tax: optional(choice(MENU_TAX_CHOICES)),
    menu: listOf(MenuSectionAnswersInput, MAX_MENU_SECTIONS, 'too_many_sections').refine(
      (sections) => dishCount(sections) <= MAX_MENU_DISHES,
      'too_many_dishes',
    ),
  })
  .transform((answers) => restaurantColumns(restaurantInputOf(answers)));

/**
 * A listing's answers to its category's own questions (Stage F3 onwards, migration 032): a tour's, a Things To Do's, a
 * transport trip's (Stage F7), a place to stay's (Stage F8), a restaurant's (Stage F10).
 */
const DetailsInput = z.preprocess(
  (value) => (value === undefined || value === '' ? null : value),
  z
    .strictObject({
      tour: optional(TourAnswersInput),
      experience: optional(ExperienceAnswersInput),
      transport: optional(TransportAnswersInput),
      stay: optional(StayAnswersInput),
      restaurant: optional(RestaurantAnswersInput),
    })
    .nullable(),
);

/**
 * A transport trip's booking rules (Stage F7, Q215, Q156): as an activity's, without a meeting point, places or most
 * guests: set pickup times or any time in its hours, book until, confirmed at once, its cancellation rule.
 */
const tripBookingInput = {
  booking_timing: bookingInput.booking_timing,
  start_times: bookingInput.start_times,
  book_until_hours: bookingInput.book_until_hours,
  instant_confirm: bookingInput.instant_confirm,
  cancellation: bookingInput.cancellation,
};

/** At set start times: at least one time. */
function startTimesGiven(value: { booking_timing: string | null; start_times: string[] | null }, ctx: Refinement) {
  if (value.booking_timing === 'start_times' && (value.start_times ?? []).length === 0) {
    ctx.addIssue({ code: 'custom', path: ['start_times'], message: 'times_needed' });
  }
}

/** "Recommended for You" on the app's Home (Q67): a tick box, off unless ticked. */
const recommended = z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' }));

// ── Opening hours and repeats (task 1.6) ────────────────────────────────────────────────────────
// Structure only: every time is typed by an editor from a source (CLAUDE.md: invent nothing).

export const WEEK_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TimeInput = z.string().regex(TIME, 'time_invalid');

/** One day: closed, open from–to, or not known (null). */
const DayHoursInput = z.union([z.literal('closed'), z.strictObject({ open: TimeInput, close: TimeInput }), z.null()]);

/**
 * Opening hours: one or more periods of the year (for example summer and winter), each with its week. A period without
 * dates applies all year. The note holds exceptions in words (holidays, Ramadan hours), with the source.
 */
export const HoursInputSchema = z.strictObject({
  periods: z
    .array(
      z.strictObject({
        label: optionalText(80),
        from: optional(z.string().regex(MONTH_DAY, 'month_day_invalid')),
        to: optional(z.string().regex(MONTH_DAY, 'month_day_invalid')),
        days: z.strictObject(
          Object.fromEntries(WEEK_DAYS.map((d) => [d, DayHoursInput])) as Record<WeekDay, typeof DayHoursInput>,
        ),
      }),
    )
    .min(1, 'hours_empty')
    .max(6, 'hours_too_many'),
  note: optionalText(1000),
});
export type HoursInput = z.infer<typeof HoursInputSchema>;

/** A repeating event: on these week days (or every day), between two dates, at these times. */
export const RecurrenceInputSchema = z
  .strictObject({
    freq: choice(['daily', 'weekly'] as const),
    days: z.array(choice(WEEK_DAYS)).max(7),
    from: optional(DateInput),
    until: optional(DateInput),
    start_time: TimeInput,
    end_time: optional(TimeInput),
  })
  .superRefine((value, ctx) => {
    if (value.freq === 'weekly' && value.days.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['days'], message: 'days_required' });
    }
    if (value.from && value.until && value.until < value.from) {
      ctx.addIssue({ code: 'custom', path: ['until'], message: 'ends_before_start' });
    }
  });
export type RecurrenceInput = z.infer<typeof RecurrenceInputSchema>;

/** Where an alert applies (task 1.6): the whole district, or chosen trails and segments. */
const AlertScopeInput = z.union([
  z.strictObject({ district: z.literal(true) }),
  z
    .strictObject({ trails: z.array(IdSchema).max(500), edges: z.array(IdSchema).max(5000) })
    .refine((v) => v.trails.length + v.edges.length > 0, 'scope_empty'),
]);

type Refinement = z.core.$RefinementCtx;

/** A location is both numbers or neither. */
function locationComplete(value: { lng: number | null; lat: number | null }, ctx: Refinement) {
  if ((value.lng === null) !== (value.lat === null)) {
    ctx.addIssue({ code: 'custom', path: [value.lng === null ? 'lng' : 'lat'], message: 'location_incomplete' });
  }
}

/** A price is the amount and its unit, or neither. */
function priceComplete(value: { price_fils: number | null; price_unit: string | null }, ctx: Refinement) {
  if ((value.price_fils === null) !== (value.price_unit === null)) {
    ctx.addIssue({
      code: 'custom',
      path: [value.price_fils === null ? 'price_fils' : 'price_unit'],
      message: 'price_incomplete',
    });
  }
}

function endsAfterStart(value: { starts_at: string | null; ends_at: string | null }, ctx: Refinement) {
  if (value.starts_at && value.ends_at && Date.parse(value.ends_at) < Date.parse(value.starts_at)) {
    ctx.addIssue({ code: 'custom', path: ['ends_at'], message: 'ends_before_start' });
  }
}

// ── What each form may send ─────────────────────────────────────────────────────────────────────
// IDs, status and bookkeeping are set by the API. Trail totals are computed from segments (task 1.5).
// Fields that arrive later: photos, audio, hours, event repeats and links between records (1.6), alert scope (1.6).

export const PlaceInputSchema = z
  .strictObject({
    name: requiredText(200),
    summary: optionalText(600),
    description: optionalText(20000),
    category: choice(PLACE_CATEGORIES),
    ...location,
    official_url: optional(UrlInput),
    hours: optional(HoursInputSchema),
    ticket_info: optionalText(2000),
    /**
     * An Archaeological Site's or Viewpoint's own "Time to allow" in trip plans, in minutes (Stage G1, Q291); empty uses
     * its category's time from Settings → Trip planner.
     */
    visit_min: optional(z.int({ error: 'number_invalid' }).min(5, 'number_too_small').max(600, 'number_too_big')),
    recommended,
    ...contactAndPrice,
    /** A restaurant's price range in words (Q83). */
    price_info: optionalText(200),
    /** Restaurants and places to stay: their type, from an open list (Q88); the first of `kinds` (Part 5). */
    kind: optional(OptionValueInput),
    /** Up to 3 types (Part 5, Q144 B): `kind` follows the first. */
    kinds: OptionKindsInput,
    /** A place to stay's answers and room types (Stage F8), a restaurant's (Stage F10): the API keeps each for its own. */
    details: DetailsInput,
    /**
     * A place to stay's booking (Stage F9; Q230, Q156): confirmed at once or by the place within 24 hours, the last
     * booking for a night (0: until check-in closes; or 6, 24 or 48 hours before check-in), and its cancellation rule.
     */
    instant_confirm: z.preprocess((value) => value ?? false, z.boolean({ error: 'choice_required' })),
    book_until_hours: z.preprocess(
      (value) => value ?? 0,
      z
        .int({ error: 'choice_required' })
        .refine((hours) => (STAY_BOOK_UNTIL_HOURS as readonly number[]).includes(hours), 'choice_required'),
    ),
    cancellation: z.preprocess(
      (value) => value ?? 'free_24h',
      z.enum(STAY_CANCELLATIONS, { error: 'choice_required' }),
    ),
    ...listingDetailsInput,
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    locationComplete(value, ctx);
    priceComplete(value, ctx);
  });

export const EventInputSchema = z
  .strictObject({
    title: requiredText(200),
    description: optionalText(20000),
    starts_at: optional(DateTimeInput),
    ends_at: optional(DateTimeInput),
    recurrence: optional(RecurrenceInputSchema),
    place_id: optional(IdSchema),
    ...location,
    booking_url: optional(UrlInput),
    price_info: optionalText(2000),
    recommended,
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    locationComplete(value, ctx);
    endsAfterStart(value, ctx);
  });

export const ActivityInputSchema = z
  .strictObject({
    title: requiredText(200),
    description: optionalText(20000),
    kind: OptionValueInput,
    provider: optional(z.string().max(200, 'text_too_long')),
    duration_min: optional(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(100000, 'number_invalid')),
    place_id: optional(IdSchema),
    ...location,
    booking_url: optional(UrlInput),
    price_info: optionalText(2000),
    recommended,
    ...contactAndPrice,
    website: optional(UrlInput),
    hours: optional(HoursInputSchema),
    ...listingDetailsInput,
    ...bookingInput,
    details: DetailsInput,
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    locationComplete(value, ctx);
    priceComplete(value, ctx);
    startTimesGiven(value, ctx);
  });

export const AmenityInputSchema = z
  .strictObject({
    type: choice(AMENITY_TYPES),
    name: requiredText(200),
    ...location,
    hours: optional(HoursInputSchema),
    notes: optionalText(2000),
    recommended,
    ...contactAndPrice,
    website: optional(UrlInput),
    /** Transport services: their type, from an open list (Q88); the first of `kinds` (Part 5). */
    kind: optional(OptionValueInput),
    /** Up to 3 types (Part 5, Q144 B): `kind` follows the first. */
    kinds: OptionKindsInput,
    ...listingDetailsInput,
    /** A transport trip's answers and booking rules (Stage F7): empty for the other services. */
    details: DetailsInput,
    ...tripBookingInput,
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    locationComplete(value, ctx);
    priceComplete(value, ctx);
    startTimesGiven(value, ctx);
  });

export const AlertInputSchema = z
  .strictObject({
    type: choice(ALERT_TYPES),
    severity: choice(ALERT_SEVERITIES),
    title: requiredText(200),
    message: requiredText(5000),
    scope: AlertScopeInput.default({ district: true }),
    starts_at: optional(DateTimeInput),
    ends_at: optional(DateTimeInput),
    ...provenanceInput,
  })
  .superRefine(endsAfterStart);

/** A date that must be filled in (an offer's last day). */
const RequiredDateInput = z.preprocess(
  emptyToNull,
  z.iso.date({ error: (issue) => (issue.input === null ? 'date_required' : 'date_invalid') }),
);

/** An offer (Q66, Q75): from one restaurant, place to stay or experience; the place's kind is checked by the API. */
export const OfferInputSchema = z
  .strictObject({
    title: requiredText(120),
    details: optionalText(2000),
    place_id: optional(IdSchema),
    activity_id: optional(IdSchema),
    starts_on: optional(DateInput),
    ends_on: RequiredDateInput,
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    if (value.place_id === null && value.activity_id === null) {
      ctx.addIssue({ code: 'custom', path: ['place_id'], message: 'offer_provider_missing' });
    }
    if (value.place_id !== null && value.activity_id !== null) {
      ctx.addIssue({ code: 'custom', path: ['activity_id'], message: 'offer_provider_both' });
    }
    if (value.starts_on && value.ends_on < value.starts_on) {
      ctx.addIssue({ code: 'custom', path: ['ends_on'], message: 'ends_before_start' });
    }
  });

export const TrailInputSchema = z.strictObject({
  name: requiredText(200),
  summary: optionalText(600),
  difficulty: optional(choice(DIFFICULTIES)),
  needs_guide: optional(z.boolean()),
  needs_extra_ticket: optional(z.boolean()),
  ...provenanceInput,
});

/**
 * A safe point (Q139, Q22): high ground marked on the Safe points page. Its spot is required; it must lie inside the
 * district to be published, like everything in the app.
 */
export const SafePointInputSchema = z.strictObject({
  name: requiredText(200),
  notes: optionalText(2000),
  lng: z.number({ error: 'location_missing' }).min(-180, 'lng_invalid').max(180, 'lng_invalid'),
  lat: z.number({ error: 'location_missing' }).min(-90, 'lat_invalid').max(90, 'lat_invalid'),
  photo_media_id: optional(IdSchema),
  ...provenanceInput,
});

/**
 * The content types the dashboard edits, in menu order. The key is the table name.
 * `title` is the field shown in lists and in the change log.
 */
export const CONTENT_TYPES = {
  trails: { input: TrailInputSchema, title: 'name', location: false },
  places: { input: PlaceInputSchema, title: 'name', location: true },
  events: { input: EventInputSchema, title: 'title', location: true },
  activities: { input: ActivityInputSchema, title: 'title', location: true },
  amenities: { input: AmenityInputSchema, title: 'name', location: true },
  alerts: { input: AlertInputSchema, title: 'title', location: false },
  offers: { input: OfferInputSchema, title: 'title', location: false },
  safe_points: { input: SafePointInputSchema, title: 'name', location: true },
} as const;

export type ContentType = keyof typeof CONTENT_TYPES;
export const CONTENT_TYPE_NAMES = Object.keys(CONTENT_TYPES) as ContentType[];
export const isContentType = (value: string): value is ContentType => Object.hasOwn(CONTENT_TYPES, value);
export type ContentInput<T extends ContentType> = z.infer<(typeof CONTENT_TYPES)[T]['input']>;

/** The record each content type stores. */
export interface ContentRecords {
  trails: Trail;
  places: Place;
  events: ContentEvent;
  activities: Activity;
  amenities: Amenity;
  alerts: Alert;
  offers: Offer;
  safe_points: SafePoint;
}
export type ContentRecord = ContentRecords[ContentType];

/** The fields a form edits, for a content type. */
export const editableFields = (type: ContentType): string[] => Object.keys(CONTENT_TYPES[type].input.shape);

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

/** POST /content/:type (create) and POST /content/:type/:id (save). `data` is checked against the type's input. */
export const CreateContentRequestSchema = z.strictObject({ data: z.unknown() });
export const SaveContentRequestSchema = z.strictObject({
  revision: z.int().min(1),
  data: z.unknown(),
});
/** POST /content/:type/:id/:action. The revision is the one the person saw, so nobody acts on a version they did not see. */
export const ContentActionRequestSchema = z.strictObject({
  revision: z.int().min(1),
  note: optional(z.string().max(1000, 'text_too_long')),
});

export const SourceInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'text_required').max(200, 'text_too_long'),
  type: choice(SOURCE_TYPES),
  url: optional(UrlInput),
  terms_reviewed_at: optional(DateInput),
  notes: optional(z.string().max(5000, 'text_too_long')),
});
export type SourceInput = z.infer<typeof SourceInputSchema>;
export const CreateSourceRequestSchema = z.strictObject({ data: z.unknown() });
/** Sources have no revision number; the time of the version the person saw serves instead. */
export const SaveSourceRequestSchema = z.strictObject({
  updated_at: z.iso.datetime({ offset: false }),
  data: z.unknown(),
});

// ── Status workflow (Q52) ───────────────────────────────────────────────────────────────────────

export const CONTENT_ACTIONS = ['submit', 'withdraw', 'send_back', 'publish', 'discard'] as const;
export type ContentAction = (typeof CONTENT_ACTIONS)[number];

interface Transition {
  readonly from: readonly ContentStatus[];
  readonly to: ContentStatus;
  readonly permission: Permission;
  /** Only when a published version exists (it is what the record returns to). */
  readonly needsLive?: boolean;
}

/**
 * - submit: an editor sends a draft for review.
 * - withdraw: an editor takes it back to draft.
 * - send_back: the owner returns it to draft, with a note.
 * - publish: the owner publishes (from review, or a draft of his own).
 * - discard: throw away unpublished changes; the record returns to its published version.
 *
 * There is no archive (Q90, Mohamad 2026-11-07): the owner deletes a record permanently (POST /content/:type/:id/delete,
 * permission content.delete), after the dashboard asks once more.
 */
export const TRANSITIONS: Record<ContentAction, Transition> = {
  submit: { from: ['draft'], to: 'in_review', permission: 'content.submit_for_review' },
  withdraw: { from: ['in_review'], to: 'draft', permission: 'content.edit' },
  send_back: { from: ['in_review'], to: 'draft', permission: 'content.publish' },
  publish: { from: ['draft', 'in_review'], to: 'published', permission: 'content.publish' },
  discard: { from: ['draft', 'in_review'], to: 'published', permission: 'content.edit', needsLive: true },
};

/** The actions a role may take on a record in this status. `live`: a published version exists. */
export function allowedActions(role: Role, status: ContentStatus, live: boolean): ContentAction[] {
  const actions = CONTENT_ACTIONS.filter((action) => {
    const t = TRANSITIONS[action];
    return t.from.includes(status) && can(role, t.permission) && (!t.needsLive || live);
  });
  // The owner sends back (with a note) rather than withdraws.
  return actions.includes('send_back') ? actions.filter((action) => action !== 'withdraw') : actions;
}

/** Saving a published record makes a draft of the change. */
export const canEdit = (role: Role, _status: ContentStatus): boolean => can(role, 'content.edit');

// ── Checks before publishing ────────────────────────────────────────────────────────────────────

export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

export interface PublishContext {
  /** The type of the record's source, or null when it has none. */
  readonly sourceType: SourceType | null;
  /** Trails only: how many segments the trail has. */
  readonly segmentCount?: number;
  /** Trails only: some point of the route lies outside Petra District. */
  readonly routeOutside?: boolean;
  /** Places, experiences and services: the gallery in order (task 1.6; M2.4). */
  readonly gallery?: readonly { readonly origin: string; readonly hasAlt: boolean }[];
  /** Offers only: whether the restaurant, place to stay or experience it comes from is in the app. */
  readonly providerLive?: boolean;
  /** Offers only: today's date in Petra (YYYY-MM-DD). */
  readonly today?: string;
  /**
   * A provider's listing whose business needs a checked licence document first (Stage F6, Q204, Q211): a new listing on
   * Tour Guides, Transportation or Accommodation, or any of a business whose listings are out of the app.
   */
  readonly documentsMissing?: boolean;
}

function findTbd(value: unknown, path: string, found: FieldProblem[]) {
  if (typeof value === 'string') {
    if (value.includes(TBD_MARKER)) found.push({ field: path, message: 'tbd_present' });
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => findTbd(item, `${path}.${i}`, found));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) findTbd(item, `${path}.${key}`, found);
  }
}

const isBlank = (value: unknown) => value === null || value === undefined || value === '';

/**
 * True when a record's location (if it has one) lies inside Petra District or on its line (CLAUDE.md: scope).
 * Records without a location are not outside.
 */
export function locationInDistrict(record: Readonly<Record<string, unknown>>): boolean {
  const { lng, lat } = record;
  if (typeof lng !== 'number' || typeof lat !== 'number') return true;
  return containsPosition(PETRA_DISTRICT, [lng, lat]);
}

/**
 * Why a record cannot be published yet; empty when it can. The full content-pack checks follow in task 1.7.
 *
 * Alerts are safety: they are never blocked by these content rules (docs/DATA_MODEL.md → alerts).
 */
/** The first version's own limits, which publishing left to the booking rules before F5. */
const FIRST_VERSION_LIMITS = new Set(['max_guests', 'places', 'start_times', 'group_size', 'duration_min']);

export function publishProblems(
  type: ContentType,
  record: Readonly<Record<string, unknown>>,
  context: PublishContext,
): FieldProblem[] {
  if (type === 'alerts') return [];
  const problems: FieldProblem[] = [];
  // No source or verification is required (Mohamad, 2026-11-07, Q84: the sources system is removed).
  // A place or a service without a location cannot be shown on the map. A transport service may have none: a driver
  // works across the district (M2; it shows in the Transportation list, not on the map).
  const locationNeeded = type === 'places' || (type === 'amenities' && record.type !== 'transport');
  if (locationNeeded && isBlank(record.lng)) {
    problems.push({ field: 'lng', message: 'location_missing' });
  }
  // Everything in the app lies inside Petra District: a tour's stops and end too (Stage F3), and a provider's words
  // there carry no contact (Q89).
  if (!locationInDistrict(record)) problems.push({ field: 'lng', message: 'outside_boundary' });
  if (type === 'activities') {
    const contact = typeof record.provider_id === 'string';
    if (record.kind === TOUR_GUIDE_KIND) problems.push(...tourProblems(tourOf(record), 'details.tour', { contact }));
    else problems.push(...experienceProblems(experienceOf(record), 'details.experience', { contact }));
    // A bookable listing's versions (Stage F5): names once there are several, each further version whole, the
    // children's ages for a child price. The first version's own limits stay as they were: a group price without its
    // group size can be published, and booking it waits until it is set (Q195).
    if (record.booking_timing) {
      problems.push(...versionProblems(record).filter((p) => !FIRST_VERSION_LIMITS.has(p.field)));
    }
    // How long it takes (Q292, Stage G1): trip plans fit it in without overlapping the next stop.
    if (!(typeof record.duration_min === 'number' && record.duration_min > 0)) {
      problems.push({ field: 'duration_min', message: 'number_required' });
    }
  }
  // A transport trip (Stage F7): what its service needs, no contact details in a provider's words, and, when visitors
  // book it, its booking rules (Q215). A record without answers (made before F7, or Petra City's own) is not booked in
  // the app, as before.
  const transport = type === 'amenities' && record.type === 'transport' ? transportOf(record) : null;
  if (transport) {
    const contact = typeof record.provider_id === 'string';
    problems.push(...transportProblems(transport, 'details.transport', { contact }));
    if (isBookedService(transport.service)) {
      if (isBlank(record.booking_timing)) problems.push({ field: 'booking_timing', message: 'choice_required' });
      else if (record.booking_timing === 'opening_hours' && isBlank(record.hours)) {
        problems.push({ field: 'hours', message: 'hours_needed' });
      } else if (
        record.booking_timing === 'start_times' &&
        !(Array.isArray(record.start_times) && record.start_times.length > 0)
      ) {
        problems.push({ field: 'start_times', message: 'times_needed' });
      }
      if (typeof record.book_until_hours !== 'number') {
        problems.push({ field: 'book_until_hours', message: 'number_required' });
      }
    }
    // The new Driver (Stage H): visitors pick a pickup time in its working hours (design board 8).
    if (transport.service === ROUTES_SERVICE && isBlank(record.hours)) {
      problems.push({ field: 'hours', message: 'hours_needed' });
    }
  }
  // A place to stay's answers (Stage F8): check-in and check-out and its room types, no contact details in a provider's
  // words. A record without answers (live before F8, or Petra City's own) keeps its price and hours, as before.
  const stay = type === 'places' && record.category === 'accommodation' ? stayOf(record) : null;
  if (stay) problems.push(...stayProblems(stay, 'details.stay', { contact: typeof record.provider_id === 'string' }));
  // A restaurant's menu (Stage F10): each section named and with a dish, each dish named, no contact details in a
  // provider's words (Q89). Every other answer is optional.
  const restaurant = type === 'places' && record.category === 'food' ? restaurantOf(record) : null;
  if (restaurant) {
    problems.push(
      ...restaurantProblems(restaurant, 'details.restaurant', { contact: typeof record.provider_id === 'string' }),
    );
  }
  if (type === 'events' && isBlank(record.starts_at) && isBlank(record.recurrence)) {
    problems.push({ field: 'starts_at', message: 'starts_at_missing' });
  }
  if (type === 'trails' && (context.segmentCount ?? 0) === 0) {
    problems.push({ field: 'segments', message: 'segments_missing' });
  }
  if (type === 'trails' && context.routeOutside) problems.push({ field: 'segments', message: 'outside_boundary' });
  // An offer shows in the app only with its provider, and only until its last day.
  if (type === 'offers' && context.providerLive === false) {
    problems.push({ field: record.activity_id ? 'activity_id' : 'place_id', message: 'provider_not_live' });
  }
  if (type === 'offers' && context.today && typeof record.ends_on === 'string' && record.ends_on < context.today) {
    problems.push({ field: 'ends_on', message: 'offer_ended' });
  }
  if (context.documentsMissing) problems.push({ field: 'provider_id', message: 'documents_not_checked' });
  // Every place opens with a real photo (CLAUDE.md: images). Experiences and services may have none (M2.4), but every
  // photo, wherever it is, has a description for screen readers (Mohamad, 2026-11-07).
  if (context.gallery) {
    if (type === 'places') {
      const first = context.gallery[0];
      if (!first) problems.push({ field: 'gallery', message: 'photo_missing' });
      else if (first.origin !== 'real_photo') problems.push({ field: 'gallery', message: 'first_photo_not_real' });
    }
    if (context.gallery.some((g) => !g.hasAlt)) problems.push({ field: 'gallery', message: 'alt_missing' });
  }
  // A provider's own words carry no phone number, link or email: visitors book in the app (Q89).
  if (typeof record.provider_id === 'string') {
    for (const field of LISTING_TEXT_FIELDS) {
      const value = record[field];
      const text = typeof value === 'string' ? value : (value as { en?: string } | null | undefined)?.en;
      if (contactInText(text)) problems.push({ field, message: 'contact_in_text' });
    }
  }
  for (const field of editableFields(type)) findTbd(record[field], field, problems);
  return problems;
}

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────

/** GET /content/:type → one line per record. */
export interface ContentListItem {
  readonly id: string;
  readonly title: string;
  readonly status: ContentStatus;
  /** A published version is in the app (or will be, at the next content pack). */
  readonly live: boolean;
  /**
   * A provider's published listing or offer that is out of the app because its business's 30 days for licence
   * documents are over (Stage F6, Q173): back, as it was, once one of its documents is checked.
   */
  readonly out_of_app: boolean;
  readonly confidence: (typeof CONFIDENCE_VALUES)[number];
  readonly last_verified: string | null;
  readonly updated_at: string;
  readonly updated_by_name: string | null;
  /** Places: their category; services: their type (what sorts them into the dashboard's pages). Others: null. */
  readonly group: string | null;
  /** A provider's listing or offer (M2): the business name. */
  readonly provider_name: string | null;
  /** The first photo (places, experiences, services), shown in the list and the cards (E3); null without one. */
  readonly photo_id: string | null;
  /** A provider's listing: its quality (Q94), as the provider sees it. Petra City's own records and offers: null. */
  readonly quality: QualityLevel | null;
  /**
   * A live listing on one of the five provider pages (Stage F2, Q181): its place in the Petra City order, as visitors
   * see it. Null for the other records and for a listing not in the app yet.
   */
  readonly rank: ListingRank | null;
}

/** Another listing of the same page ticked Recommended (Stage F2): named by the tick, with a link to it. */
export interface RecommendedPick {
  readonly type: ContentType;
  readonly id: string;
  readonly title: string;
}

/** The service provider who owns a listing or offer (M2), as the dashboard shows them. */
export interface ListingOwner {
  readonly id: string;
  readonly business_name: string;
  readonly category: ProviderCategory;
  /** approved, or rejected when Mohamad withdrew the approval. */
  readonly status: ProviderStatus;
  /** How to reach them: for the owner only (the applications hold people's phone numbers). */
  readonly contact: {
    readonly phone: string;
    readonly whatsapp: string | null;
    readonly account_name: string;
    readonly account_email: string;
  } | null;
}

/** GET /marketplace/listings: a provider's new listing, offer or change waiting for review (M2.2). */
export interface ListingToReview {
  readonly type: ContentType;
  readonly id: string;
  readonly title: string;
  /** A change to a listing already in the app; false for a new one. */
  readonly live: boolean;
  readonly provider_name: string;
  readonly provider_category: ProviderCategory;
  /** When the provider sent it (its last change). */
  readonly sent_at: string;
  /** Publishing waits for a checked licence document of its business (Stage F6, Q204). */
  readonly documents_needed: boolean;
}

/** GET /marketplace/listings: what waits for review (oldest first), and how many providers' listings and offers are live. */
export interface ListingsToReviewView {
  readonly items: readonly ListingToReview[];
  readonly live: number;
}

/** GET /content/:type/:id */
export interface ContentDetail<T extends ContentType = ContentType> {
  readonly record: ContentRecords[T];
  readonly live: boolean;
  /** Published, but out of the app for its business's licence documents (Stage F6, Q173), as in the list. */
  readonly out_of_app: boolean;
  /** The provider who owns it (their listing or offer); null for Petra City's own records. */
  readonly provider: ListingOwner | null;
  readonly created_by_name: string | null;
  readonly updated_by_name: string | null;
  /** What still stops publishing, for the version that is saved. */
  readonly problems: readonly FieldProblem[];
  /** The status actions the signed-in person may take now. */
  readonly actions: readonly ContentAction[];
  /** The signed-in person may delete it permanently (the owner, Q90). */
  readonly can_delete: boolean;
  readonly editable: boolean;
  /** A listing's days marked in its calendar from today (B2, set by the provider); null for other records. */
  readonly availability: readonly AvailabilityDay[] | null;
  /** A live listing on one of the five provider pages (Stage F2): its place in the Petra City order; else null. */
  readonly rank: ListingRank | null;
  /**
   * A listing on one of the five provider pages (Stage F2): the other listings of its page ticked Recommended (at most
   * 3 per page, Q171), as they are now in the dashboard; null for the other records.
   */
  readonly picks: readonly RecommendedPick[] | null;
}

type StatusCounts = Partial<Record<ContentStatus, number>>;

/**
 * GET /content/summary → how many records are in each status: per type, and for the tables shared between the
 * dashboard's pages (places, services) per group (their category or type).
 */
export interface ContentSummary {
  readonly types: Record<ContentType, StatusCounts>;
  readonly groups: Partial<Record<ContentType, Record<string, StatusCounts>>>;
}

/** GET /audit → one line of the change log. */
export interface ChangeLogEntry {
  readonly id: number;
  readonly at: string;
  readonly user_name: string | null;
  readonly action: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  /** The record's current title, when it still exists. */
  readonly title: string | null;
  /** For a save: which fields changed. */
  readonly fields: readonly string[];
  readonly note: string | null;
}

// ── Trail points and segments (task 1.5b) ───────────────────────────────────────────────────────
// Their shape comes from the route import (1.5a); here only their details are edited.

/** A point of the path network: what it is (stairs, viewpoint, safe high ground…), its name and notes. */
export const NodeInputSchema = z.strictObject({
  type: choice(NODE_TYPES),
  name: optionalText(200),
  notes: optionalText(2000),
  /** A real field photo (task 1.6). */
  photo_media_id: optional(IdSchema),
  ...provenanceInput,
});
export type NodeInput = z.infer<typeof NodeInputSchema>;

/**
 * A segment's details. Length is measured from the line, never typed. Ascent and descent start from the elevation
 * model (needs check); a value typed here replaces it (Q12: Mohamad confirms or corrects).
 */
export const EdgeInputSchema = z.strictObject({
  steps_count: optional(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(100000, 'number_invalid')),
  difficulty: optional(choice(DIFFICULTIES)),
  shade: optional(choice(SHADE_LEVELS)),
  stroller_ok: optional(z.boolean()),
  ascent_m: optional(z.number({ error: 'number_invalid' }).min(0, 'number_invalid').max(5000, 'number_invalid')),
  descent_m: optional(z.number({ error: 'number_invalid' }).min(0, 'number_invalid').max(5000, 'number_invalid')),
  notes: optionalText(2000),
  ...provenanceInput,
});
export type EdgeInput = z.infer<typeof EdgeInputSchema>;

export const PartSaveRequestSchema = z.strictObject({ revision: z.int().min(1), data: z.unknown() });
export const RevisionRequestSchema = z.strictObject({ revision: z.int().min(1) });

/** Add a point on a segment, where the editor clicked (the segment is split there). */
export const SplitEdgeRequestSchema = z.strictObject({
  revision: z.int().min(1),
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  type: choice(NODE_TYPES),
});

/** Owner only (Q52): close a segment for now, with a reason; open again later. */
export const CloseSegmentRequestSchema = z.strictObject({
  reason: requiredText(500),
  ends_at: optional(DateTimeInput),
});

export const TrailPlaceRequestSchema = z.strictObject({
  place_id: IdSchema,
  role: choice(TRAIL_PLACE_ROLES),
});

/** GET /trails/:id/places */
export interface TrailPlaceLink {
  readonly place_id: string;
  readonly role: (typeof TRAIL_PLACE_ROLES)[number];
  readonly title: string;
  readonly status: ContentStatus;
}

/** A closure as the editor sees it. */
export interface ClosureView {
  readonly id: string;
  readonly reason: string;
  readonly starts_at: string;
  readonly ends_at: string | null;
  readonly reopened_at: string | null;
  readonly created_by_name: string | null;
  /** Closed right now. */
  readonly active: boolean;
}

/** GET /trail-nodes/:id and /trail-edges/:id: the record and the trails that use it. */
export interface TrailPartDetail<T> {
  readonly record: T;
  readonly trails: readonly { readonly id: string; readonly title: string }[];
  readonly closures?: readonly ClosureView[];
}

// ── Photos and audio (task 1.6) ─────────────────────────────────────────────────────────────────
// Files are converted and compressed in the browser (CLAUDE.md: the server only receives finished files): photos to
// WebP, at most 2048 px on the long side. Each file is stored once, by its SHA-256 fingerprint (Q34).

/** Long side of a stored photo, in pixels. */
export const MAX_IMAGE_EDGE = 2048;
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 40 * 1024 * 1024;
/** Audio is uploaded as recorded or exported (already compressed); nothing is converted on the server. */
export const AUDIO_TYPES = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/ogg': 'ogg' } as const;
export const IMAGE_TYPES = { 'image/webp': 'webp' } as const;

/** What an editor writes about a photo or a recording. */
export const MediaInputSchema = z.strictObject({
  alt: optionalText(300),
  credit: optional(z.string().max(200, 'text_too_long')),
  ...provenanceInput,
});
export type MediaInput = z.infer<typeof MediaInputSchema>;

export const PlaceMediaLinkSchema = z.strictObject({
  media_id: IdSchema,
  role: choice(['gallery', 'audio_guide'] as const),
});
export const PlaceMediaOrderSchema = z.strictObject({ media_ids: z.array(IdSchema).max(100) });

/** A photo or recording as the dashboard shows it. */
export interface MediaView {
  readonly id: string;
  readonly kind: 'image' | 'audio';
  /** Served to signed-in editors by the API until it is published in a content pack. */
  readonly url: string;
  readonly mime: string;
  readonly bytes: number;
  readonly width: number | null;
  readonly height: number | null;
  readonly duration_s: number | null;
  readonly alt: string;
  readonly credit: string | null;
  readonly origin: 'real_photo' | 'ai_generated';
  readonly revision: number;
}

/** GET /places/:id/media */
export interface PlaceMediaView {
  readonly gallery: readonly MediaView[];
  readonly audio: readonly MediaView[];
}
