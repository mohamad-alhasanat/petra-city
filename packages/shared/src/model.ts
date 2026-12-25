// The data model (docs/DATA_MODEL.md, approved by Mohamad 2026-11-03, Q51): the allowed values and the
// zod schema of every table. One definition, used by the API and the dashboard. The database migrations
// (apps/api/src/migrations) create exactly these columns; a test checks that the two never drift apart.
//
// Records use the database's column names (snake_case). Times are ISO 8601 strings in UTC, dates are
// YYYY-MM-DD, coordinates are WGS84, lengths and elevations in meters, durations in minutes.
import { z } from 'zod';
import {
  BOOKING_CODE_PATTERN,
  BOOKING_STATUSES,
  BOOKING_TIMINGS,
  CANCELLATIONS,
  CANCELLED_BY,
  MAX_BOOK_UNTIL_HOURS,
  MAX_CHILD_AGE,
  MAX_GUESTS,
  MAX_PLACES,
  MAX_START_TIMES,
  MAX_VERSIONS,
  MEETING_POINT_MAX,
  PAYOUT_METHODS,
  PRICE_LINE_KINDS,
  REFUNDS,
  START_TIME_PATTERN,
  STAY_CANCELLATIONS,
  VERSION_ID_PATTERN,
  VERSION_NAME_MAX,
} from './booking.ts';
import { CONFIDENCE_VALUES } from './content-check.ts';
import { PAYMENT_COMPANIES, PAYMENT_KINDS, PAYMENT_STATUSES } from './payments.ts';
import { MAX_STARS, REVIEW_REASON_MAX, REVIEW_TEXT_MAX } from './review.ts';
import { ULID_PATTERN } from './ulid.ts';

// ── Allowed values ──────────────────────────────────────────────────────────────────────────────

/** Only `published` records enter the content pack. There is no archive: deleting is permanent (Q90). */
export const CONTENT_STATUSES = ['draft', 'in_review', 'published'] as const;
export const ROLES = ['owner', 'editor'] as const;
export const USER_STATUSES = ['invited', 'active', 'disabled'] as const;

export const PLACE_CATEGORIES = [
  'landmark',
  'village',
  'nature_viewpoint',
  'food',
  'accommodation',
  'visitor_center',
  'other',
] as const;
export const NODE_TYPES = [
  'junction',
  'stairs_start',
  'stairs_end',
  'viewpoint',
  'water',
  'toilet',
  'first_aid',
  'safe_high_ground',
  'ar_waypoint',
  /** Where the visitor can leave (Q62, task 3.4: Take me to the exit). */
  'exit',
] as const;
export const DIFFICULTIES = ['easy', 'moderate', 'hard'] as const;
export const SHADE_LEVELS = ['none', 'partial', 'full'] as const;
/** Whether a trail walks a shared segment from its `from` node to its `to` node, or the other way. */
export const SEGMENT_DIRECTIONS = ['forward', 'reverse'] as const;
export const TRAIL_PLACE_ROLES = ['start', 'along', 'end'] as const;
export const AMENITY_TYPES = [
  'toilet',
  'water',
  'first_aid',
  'atm',
  'pharmacy',
  'transport',
  'visitor_center',
  'sos',
] as const;
/** The built-in experience types (the open `activity_kind` choice list, Q88): Things To Do. */
export const ACTIVITY_KINDS = [
  'petra_by_night',
  'cooking',
  'turkish_bath',
  'bedouin_dinner',
  'horses',
  'craft_workshop',
  'siq_experience',
  'viator_tour',
] as const;
/**
 * The mark of a tour guide's tour (Q82): the app's Tour Guides category. Since Mohamad's rule of 2026-11-15 (Q149) it is
 * not an experience type: Tour Guides does not depend on the choice lists. It is set automatically on a tour guide's
 * listings and on the records made on the dashboard's Tour Guides page.
 */
export const TOUR_GUIDE_KIND = 'guided_tour';
/** The places an offer may come from (Q66, Q75): restaurants and places to stay. Experiences may have offers too. */
export const OFFER_PLACE_CATEGORIES = [
  'food',
  'accommodation',
] as const satisfies readonly (typeof PLACE_CATEGORIES)[number][];
/** What a listing's one price is for (Q83, Mohamad 2026-11-07): one price in JOD with its unit. */
export const PRICE_UNITS = ['person', 'night', 'trip', 'hour', 'group'] as const;
export const ALERT_TYPES = ['flood', 'heat', 'closure', 'other'] as const;
export const ALERT_SEVERITIES = ['info', 'warning', 'danger'] as const;
export const MEDIA_KINDS = ['image', 'audio'] as const;
export const MEDIA_ORIGINS = ['real_photo', 'ai_generated'] as const;
export const PLACE_MEDIA_ROLES = ['gallery', 'audio_guide'] as const;
/** Source types, highest priority first (docs/DATA_SOURCES.md). On a conflict, Mohamad decides. */
export const SOURCE_TYPES = ['field', 'official', 'licensed_guide', 'osm', 'viator', 'tripadvisor', 'google'] as const;
export const CONTENT_VERSION_STATUSES = ['building', 'published', 'failed'] as const;
/** Server errors counted daily from the access log (docs/HOSTING.md → Storage monitoring). */
export const COUNTED_ERROR_STATUSES = [503, 508] as const;

export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export type Role = (typeof ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];
export type SourceType = (typeof SOURCE_TYPES)[number];

/** Lower number = higher priority. */
export const sourcePriority = (type: SourceType): number => SOURCE_TYPES.indexOf(type) + 1;

// ── Building blocks ─────────────────────────────────────────────────────────────────────────────

export const IdSchema = z.string().regex(ULID_PATTERN, 'id_invalid');
export const DateTimeSchema = z.iso.datetime({ offset: false });
export const DateSchema = z.iso.date();
export const UrlSchema = z.url({ protocol: /^https?$/ }).max(2048);
const Sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);

/** Visitor-facing text. Only `en` is filled for now; `ar` is added later without a migration. */
export const LocalizedTextSchema = z.strictObject({ en: z.string(), ar: z.string().optional() });
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;

export const LngSchema = z.number().min(-180).max(180);
export const LatSchema = z.number().min(-90).max(90);

export const LineStringSchema = z.strictObject({
  type: z.literal('LineString'),
  coordinates: z.array(z.tuple([LngSchema, LatSchema])).min(2),
});

/** Opening hours (structure: HoursInputSchema in content.ts). */
export const HoursSchema = z.record(z.string(), z.unknown());

/** Where an alert applies: the whole district, or listed trails and segments. */
export const AlertScopeSchema = z.union([
  z.strictObject({ district: z.literal(true) }),
  z.strictObject({ trails: z.array(IdSchema), edges: z.array(IdSchema) }),
]);

/** The old provenance fields: hidden and optional since 2026-11-07 (Q84), kept for older records. */
export const provenanceShape = {
  source_id: IdSchema.nullable(),
  source_url: UrlSchema.nullable(),
  verified_by: z.string().max(120).nullable(),
  last_verified: DateSchema.nullable(),
  confidence: z.enum(CONFIDENCE_VALUES),
};

/** Workflow and bookkeeping: on every content record. `revision` stops silent overwrites. */
export const bookkeepingShape = {
  status: z.enum(CONTENT_STATUSES),
  created_by: IdSchema,
  updated_by: IdSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
  published_at: DateTimeSchema.nullable(),
  revision: z.int().min(1),
  /**
   * The record as it was last published (Q55, 2026-11-04): the content pack uses this copy, so the app keeps
   * the live version while a change waits for review. Null when the record is not live.
   */
  published_data: z.record(z.string(), z.unknown()).nullable(),
};

const contentRecord = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject({ id: IdSchema, ...shape, ...provenanceShape, ...bookkeepingShape });

/**
 * A record a service provider may own (M2, migration 012): their restaurants and places to stay, experiences and guided
 * tours, transport services and offers. A listing the provider created has no dashboard author (`created_by` empty).
 */
const listingRecord = <T extends z.ZodRawShape>(shape: T) =>
  z.strictObject({
    id: IdSchema,
    ...shape,
    ...provenanceShape,
    ...bookkeepingShape,
    created_by: IdSchema.nullable(),
    /** The provider who owns it (providers.id); null for Petra City's own records. */
    provider_id: IdSchema.nullable(),
    /** Why Mohamad sent the provider's listing or change back; shown to the provider, cleared when sent again. */
    review_note: z.string().max(1000).nullable(),
  });

// ── A listing's own questions (Stage F3 onwards) ───────────────────────────────────────────────

/** A tour's fitness levels (Stage F3): a built-in choice list (Q88), its words editable. */
export const FITNESS_LEVELS = ['easy', 'moderate', 'challenging'] as const;
/** Where a tour ends (Q184): back at its meeting point, or somewhere else with its own pin and words. */
export const TOUR_ENDS = ['meeting_point', 'elsewhere'] as const;
/** The most stops a tour lists (Stage F3). */
export const MAX_TOUR_STOPS = 20;
/** The most minutes at one stop (10 hours). */
export const MAX_STOP_MINUTES = 600;

/** How visitors take part in an experience (Stage F4, Q190): they do it themselves, watch it done, or both. */
export const PARTICIPATION = ['hands_on', 'watch', 'both'] as const;
/** Where an experience takes place (Q189): at its meeting point, or somewhere else with its own pin and words. */
export const VENUES = ['meeting_point', 'elsewhere'] as const;
/** The longest sample menu, in characters (Q186: one box of the provider's words). */
export const MENU_MAX = 1000;
/** The dietary options and who leads an experience: the approved plan's four each (Q187, Q191), open lists. */
export const DIETARY_OPTIONS = ['vegetarian', 'vegan', 'halal', 'gluten_free'] as const;
export const LED_BY_OPTIONS = ['guide', 'instructor', 'chef', 'host'] as const;

/** A spot on the map: [longitude, latitude] (WGS84). */
export const SpotSchema = z.tuple([LngSchema, LatSchema]);

/** One stop of a tour (Q183): its name, its own spot inside Petra District, and the minutes there when given. */
export const TourStopSchema = z.object({
  name: LocalizedTextSchema,
  location: SpotSchema,
  minutes: z.int().min(1).max(MAX_STOP_MINUTES).nullable(),
});
export type TourStop = z.infer<typeof TourStopSchema>;

/**
 * A tour's own answers (Stage F3; Mohamad, 2026-11-19, Q182–Q184), after Viator's Tour questions, in our own words.
 * Every one is optional (Q182 B): null is "not said", and the app shows only what is answered.
 */
export const TourAnswersSchema = z.object({
  /** Private: only the visitor's own group joins; shared: other visitors may join too. */
  private: z.boolean().nullable(),
  /** How visitors get around: values of the open `tour_transport` list. */
  transport: z.array(z.string().max(64)).nullable(),
  pickup: z.boolean().nullable(),
  /** Where visitors are picked up, in the provider's words (Q184). */
  pickup_info: LocalizedTextSchema.nullable(),
  end: z.enum(TOUR_ENDS).nullable(),
  /** When it ends somewhere else: where, in words, and its pin, so Go works there too (Q184). */
  end_info: LocalizedTextSchema.nullable(),
  end_location: SpotSchema.nullable(),
  /** The price includes each visitor's Petra entry ticket (Q161). */
  entry_ticket: z.boolean().nullable(),
  fitness: z.enum(FITNESS_LEVELS).nullable(),
  /** Steps, rocks or loose sand on the way. */
  uneven: z.boolean().nullable(),
  /** It runs after sunset, at least in part. */
  after_dark: z.boolean().nullable(),
  /** What to bring and who it is not suitable for: values of the open `bring_item` and `not_suitable` lists. */
  bring: z.array(z.string().max(64)).nullable(),
  not_suitable: z.array(z.string().max(64)).nullable(),
  /** In the order visitors go (Q183). */
  stops: z.array(TourStopSchema).max(MAX_TOUR_STOPS).nullable(),
  /** One of Petra City's published trails it follows: the app shows its length and climb from the field recording. */
  trail_id: IdSchema.nullable(),
  /**
   * Food is served (Stage F4, Q185, Q193): a meal, a tasting, or food visitors cook. With it only: the sample menu in
   * the provider's words (Q186) and the dietary needs it can meet, values of the open `dietary` list (Q187). Missing
   * from answers saved before F4: read as not said.
   */
  food: z.boolean().nullable().default(null),
  menu: LocalizedTextSchema.nullable().default(null),
  dietary: z.array(z.string().max(64)).nullable().default(null),
});
export type TourAnswers = z.infer<typeof TourAnswersSchema>;

/**
 * A Things To Do listing's answers (Stage F4; Mohamad, 2026-11-19, Q185–Q192): every tour question (Q188 B), food
 * included, and its own: where it takes place, how visitors take part and who leads it. All optional.
 */
export const ExperienceAnswersSchema = TourAnswersSchema.extend({
  /** At its meeting point, or somewhere else with its own words and pin, so Go works there too (Q189). */
  venue: z.enum(VENUES).nullable().default(null),
  venue_info: LocalizedTextSchema.nullable().default(null),
  venue_location: SpotSchema.nullable().default(null),
  participation: z.enum(PARTICIPATION).nullable().default(null),
  /** Who leads it on the day: a value of the open `led_by` list (Q191). */
  led_by: z.string().max(64).nullable().default(null),
});
export type ExperienceAnswers = z.infer<typeof ExperienceAnswersSchema>;

/**
 * What a transport listing offers (Stage F7; Mohamad, 2026-11-21, Q212, Q213): one service, chosen first. Visitors book
 * the first four in the app; rentals, buses sold per seat and luggage-only transfers are "not booked in the app" and
 * keep a price, a unit and hours, without Book. Built-in values the booking relies on, never a choice list.
 */
export const TRANSPORT_SERVICES = ['one_way', 'return', 'by_hour', 'full_day', 'routes', 'not_booked'] as const;
export type TransportService = (typeof TRANSPORT_SERVICES)[number];
/**
 * The trips with a driver visitors booked in the app from Stage F7 (Q213). The new Driver (Stage H, `routes`) replaces
 * them (Q317 A): no new listing chooses one, and their listings wait for their driver's routes.
 */
export const BOOKED_SERVICES = ['one_way', 'return', 'by_hour', 'full_day'] as const;
export type BookedService = (typeof BOOKED_SERVICES)[number];
/**
 * The new Driver (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339, design approved 2026-12-24): one vehicle
 * (Q307), private rides for the whole car and/or seats on shared departures (Q306, Q314), on up to 20 routes (Q319),
 * each one way (Q311), A to B only (Q318), with a fixed whole-car price and seat price in whole JOD (Q309, Q310), the
 * time it takes (Q322), and a meeting point and a drop-off point the driver sets in words and as an exact pin, anywhere
 * in Jordan (Q303, Q327, Q328). Visitors only see the points and book.
 */
export const ROUTES_SERVICE = 'routes' satisfies TransportService;
export const MAX_ROUTES = 20;
/** A route's time, in 30-minute steps (the design's stepper): from 30 minutes to 12 hours. */
export const ROUTE_MINUTES_STEP = 30;
export const MIN_ROUTE_MINUTES = 30;
export const MAX_ROUTE_MINUTES = 720;
/** The car's passengers (everyone, babies too, Q334 A) and its luggage space (Q325), as the design's steppers. */
export const MAX_CAR_PASSENGERS = 50;
export const MAX_CAR_BAGS = 30;
/**
 * A shared departure's deadline (Stage H3, Q312 A, Q323 A; design board 8's "Decided" stepper): how many hours before
 * it leaves its fewest passengers must have booked, in 6-hour steps from 6 to 72 hours, 24 to start with.
 */
export const DECIDE_HOURS_MIN = 6;
export const DECIDE_HOURS_MAX = 72;
export const DECIDE_HOURS_STEP = 6;
export const DECIDE_HOURS_START = 24;
/** A new departure's fewest passengers to start with (design board 8), never more than the car takes. */
export const MIN_PASSENGERS_START = 3;
/**
 * Where a shared departure stands (Stage H3): open for seats until its deadline; then it runs (its fewest passengers
 * booked) or it is cancelled (too few: everyone refunded in full, Q312 A; or the driver cancelled it, Q332 A).
 */
export const DEPARTURE_STATUSES = ['scheduled', 'runs', 'cancelled'] as const;
export type DepartureStatus = (typeof DEPARTURE_STATUSES)[number];
/** Who cancelled a departure: the driver (Q332 A), or its deadline with too few passengers (Q312 A). */
export const DEPARTURE_CANCELLED_BY = ['provider', 'minimum'] as const;
export type DepartureCancelledBy = (typeof DEPARTURE_CANCELLED_BY)[number];
/** The words of a meeting or drop-off point, and of a route's From and To. */
export const POINT_WORDS_MAX = 200;
/** A transport listing's vehicles, its versions (Q163, Q212): at most 3. */
export const MAX_VEHICLES = 3;
export const MAX_VEHICLE_SEATS = 60;
export const MAX_VEHICLE_BAGS = 60;
export const MAX_CHILD_SEATS = 10;
/** How many of one vehicle a driver has (canvas approved 2026-11-21: 1 to 20). */
export const MAX_VEHICLE_COUNT = 20;
/** The longest drive one way, in minutes (12 hours). */
export const MAX_DRIVE_MIN = 720;
/** By the hour: the most hours visitors book (Q217). A full day lasts at most MAX_DAY_HOURS. */
export const MAX_TRIP_HOURS = 12;
export const MAX_DAY_HOURS = 16;
/** The longest From, To or area, and the longest pickup or drop-off a visitor types (canvas: 200 characters). */
export const TRIP_WORDS_MAX = 200;
/** A flight number as visitors type it (Q219 B): letters and digits, e.g. "RJ 183". */
export const FLIGHT_MAX = 8;
export const FLIGHT_PATTERN = /^[A-Z0-9]{2,3} ?[0-9]{1,4}[A-Z]?$/;

/**
 * One of a transport listing's vehicles (Stage F7, Q212, Q218): its name, the passengers it takes (babies too), its
 * bags, the child seats the driver carries (free), air conditioning, wheelchair access, how many of it the driver has,
 * and its price for the whole vehicle (per trip, for there and back, per hour or for the day: the service says which,
 * Q159). Null is "not said yet" in a draft; sending needs every number.
 */
export const VehicleSchema = z.object({
  id: z.string().regex(VERSION_ID_PATTERN),
  name: LocalizedTextSchema.nullable(),
  seats: z.int().min(1).max(MAX_VEHICLE_SEATS).nullable(),
  bags: z.int().min(0).max(MAX_VEHICLE_BAGS).nullable(),
  child_seats: z.int().min(0).max(MAX_CHILD_SEATS).nullable(),
  air_con: z.boolean(),
  wheelchair: z.boolean(),
  count: z.int().min(1).max(MAX_VEHICLE_COUNT).nullable(),
  price_fils: z.int().min(0).nullable(),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

/**
 * A route's meeting point (A, where the car waits) or drop-off point (B, where visitors leave it), as the driver set it
 * (Q327, Q328): their words and the exact pin, anywhere in Jordan (Q303). Never a place on the Map tab or in search.
 */
export const RoutePointSchema = z.object({
  words: LocalizedTextSchema,
  lng: LngSchema,
  lat: LatSchema,
});
export type RoutePoint = z.infer<typeof RoutePointSchema>;

/**
 * One of the new Driver's routes (Stage H, Q319, Q322): From and To in the driver's words, the whole-car price and the
 * seat price in fils (whole JOD, Q310; each only when its ride is offered), the time it takes in minutes, and its two
 * points. Null is "not said yet" in a draft; sending needs what the rides offered use.
 */
export const RouteSchema = z.object({
  id: z.string().regex(VERSION_ID_PATTERN),
  from: LocalizedTextSchema.nullable(),
  to: LocalizedTextSchema.nullable(),
  car_fils: z.int().min(0).nullable(),
  seat_fils: z.int().min(0).nullable(),
  minutes: z.int().min(1).max(MAX_ROUTE_MINUTES).nullable(),
  meeting: RoutePointSchema.nullable(),
  dropoff: RoutePointSchema.nullable(),
});
export type Route = z.infer<typeof RouteSchema>;

/**
 * A transport listing's own answers (Stage F7; Mohamad, 2026-11-21, Q212–Q218, canvas approved the same day), after
 * Viator's Transport questions, in our own words: the service; a transfer's two ends in words, any place, never a pin
 * (Q158, Q214), and whether it runs both ways; by the hour or for a full day, the area served; the drive time one way
 * (a one-way trip keeps the vehicle twice that, Q216); the fewest hours (by the hour, Q217) or the day's hours (full
 * day); and the vehicles.
 */
export const TransportAnswersSchema = z.object({
  service: z.enum(TRANSPORT_SERVICES).nullable(),
  from: LocalizedTextSchema.nullable(),
  to: LocalizedTextSchema.nullable(),
  both_ways: z.boolean().nullable(),
  area: LocalizedTextSchema.nullable(),
  drive_min: z.int().min(1).max(MAX_DRIVE_MIN).nullable(),
  min_hours: z.int().min(1).max(MAX_TRIP_HOURS).nullable(),
  day_hours: z.int().min(1).max(MAX_DAY_HOURS).nullable(),
  vehicles: z.array(VehicleSchema).max(MAX_VEHICLES).nullable(),
  // The new Driver (Stage H, `routes`): the rides offered (Q306, Q314), the routes (Q319), the car's passengers and
  // luggage space (Q325), and its features (Q339). Missing in a listing saved before Stage H, which reads as not said.
  private_rides: z.boolean().nullable().optional(),
  shared_rides: z.boolean().nullable().optional(),
  routes: z.array(RouteSchema).max(MAX_ROUTES).nullable().optional(),
  passengers: z.int().min(1).max(MAX_CAR_PASSENGERS).nullable().optional(),
  large_bags: z.int().min(0).max(MAX_CAR_BAGS).nullable().optional(),
  small_bags: z.int().min(0).max(MAX_CAR_BAGS).nullable().optional(),
  features: z.array(z.string()).nullable().optional(),
});
export type TransportAnswers = z.infer<typeof TransportAnswersSchema>;

/**
 * Breakfast with a room type (Stage F8; Mohamad, 2026-11-24, Q223): included in the price, not served, or available
 * and paid at the place. Built-in values the Breakfast included filter relies on, never a choice list.
 */
export const BREAKFAST_CHOICES = ['included', 'not_served', 'paid_there'] as const;
export type BreakfastChoice = (typeof BREAKFAST_CHOICES)[number];
/** A place to stay's house rules (Stage F8, canvas board 1, approved 2026-11-25): built-in values, never choice lists. */
export const CHILDREN_RULES = ['any_age', 'from_age', 'adults_only'] as const;
export type ChildrenRule = (typeof CHILDREN_RULES)[number];
export const PETS_RULES = ['allowed', 'on_request', 'not_allowed'] as const;
export type PetsRule = (typeof PETS_RULES)[number];
export const SMOKING_RULES = ['not_allowed', 'some_areas'] as const;
export type SmokingRule = (typeof SMOKING_RULES)[number];
export const PARTIES_RULES = ['not_allowed', 'allowed'] as const;
export type PartiesRule = (typeof PARTIES_RULES)[number];
/** A place to stay's room types (Q220): at most 10. */
export const MAX_ROOM_TYPES = 10;
/** The plan's limits (approved 2026-11-25): rooms of one type, people a room sleeps, extra beds, bedrooms. */
export const MAX_ROOMS_OF_TYPE = 200;
export const MAX_ROOM_SLEEPS = 20;
export const MAX_EXTRA_BEDS = 4;
export const MAX_BEDROOMS = 10;
export const MAX_ROOM_SIZE_M2 = 1000;
/** The bed types one room type lists, and how many of one. */
export const MAX_BED_KINDS = 6;
export const MAX_BEDS_OF_TYPE = 20;
/** A room type's photos, picked from the listing's own (Q226). */
export const MAX_ROOM_PHOTOS = 3;
/** The most options one answer of a place to stay holds (its facilities, a room type's features). */
export const MAX_STAY_OPTIONS = 40;
/** "Children from a set age": the age, 1 to 17. */
export const MAX_CHILD_FROM_AGE = 17;
/**
 * Booking a place to stay (Stage F9; Mohamad, 2026-11-26, Q230–Q237): up to 30 nights and 5 rooms in one booking
 * (Q237); a room type's minimum of nights, 1 to 14 (Q235); up to 10 date ranges with their own price (Q233); babies are
 * under 2 (Q222).
 */
export const MAX_STAY_NIGHTS = 30;
export const MAX_STAY_ROOMS = 5;
export const MAX_MIN_NIGHTS = 14;
export const MAX_SEASONS = 10;
export const BABY_AGE_UNDER = 2;
/**
 * The first options of a place to stay's lists (Stage F8, Q224 A, canvas board 8, approved 2026-11-25): its facilities,
 * a room type's features and its bed types. Open lists: Mohamad renames, adds to or deletes them (migration 037).
 */
export const FACILITY_OPTIONS = [
  'wifi',
  'parking',
  'restaurant',
  'swimming_pool',
  'garden_or_terrace',
  'front_desk_24h',
  'luggage_storage',
  'laundry',
  'lift',
  'visitor_centre_shuttle',
] as const;
/**
 * The first options of a driver's Vehicle features and services (Stage H, Q339 A): the design's four, Child seat left
 * out (Q333 C). An open list: Mohamad renames, adds to or deletes them, and drivers add their own (Q143); migration 044.
 */
export const VEHICLE_FEATURE_OPTIONS = ['air_conditioning', 'wifi', 'usb_chargers', 'phone_holder'] as const;
export const ROOM_FEATURE_OPTIONS = [
  'private_bathroom',
  'shared_bathroom',
  'air_conditioning',
  'heating',
  'balcony_or_terrace',
  'kitchen',
  'fridge',
  'kettle',
  'tv',
  'wheelchair_room',
] as const;
export const BED_TYPE_OPTIONS = [
  'single_bed',
  'double_bed',
  'large_double_bed',
  'bunk_bed',
  'sofa_bed',
  'floor_mattress',
] as const;

/** One bed type of a room type and how many of it (a value of the `bed_type` list, Q224). */
export const RoomBedSchema = z.object({
  type: z.string().min(1).max(64),
  count: z.int().min(1).max(MAX_BEDS_OF_TYPE),
});
export type RoomBed = z.infer<typeof RoomBedSchema>;

/**
 * A room type's price for chosen dates (Q233, Stage F9): every night from `from` to `to` (both included; a night is the
 * one starting that evening), at this price instead of the usual one.
 */
export const SeasonSchema = z.object({
  from: DateSchema,
  to: DateSchema,
  price_fils: z.int().min(0),
});
export type Season = z.infer<typeof SeasonSchema>;

/**
 * One of a place to stay's room types (Stage F8; Mohamad, 2026-11-24, Q220–Q226, canvas board 3): its name, how many
 * rooms of it, a whole place with its bedrooms (Q168), its beds, who fits ("sleeps" and "at most adults": children fill
 * the other places, Q221; babies under 2 in a crib don't count, Q222), its size, its features (`room_feature` list),
 * breakfast (Q223), extra beds and their price per bed per night, free cribs (Q222), up to 3 of the listing's own photos
 * (media ids, Q226) and its price per night for the whole room (Q155, Q225). Null is "not said yet" in a draft.
 */
export const RoomSchema = z.object({
  id: z.string().regex(VERSION_ID_PATTERN),
  name: LocalizedTextSchema.nullable(),
  count: z.int().min(1).max(MAX_ROOMS_OF_TYPE).nullable(),
  whole_place: z.boolean(),
  bedrooms: z.int().min(1).max(MAX_BEDROOMS).nullable(),
  beds: z.array(RoomBedSchema).max(MAX_BED_KINDS).nullable(),
  sleeps: z.int().min(1).max(MAX_ROOM_SLEEPS).nullable(),
  max_adults: z.int().min(1).max(MAX_ROOM_SLEEPS).nullable(),
  size_m2: z.int().min(1).max(MAX_ROOM_SIZE_M2).nullable(),
  features: z.array(z.string().max(64)).max(MAX_STAY_OPTIONS).nullable(),
  breakfast: z.enum(BREAKFAST_CHOICES).nullable(),
  extra_beds: z.int().min(0).max(MAX_EXTRA_BEDS).nullable(),
  extra_bed_fils: z.int().min(0).nullable(),
  cribs: z.boolean(),
  photos: z.array(z.string().regex(ULID_PATTERN)).max(MAX_ROOM_PHOTOS).nullable(),
  price_fils: z.int().min(0).nullable(),
  /**
   * Booking (Stage F9): the fewest nights a stay takes it for (Q235; null: any), and its prices for chosen dates (Q233;
   * up to 10 ranges, never overlapping). Kept before F9 without them: read as none.
   */
  min_nights: z.int().min(1).max(MAX_MIN_NIGHTS).nullable().default(null),
  seasons: z.array(SeasonSchema).max(MAX_SEASONS).nullable().default(null),
});
export type Room = z.infer<typeof RoomSchema>;

/**
 * A place to stay's own answers (Stage F8; Mohamad, 2026-11-24/25, Q220–Q227, canvas and plan approved 2026-11-25),
 * after Booking.com's property questions, in our own words: check-in from and until, and check-out until, in place of
 * opening hours (Q227); the place's facilities (`facility` list, Q224); the house rules; and its room types.
 */
export const StayAnswersSchema = z.object({
  check_in_from: z.string().regex(START_TIME_PATTERN).nullable(),
  check_in_until: z.string().regex(START_TIME_PATTERN).nullable(),
  check_out_until: z.string().regex(START_TIME_PATTERN).nullable(),
  facilities: z.array(z.string().max(64)).max(MAX_STAY_OPTIONS).nullable(),
  children: z.enum(CHILDREN_RULES).nullable(),
  children_from_age: z.int().min(1).max(MAX_CHILD_FROM_AGE).nullable(),
  pets: z.enum(PETS_RULES).nullable(),
  smoking: z.enum(SMOKING_RULES).nullable(),
  parties: z.enum(PARTIES_RULES).nullable(),
  quiet_from: z.string().regex(START_TIME_PATTERN).nullable(),
  quiet_until: z.string().regex(START_TIME_PATTERN).nullable(),
  rooms: z.array(RoomSchema).max(MAX_ROOM_TYPES).nullable(),
});
export type StayAnswers = z.infer<typeof StayAnswersSchema>;

/**
 * A place to stay's official rating (Stage F8; Mohamad, 2026-11-18, Q164–Q167): 5 to 1 stars, or not rated, built in;
 * his own classes are further options of the `official_rating` list. Set only by Mohamad, from the place's certificate.
 */
export const OFFICIAL_RATINGS = ['stars_5', 'stars_4', 'stars_3', 'stars_2', 'stars_1', 'not_rated'] as const;
/** The stars of an official rating (stars_4 → 4); null for "not rated" and for Mohamad's own classes. */
export function starsOf(value: string | null | undefined): number | null {
  const match = /^stars_([1-5])$/.exec(value ?? '');
  return match ? Number(match[1]) : null;
}

/**
 * A restaurant's answers (Stage F10; Mohamad, 2026-11-27, Q238–Q245, canvas and plan approved 2026-11-27). The meals it
 * serves are the built-in `meal` list (Q241: renamed and reordered in Choice lists, never added to); its seating and
 * features start the open `restaurant_feature` list (Q242; migration 039). Its price level (Q240), alcohol (Q244),
 * reservations (Q245) and the menu's tax line (Q239) are built-in values with their words in the apps, like a stay's
 * house rules.
 */
export const MEAL_OPTIONS = ['breakfast', 'lunch', 'dinner', 'coffee_desserts'] as const;
/**
 * The trip interests visitors choose in step 3 of Plan my trip (Stage G1, Q284 A; migration 043): the starter options on
 * the G canvas (2026-12-11), which Mohamad renames, adds to or deletes in Choice lists, with what each includes.
 */
export const TRIP_INTEREST_OPTIONS = [
  'history_archaeology',
  'hiking_viewpoints',
  'food_cooking',
  'culture_local_life',
  'family_time',
  'evenings',
] as const;
export const RESTAURANT_FEATURE_OPTIONS = [
  'indoor_seating',
  'outdoor_terrace',
  'rooftop',
  'view',
  'family_area',
  'private_room',
  'takeaway',
  'delivery',
  'wifi',
  'parking',
] as const;
export const PRICE_LEVELS = ['budget', 'mid_range', 'upscale'] as const;
export type PriceLevel = (typeof PRICE_LEVELS)[number];
export const ALCOHOL_CHOICES = ['served', 'none'] as const;
export type AlcoholChoice = (typeof ALCOHOL_CHOICES)[number];
export const RESERVATION_CHOICES = ['walk_ins', 'recommended', 'needed'] as const;
export type ReservationChoice = (typeof RESERVATION_CHOICES)[number];
/** The menu's prices (Q239): tax and service included, or added to the bill. */
export const MENU_TAX_CHOICES = ['included', 'added'] as const;
export type MenuTaxChoice = (typeof MENU_TAX_CHOICES)[number];
/** The canvas's limits (approved 2026-11-27): sections, dishes in all, and the length of their words. */
export const MAX_MENU_SECTIONS = 12;
export const MAX_MENU_DISHES = 150;
export const MENU_SECTION_NAME_MAX = 40;
export const DISH_NAME_MAX = 60;
export const DISH_DESCRIPTION_MAX = 160;
/** The most options one answer of a restaurant holds (its features, its dietary options, a dish's tags). */
export const MAX_RESTAURANT_OPTIONS = 40;

/**
 * One dish of a menu (Q238): its name, a short description, its price as on the restaurant's menu (optional, Q239) and
 * its dietary tags (values of the `dietary` list, Q243). Null is "not said yet" in a draft.
 */
export const DishSchema = z.object({
  name: LocalizedTextSchema.nullable(),
  description: LocalizedTextSchema.nullable(),
  price_fils: z.int().min(0).nullable(),
  dietary: z.array(z.string().max(64)).max(MAX_RESTAURANT_OPTIONS).nullable(),
});
export type Dish = z.infer<typeof DishSchema>;

/** A section of a menu (Starters, Mains…) and its dishes, in the restaurant's order. */
export const MenuSectionSchema = z.object({
  name: LocalizedTextSchema.nullable(),
  dishes: z.array(DishSchema).max(MAX_MENU_DISHES),
});
export type MenuSection = z.infer<typeof MenuSectionSchema>;

/**
 * A restaurant's own answers (Stage F10): the meals it serves (`meal` list), its price level, its seating and features
 * (`restaurant_feature` list), the dietary needs its kitchen meets (`dietary` list), alcohol, reservations, and its menu
 * with the menu's tax line. Every answer is optional: the app shows only what is answered.
 */
export const RestaurantAnswersSchema = z.object({
  meals: z.array(z.string().max(64)).max(MAX_RESTAURANT_OPTIONS).nullable(),
  price_level: z.enum(PRICE_LEVELS).nullable(),
  features: z.array(z.string().max(64)).max(MAX_RESTAURANT_OPTIONS).nullable(),
  dietary: z.array(z.string().max(64)).max(MAX_RESTAURANT_OPTIONS).nullable(),
  alcohol: z.enum(ALCOHOL_CHOICES).nullable(),
  reservations: z.enum(RESERVATION_CHOICES).nullable(),
  menu_tax: z.enum(MENU_TAX_CHOICES).nullable(),
  menu: z.array(MenuSectionSchema).max(MAX_MENU_SECTIONS).nullable(),
});
export type RestaurantAnswers = z.infer<typeof RestaurantAnswersSchema>;

/**
 * A listing's answers to its category's own questions (Stage F3 onwards, migration 032): a tour's (`tour`), a Things To
 * Do listing's (`experience`, Stage F4), a transport listing's (`transport`, Stage F7), a place to stay's (`stay`, Stage
 * F8), a restaurant's (`restaurant`, Stage F10).
 */
export const ListingDetailsSchema = z.object({
  tour: TourAnswersSchema.nullable().optional(),
  experience: ExperienceAnswersSchema.nullable().optional(),
  transport: TransportAnswersSchema.nullable().optional(),
  stay: StayAnswersSchema.nullable().optional(),
  restaurant: RestaurantAnswersSchema.nullable().optional(),
});
export type ListingDetails = z.infer<typeof ListingDetailsSchema>;

/**
 * Whether the provider is still writing it, what a listing includes and leaves out and the languages it is offered in (values of the open `included_item` and
 * `language` lists, Q88), and who can join (B1, Q96, 2026-11-09). Null when nothing is said.
 */
const listingDetails = {
  /** The answers to its category's own questions (Stage F3 onwards); null when none were given. */
  details: ListingDetailsSchema.nullable(),
  /**
   * The provider is still writing it (B1, 2026-11-09): saved, not sent for review yet, and not in Mohamad's queue.
   * False once sent, and for Petra City's own records.
   */
  provider_draft: z.boolean(),
  included: z.array(z.string().max(64)).nullable(),
  not_included: z.array(z.string().max(64)).nullable(),
  languages: z.array(z.string().max(64)).nullable(),
  wheelchair: z.boolean().nullable(),
  stroller: z.boolean().nullable(),
};

/**
 * How Petra City reaches a provider (never shown to visitors, Q89), and one price in JOD (in fils, 1 JOD = 1,000 fils)
 * with its unit (Q83). Units are an open choice list (Q88): a value of the `price_unit` list.
 */
const contactAndPrice = {
  phone: z.string().max(32).nullable(),
  whatsapp: z.string().max(32).nullable(),
  price_fils: z.int().min(0).nullable(),
  price_unit: z.string().max(32).nullable(),
};

/** A sub-type from an open choice list (Q88): a place to stay's or a restaurant's type, a transport's type. */
const subType = z.string().max(64).nullable();
/**
 * The most types a restaurant, a place to stay or a transport service may have (Part 5, Q144 B; Mohamad approved 3 on
 * 2026-11-16, so cards and pages stay readable).
 */
export const MAX_KINDS = 3;
/** Several types, in the order chosen (Part 5, migration 029): the first is also kept as `kind`. */
const subTypes = z.array(z.string().max(64)).max(MAX_KINDS).nullable();

/**
 * Chosen by Mohamad for "Recommended for You" on the app's Home (Q67, 2026-11-06; migration 006): one card per
 * category; when several records of a category are ticked, they take turns day by day.
 */
const recommended = z.boolean();

const lengthM = z.number().min(0).nullable();
const elevationDeltaM = z.number().min(0).nullable();
const minutes = z.int().min(0).nullable();

// ── Content tables ──────────────────────────────────────────────────────────────────────────────

export const PlaceSchema = listingRecord({
  name: LocalizedTextSchema,
  summary: LocalizedTextSchema.nullable(),
  description: LocalizedTextSchema.nullable(),
  category: z.enum(PLACE_CATEGORIES),
  lng: LngSchema.nullable(),
  lat: LatSchema.nullable(),
  official_url: UrlSchema.nullable(),
  hours: HoursSchema.nullable(),
  ticket_info: LocalizedTextSchema.nullable(),
  /** Phase 4: the only Tripadvisor field stored. */
  tripadvisor_location_id: z.string().max(32).nullable(),
  recommended,
  ...contactAndPrice,
  /** A restaurant's price range in words (Q83). */
  price_info: LocalizedTextSchema.nullable(),
  /** Restaurants: restaurant_type; places to stay: accommodation_type (Q88). The first of `kinds` since Part 5. */
  kind: subType,
  /** Up to 3 types of that list (Part 5, Q144 B; migration 029). */
  kinds: subTypes,
  /**
   * A place to stay's official rating (Stage F8, Q164–Q167, migration 037): a value of the `official_rating` list, set
   * only by Mohamad from the place's certificate; a provider's save never writes it, and his change goes to the live
   * copy without review. Null: none set (the app shows nothing, Q166).
   */
  official_rating: z.string().max(64).nullable(),
  /**
   * A place to stay guests book (Stage F9, migration 038; Q230, Q156): confirmed at once or by the place within 24 hours;
   * the last booking for a night (0: until check-in closes; or 6, 24 or 48 hours before check-in); its cancellation rule
   * (free until 1, 3, 7 or 14 days before check-in, or non-refundable). Unused by the other places.
   */
  instant_confirm: z.boolean(),
  book_until_hours: z.int().min(0).max(MAX_BOOK_UNTIL_HOURS),
  cancellation: z.enum(STAY_CANCELLATIONS),
  ...listingDetails,
  /**
   * Time to allow at the place, in minutes (Stage G1, Q291, migration 043): the trip planner plans this long there. Null:
   * its category's time in Settings → Trip planner (an Archaeological Site's or a Viewpoint's).
   */
  visit_min: minutes,
});

export const TrailSchema = contentRecord({
  name: LocalizedTextSchema,
  summary: LocalizedTextSchema.nullable(),
  difficulty: z.enum(DIFFICULTIES).nullable(),
  start_node_id: IdSchema.nullable(),
  end_node_id: IdSchema.nullable(),
  needs_guide: z.boolean().nullable(),
  needs_extra_ticket: z.boolean().nullable(),
  // Totals: computed by the API from the trail's segments, never typed by hand.
  length_m: lengthM,
  ascent_m: elevationDeltaM,
  descent_m: elevationDeltaM,
  steps_count: z.int().min(0).nullable(),
  /** Stays empty ([TBD]) until it has a source. */
  duration_min: minutes,
});

export const TrailNodeSchema = contentRecord({
  type: z.enum(NODE_TYPES),
  lng: LngSchema,
  lat: LatSchema,
  elevation_m: z.number().nullable(),
  name: LocalizedTextSchema.nullable(),
  /** A real field photo. */
  photo_media_id: IdSchema.nullable(),
  notes: LocalizedTextSchema.nullable(),
});

/**
 * High ground visitors can climb to in a flash flood, marked by Mohamad on the dashboard's Safe points page (Q139,
 * Q22; migration 027), anywhere in the district. The app's Safe points layer shows them with the trails' points of type
 * safe_high_ground, offline.
 */
export const SafePointSchema = contentRecord({
  name: LocalizedTextSchema,
  /** How to reach it and what to do there: shown on the point's card in the app. */
  notes: LocalizedTextSchema.nullable(),
  lng: LngSchema,
  lat: LatSchema,
  /** A real photo of the spot (optional). */
  photo_media_id: IdSchema.nullable(),
});

/** A segment of the one shared path network: trails that use the same path share the same segment. */
export const TrailEdgeSchema = contentRecord({
  from_node_id: IdSchema,
  to_node_id: IdSchema,
  geometry: LineStringSchema,
  length_m: lengthM,
  ascent_m: elevationDeltaM,
  descent_m: elevationDeltaM,
  steps_count: z.int().min(0).nullable(),
  difficulty: z.enum(DIFFICULTIES).nullable(),
  shade: z.enum(SHADE_LEVELS).nullable(),
  stroller_ok: z.boolean().nullable(),
  /** Follows the active closure in segment_closures. */
  open: z.boolean(),
  notes: LocalizedTextSchema.nullable(),
});

/** The ordered segments that make up a trail. */
export const TrailSegmentSchema = z.strictObject({
  trail_id: IdSchema,
  edge_id: IdSchema,
  position: z.int().min(0),
  direction: z.enum(SEGMENT_DIRECTIONS),
});

export const TrailPlaceSchema = z.strictObject({
  trail_id: IdSchema,
  place_id: IdSchema,
  role: z.enum(TRAIL_PLACE_ROLES),
});

/** A temporary closure of a segment, with its reason. Kept as history after it is reopened. */
export const SegmentClosureSchema = z.strictObject({
  id: IdSchema,
  edge_id: IdSchema,
  reason: LocalizedTextSchema,
  starts_at: DateTimeSchema,
  ends_at: DateTimeSchema.nullable(),
  created_by: IdSchema,
  created_at: DateTimeSchema,
  reopened_at: DateTimeSchema.nullable(),
});

export const AmenitySchema = listingRecord({
  type: z.enum(AMENITY_TYPES),
  lng: LngSchema.nullable(),
  lat: LatSchema.nullable(),
  name: LocalizedTextSchema,
  hours: HoursSchema.nullable(),
  notes: LocalizedTextSchema.nullable(),
  recommended,
  ...contactAndPrice,
  website: UrlSchema.nullable(),
  /** Transport services: transport_type (Q88). The first of `kinds` since Part 5. */
  kind: subType,
  /** Up to 3 types of that list (Part 5, Q144 B; migration 029). */
  kinds: subTypes,
  ...listingDetails,
  /**
   * A transport listing visitors book (Stage F7, migration 036), as a Things To Do listing: at set pickup times or any
   * time in its hours (Q215), booking closing some hours before, confirmed at once or by the driver, and its
   * cancellation rule (Q156). Empty for the other services and for Petra City's own records.
   */
  booking_timing: z.enum(BOOKING_TIMINGS).nullable(),
  start_times: z.array(z.string().regex(START_TIME_PATTERN)).max(MAX_START_TIMES).nullable(),
  book_until_hours: z.int().min(0).max(MAX_BOOK_UNTIL_HOURS).nullable(),
  instant_confirm: z.boolean(),
  cancellation: z.enum(CANCELLATIONS),
});

export const EventSchema = contentRecord({
  title: LocalizedTextSchema,
  description: LocalizedTextSchema.nullable(),
  starts_at: DateTimeSchema.nullable(),
  ends_at: DateTimeSchema.nullable(),
  recurrence: z.record(z.string(), z.unknown()).nullable(),
  place_id: IdSchema.nullable(),
  lng: LngSchema.nullable(),
  lat: LatSchema.nullable(),
  booking_url: UrlSchema.nullable(),
  price_info: LocalizedTextSchema.nullable(),
  recommended,
});

/**
 * A listing's second or third version (Stage F5, migration 034, Q163, Q194), in its `versions`: its own name, length,
 * price and how it counts, child price or group size, start times, places and the most in one booking (versions.ts).
 */
export const VersionRecordSchema = z.object({
  id: z.string().regex(VERSION_ID_PATTERN),
  name: LocalizedTextSchema.nullable(),
  duration_min: z.int().min(0).nullable(),
  price_fils: z.int().min(0).nullable(),
  price_unit: z.string().max(32).nullable(),
  child_price_fils: z.int().min(0).nullable(),
  group_size: z.int().min(1).max(MAX_GUESTS).nullable(),
  start_times: z.array(z.string().regex(START_TIME_PATTERN)).max(MAX_START_TIMES).nullable(),
  places: z.int().min(1).max(MAX_PLACES).nullable(),
  max_guests: z.int().min(1).max(MAX_GUESTS).nullable(),
});

export const ActivitySchema = listingRecord({
  title: LocalizedTextSchema,
  description: LocalizedTextSchema.nullable(),
  /** A value of the open `activity_kind` list (Q88; ACTIVITY_KINDS are the built-in ones), or TOUR_GUIDE_KIND. */
  kind: z.string().max(64),
  provider: z.string().max(200).nullable(),
  place_id: IdSchema.nullable(),
  lng: LngSchema.nullable(),
  lat: LatSchema.nullable(),
  booking_url: UrlSchema.nullable(),
  /** Phase 4. */
  viator_product_code: z.string().max(64).nullable(),
  duration_min: minutes,
  price_info: LocalizedTextSchema.nullable(),
  recommended,
  ...contactAndPrice,
  website: UrlSchema.nullable(),
  /** When it runs: the provider's simple week and note (Q85). */
  hours: HoursSchema.nullable(),
  ...listingDetails,
  /**
   * How visitors book it (C1, migration 020; booking.ts): at set start times (Petra time) or any time in its hours;
   * booking closes some hours before the start; the most guests in one booking; confirmed by the provider within 24
   * hours or at once (Q106); the meeting point in words (its pin is lng/lat). Empty timing: not bookable yet.
   */
  booking_timing: z.enum(BOOKING_TIMINGS).nullable(),
  start_times: z.array(z.string().regex(START_TIME_PATTERN)).max(MAX_START_TIMES).nullable(),
  book_until_hours: z.int().min(0).max(MAX_BOOK_UNTIL_HOURS).nullable(),
  max_guests: z.int().min(1).max(MAX_GUESTS).nullable(),
  instant_confirm: z.boolean(),
  meeting_point: LocalizedTextSchema.nullable(),
  /** Places at each start time; for "any time in opening hours", places per day (C2.1, migration 021, Q112). */
  places: z.int().min(1).max(MAX_PLACES).nullable(),
  /**
   * Versions and children (Stage F5, migration 034; versions.ts): the listing's own columns are its first version, with
   * its name, its child price (per person) or group size (one price for the party, Q160, Q195); the children's ages for
   * a child price (Q157); its second and third versions (Q163); its cancellation rule (Q156).
   */
  version_name: LocalizedTextSchema.nullable(),
  child_price_fils: z.int().min(0).nullable(),
  group_size: z.int().min(1).max(MAX_GUESTS).nullable(),
  child_age_from: z.int().min(0).max(MAX_CHILD_AGE).nullable(),
  child_age_to: z.int().min(0).max(MAX_CHILD_AGE).nullable(),
  versions: z
    .array(VersionRecordSchema)
    .max(MAX_VERSIONS - 1)
    .nullable(),
  cancellation: z.enum(CANCELLATIONS),
});

/**
 * A deal from a restaurant, a place to stay or an experience (Q66, Q75; migration 007), in the provider's own words.
 * Linked to exactly one of them (`place_id` or `activity_id`), and shown in the app from `starts_on` (or as soon as it
 * is published) until `ends_on`, as dates in Petra. No picture (the app shows the provider's own photo), no price field
 * (the deal is in the title) and no location (it is wherever the provider is).
 */
export const OfferSchema = listingRecord({
  title: LocalizedTextSchema,
  details: LocalizedTextSchema.nullable(),
  place_id: IdSchema.nullable(),
  activity_id: IdSchema.nullable(),
  starts_on: DateSchema.nullable(),
  ends_on: DateSchema,
});

/** Safety alerts. Never blocked by content rules, but the text is always written by an editor. */
export const AlertSchema = contentRecord({
  type: z.enum(ALERT_TYPES),
  severity: z.enum(ALERT_SEVERITIES),
  title: LocalizedTextSchema,
  message: LocalizedTextSchema,
  scope: AlertScopeSchema,
  starts_at: DateTimeSchema.nullable(),
  ends_at: DateTimeSchema.nullable(),
  push_sent_at: DateTimeSchema.nullable(),
});

/** An image or audio file, stored once by its SHA-256 fingerprint (Q34) and reused across versions. */
export const MediaSchema = contentRecord({
  kind: z.enum(MEDIA_KINDS),
  sha256: Sha256Schema,
  storage_key: z.string().max(512),
  mime: z.string().max(100),
  bytes: z.int().min(0),
  width: z.int().min(1).nullable(),
  height: z.int().min(1).nullable(),
  duration_s: z.number().min(0).nullable(),
  alt: LocalizedTextSchema.nullable(),
  origin: z.enum(MEDIA_ORIGINS),
  /** Whether a generated image resembles a real landmark. Recorded only: no label is shown (Mohamad, 2026-11-05, Q38). */
  depicts_real_landmark: z.boolean(),
  artistic_label: z.boolean(),
  credit: z.string().max(200).nullable(),
}).extend({
  /** Empty for a photo a provider uploaded from the app (M2.4): it has no dashboard author. */
  created_by: IdSchema.nullable(),
});

export const PlaceMediaSchema = z.strictObject({
  place_id: IdSchema,
  media_id: IdSchema,
  position: z.int().min(0),
  role: z.enum(PLACE_MEDIA_ROLES),
});

/** An experience's photos (M2.4, migration 015), in order. */
export const ActivityMediaSchema = z.strictObject({
  activity_id: IdSchema,
  media_id: IdSchema,
  position: z.int().min(0),
});

/** A service's photos (M2.4, migration 015), in order. */
export const AmenityMediaSchema = z.strictObject({
  amenity_id: IdSchema,
  media_id: IdSchema,
  position: z.int().min(0),
});

/** A day in a listing's calendar (B2, Q93): sold out (it runs but is full) or not operating (it does not run). */
export const AVAILABILITY_STATUSES = ['sold_out', 'not_operating'] as const;
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number];

/**
 * A provider's day marked in a listing's calendar (migration 017, B2, Mohamad 2026-11-09): set in the app's Provider
 * Mode and applied at once, without review (Q93). A day with no row is available. `day` is a date in Petra.
 * `listing_type` is one of LISTING_TYPES (listings.ts; a test checks they match).
 */
export const ListingAvailabilitySchema = z.strictObject({
  listing_type: z.enum(['places', 'activities', 'amenities']),
  listing_id: IdSchema,
  day: DateSchema,
  status: z.enum(AVAILABILITY_STATUSES),
  updated_at: DateTimeSchema,
});

/**
 * The rooms a place to stay's booking takes each night (Stage F9, migration 038; Q230): one row per booking, room type
 * and night. They count while the booking holds its rooms: being paid (15 minutes), waiting for the place, confirmed or
 * checked in.
 */
export const StayNightSchema = z.strictObject({
  booking_id: IdSchema,
  listing_id: IdSchema,
  room_id: z.string().regex(VERSION_ID_PATTERN),
  night: DateSchema,
  rooms: z.int().min(1).max(MAX_STAY_ROOMS),
});

/**
 * The rooms of a room type a place keeps back on a night (Stage F9, migration 038; Q230): sold on other sites, to walk-in
 * guests, or under repair. Rooms left to book = how many it has − Petra City's bookings − these.
 */
export const RoomNightSchema = z.strictObject({
  listing_id: IdSchema,
  room_id: z.string().regex(VERSION_ID_PATTERN),
  night: DateSchema,
  kept_back: z.int().min(0).max(MAX_ROOMS_OF_TYPE),
  updated_at: DateTimeSchema,
});

/** The app's visuals edited in the dashboard (migration 015): the photo each slot shows instead of the built-in one. */
export const AppVisualSchema = z.strictObject({
  slot: z.string().max(64),
  media_id: IdSchema,
  updated_by: IdSchema.nullable(),
  updated_at: DateTimeSchema,
});

/** Petra City's own settings, one row each (Stage F8, migration 037): key → JSON value (settings.ts). */
export const SettingSchema = z.strictObject({
  key: z.string().max(64),
  value: z.string(),
  updated_by: IdSchema.nullable(),
  updated_at: DateTimeSchema,
});

// ── Support tables ──────────────────────────────────────────────────────────────────────────────

export const SourceSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1).max(200),
  type: z.enum(SOURCE_TYPES),
  url: UrlSchema.nullable(),
  terms_reviewed_at: DateSchema.nullable(),
  notes: z.string().nullable(),
  created_by: IdSchema,
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});

export const ContentVersionSchema = z.strictObject({
  id: IdSchema,
  n: z.int().min(1),
  status: z.enum(CONTENT_VERSION_STATUSES),
  manifest: z.record(z.string(), z.unknown()).nullable(),
  files: z.int().min(0).nullable(),
  bytes: z.int().min(0).nullable(),
  published_by: IdSchema.nullable(),
  published_at: DateTimeSchema.nullable(),
  notes: z.string().nullable(),
  created_at: DateTimeSchema,
});

/** A dashboard user as the API returns it. The password hash never leaves the database. */
export const UserSchema = z.strictObject({
  id: IdSchema,
  email: z.string().max(254),
  name: z.string().min(1).max(120),
  role: z.enum(ROLES),
  status: z.enum(USER_STATUSES),
  invited_by: IdSchema.nullable(),
  last_login_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});

/** An editor invitation. Only a hash of the one-time link's token is stored. */
export const InvitationSchema = z.strictObject({
  id: IdSchema,
  email: z.string().max(254),
  role: z.enum(ROLES),
  token_hash: Sha256Schema,
  expires_at: DateTimeSchema,
  used_at: DateTimeSchema.nullable(),
  created_by: IdSchema,
  created_at: DateTimeSchema,
});

/** A login session. The cookie holds a random token; only its hash is stored. */
export const SessionSchema = z.strictObject({
  token_hash: Sha256Schema,
  user_id: IdSchema,
  created_at: DateTimeSchema,
  last_seen_at: DateTimeSchema,
  expires_at: DateTimeSchema,
  ip: z.string().max(45).nullable(),
  user_agent: z.string().max(255).nullable(),
});

/** Every login attempt, for the rate limit (kept in the database because cPanel may run several processes). */
export const LoginAttemptSchema = z.strictObject({
  id: z.int().min(1),
  email: z.string().max(254).nullable(),
  ip: z.string().max(45).nullable(),
  at: DateTimeSchema,
  success: z.boolean(),
});

// ── Visitor accounts (Mohamad, 2026-11-07: accounts and marketplace, step M1.1) ──────────────────
// Separate from the dashboard's users: a visitor or service-provider account never opens the dashboard, and the
// dashboard's rules (owner and invited editors, 12-character passwords) stay as they are.

export const ACCOUNT_STATUSES = ['active', 'disabled'] as const;
/** Where an account session was started: the phone app (a token in its secure storage) or, later, the web app. */
export const ACCOUNT_CLIENTS = ['app', 'web'] as const;
/**
 * What a one-time email code is for. link_google: the code that links a Google account to an existing account the first
 * time (M1.4, Q274 A).
 */
export const ACCOUNT_CODE_PURPOSES = ['verify_email', 'reset_password', 'link_google'] as const;
/** What the account rate limits count (accounts/limits.ts in the API). */
export const ACCOUNT_ATTEMPT_KINDS = ['sign_up', 'sign_in', 'send_code', 'check_code'] as const;

/** A visitor's account. The password hash is stored but never sent; it is empty for an account made with Google (M1.4). */
export const AccountSchema = z.strictObject({
  id: IdSchema,
  email: z.string().max(254),
  name: z.string().min(1).max(120),
  /** Set when the visitor typed the code sent to their email (or reset their password with one). */
  email_verified_at: DateTimeSchema.nullable(),
  status: z.enum(ACCOUNT_STATUSES),
  last_login_at: DateTimeSchema.nullable(),
  /** The Terms of Use and Privacy Policy accepted at sign-up (LEGAL_VERSION) and when (Q79, migration 010). */
  terms_version: z.string().max(20).nullable(),
  terms_accepted_at: DateTimeSchema.nullable(),
  /** Their phone for their bookings' contact details (C4, Q266; migration 040), in international form. */
  phone: z.string().max(20).nullable(),
  /**
   * The ID Google gives the linked Google account (its `sub`, never reused by Google) and when it was linked (M1.4,
   * migration 042). One Google account opens one Petra City account.
   */
  google_sub: z.string().min(1).max(255).nullable(),
  google_linked_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});

/** A signed-in phone or browser. Only a hash of its token is stored, as for dashboard sessions. */
export const AccountSessionSchema = z.strictObject({
  token_hash: Sha256Schema,
  account_id: IdSchema,
  client: z.enum(ACCOUNT_CLIENTS),
  created_at: DateTimeSchema,
  last_seen_at: DateTimeSchema,
  expires_at: DateTimeSchema,
  ip: z.string().max(45).nullable(),
  user_agent: z.string().max(255).nullable(),
});

/** A 6-digit code sent by email. Only a hash is stored; it works once, for a few minutes and a few tries. */
export const AccountCodeSchema = z.strictObject({
  id: IdSchema,
  account_id: IdSchema,
  purpose: z.enum(ACCOUNT_CODE_PURPOSES),
  code_hash: Sha256Schema,
  attempts: z.int().min(0),
  expires_at: DateTimeSchema,
  used_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
});

/** Account sign-ups, sign-ins and codes, for the rate limits (kept apart from the dashboard's login_attempts). */
export const AccountAttemptSchema = z.strictObject({
  id: z.int().min(1),
  kind: z.enum(ACCOUNT_ATTEMPT_KINDS),
  email: z.string().max(254).nullable(),
  ip: z.string().max(45).nullable(),
  at: DateTimeSchema,
  success: z.boolean(),
});

/**
 * What a service provider offers (Mohamad, 2026-11-07; step M1.2): Driver / Transportation, Tour Guide, Restaurant,
 * Accommodation (hotel or camp), Things To Do (activity or experience provider).
 */
export const PROVIDER_CATEGORIES = ['transport', 'tour_guide', 'restaurant', 'accommodation', 'experience'] as const;
/** pending → approved or rejected (with a reason); a rejected applicant may change the details and apply again. */
export const PROVIDER_STATUSES = ['pending', 'approved', 'rejected'] as const;

/**
 * A service provider's application, one per account (step M1.2). Since Stage F6 (Q162, Q206) applicants on Tour Guides,
 * Transportation and Places to stay send photos of their licence documents with it (`provider_documents`). Payout
 * details come with bookings (Q78, step M3).
 */

/** A licence document's status (Stage F6, Q162, Q173): waiting for Mohamad, checked, or not accepted (with a reason). */
export const DOCUMENT_STATUSES = ['waiting', 'checked', 'refused'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];
/** Who added it: the provider in the app, or Petra City in the dashboard (a PDF a provider emailed, Q210). */
export const DOCUMENT_SOURCES = ['provider', 'petra_city'] as const;
export type DocumentSource = (typeof DOCUMENT_SOURCES)[number];
/** A document's file: a photo made smaller on the phone (Q210), or a PDF or photo uploaded in the dashboard. */
export const DOCUMENT_CONTENT_TYPES = ['image/webp', 'image/jpeg', 'image/png', 'application/pdf'] as const;
export type DocumentContentType = (typeof DOCUMENT_CONTENT_TYPES)[number];
/** The tables of a provider's listings, which a document may name (Q203). */
export const DOCUMENT_LISTING_TYPES = ['places', 'activities', 'amenities'] as const;

/**
 * A provider's licence document (Stage F6; Mohamad 2026-11-20, Q162, Q202–Q211; migration 035). It belongs to the
 * business and may name one of its listings (Q203); one checked document covers the business. The file is in the
 * server's private uploads folder, opened only by Mohamad (and by its provider), never in the content pack (Q207).
 * No expiry date (Q205).
 */
export const ProviderDocumentSchema = z.strictObject({
  id: IdSchema,
  provider_id: IdSchema,
  /** A value of the Document types list (Q202); empty while the list has none. */
  type: z.string().max(64).nullable(),
  listing_type: z.enum(DOCUMENT_LISTING_TYPES).nullable(),
  listing_id: IdSchema.nullable(),
  /** Its file's key in the private uploads folder. */
  file_key: z.string().max(200),
  /** The name of a file uploaded in the dashboard; empty for a photo from the phone. */
  file_name: z.string().max(200).nullable(),
  content_type: z.enum(DOCUMENT_CONTENT_TYPES),
  bytes: z.int().min(1),
  status: z.enum(DOCUMENT_STATUSES),
  /** Why it was not accepted; the provider reads it (no phone numbers or links). */
  note: z.string().max(300).nullable(),
  added_by: z.enum(DOCUMENT_SOURCES),
  checked_by: IdSchema.nullable(),
  checked_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});
export type ProviderDocument = z.infer<typeof ProviderDocumentSchema>;
/** Where a business profile stands (B3): being written, waiting for review, or approved. */
export const PROFILE_STATUSES = ['draft', 'in_review', 'published'] as const;
export type ProfileStatus = (typeof PROFILE_STATUSES)[number];

/** A business profile as Mohamad approved it: what the app shows (the content pack's hosts file). */
export const PublishedProfileSchema = z.strictObject({
  display_name: z.string().max(200),
  about: LocalizedTextSchema,
  languages: z.array(z.string().max(64)),
  logo_media_id: IdSchema.nullable(),
  cover_media_id: IdSchema.nullable(),
  published_at: DateTimeSchema,
});
export type PublishedProfile = z.infer<typeof PublishedProfileSchema>;

export const ProviderSchema = z.strictObject({
  id: IdSchema,
  account_id: IdSchema,
  category: z.enum(PROVIDER_CATEGORIES),
  business_name: z.string().min(1).max(200),
  phone: z.string().max(32),
  whatsapp: z.string().max(32).nullable(),
  description: z.string().min(1).max(2000),
  /** Where in Petra District they work, in their own words. */
  location: z.string().min(1).max(300),
  status: z.enum(PROVIDER_STATUSES),
  /** Why an application was rejected (shown to the applicant). */
  review_note: z.string().max(1000).nullable(),
  reviewed_by: IdSchema.nullable(),
  reviewed_at: DateTimeSchema.nullable(),
  submitted_at: DateTimeSchema,
  /** The Provider Agreement accepted with the application, with the 18-or-over confirmation (Q79, migration 010). */
  agreement_version: z.string().max(20).nullable(),
  agreement_accepted_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
  /**
   * The business profile (B3, Q95; migration 018), as the provider writes it: the name shown to visitors, a short
   * about (no phone numbers, links or emails, Q89), the languages they speak (values of the `language` list) and their
   * own logo and cover photo. Reviewed by Mohamad like a listing: `profile_published` is the approved copy the app
   * shows, so a change waits for review while the app keeps the approved one (Q55, Q86).
   */
  display_name: z.string().max(200).nullable(),
  about: LocalizedTextSchema.nullable(),
  languages: z.array(z.string().max(64)).nullable(),
  logo_media_id: IdSchema.nullable(),
  cover_media_id: IdSchema.nullable(),
  /** Empty until the provider first saves a profile. */
  profile_status: z.enum(PROFILE_STATUSES).nullable(),
  profile_published: PublishedProfileSchema.nullable(),
  /** Why Mohamad sent the profile back; shown to the provider, cleared when sent again or published. */
  profile_review_note: z.string().max(1000).nullable(),
  profile_revision: z.int().min(0),
  /** When the profile was last sent for review (the queue's order). */
  profile_sent_at: DateTimeSchema.nullable(),
  /**
   * Stage F6 (Q173, Q208): the end of the 30 days a business on Tour Guides, Transportation or Places to stay with
   * listings live when F6 started has to get a document checked; past it, those listings are out of the app until one
   * is. Cleared when a document is checked, never set again (Q211).
   */
  documents_due_at: DateTimeSchema.nullable(),
  /** The reminders sent about it (Q208): 0 none, 1 the first notice, 2 seven days left, 3 the listings left the app. */
  documents_reminders: z.int().min(0).max(3),
  /**
   * C4 (Q263, migration 040): the phone shown to their visitors once a booking's contact details open, in
   * international form; needed before their listings take bookings. The phone and WhatsApp above stay Petra City's.
   */
  visitor_phone: z.string().max(20).nullable(),
  /** C4 (Q249): when they asked to delete their account while still owed money: their last payout is made even under 20 JOD. */
  leaving_at: DateTimeSchema.nullable(),
});

/**
 * What a notification in the app's inbox is about (B4, Mohamad 2026-11-09; Q98: no push, no Firebase). Each decision
 * that already sends an email also leaves one; Provider updates leave one per provider (Q100).
 */
export const NOTIFICATION_KINDS = [
  'application_approved',
  'application_rejected',
  'approval_withdrawn',
  'listing_live',
  'listing_sent_back',
  'offer_live',
  'offer_sent_back',
  'profile_live',
  'profile_sent_back',
  'update',
  // Bookings (C2, migration 021). To the visitor: sent and waiting for the provider, confirmed, declined, expired (no
  // answer in time), cancelled by the provider or Petra City. To the provider: a new booking (confirmed at once), one
  // to confirm, one the visitor cancelled, one not answered in time.
  'booking_waiting',
  'booking_confirmed',
  'booking_declined',
  'booking_expired',
  'booking_cancelled',
  'booking_new',
  'booking_request',
  'booking_visitor_cancelled',
  'booking_missed',
  // Petra City cancelled one of the provider's bookings from the dashboard (C2.3, Q119; migration 022).
  'booking_petra_city_cancelled',
  // Reviews (D2, Q126; migration 024). To the provider: a new review of one of their listings. To the visitor: the
  // provider's first public reply to their review.
  'review_new',
  'review_replied',
  // Petra City's decisions on reviews (D3, Q129–Q132; migration 025). To the visitor: their review was removed, with
  // the reason. To the provider: the review they reported was kept, or removed; their public reply was removed, with
  // the reason.
  'review_removed',
  'review_report_kept',
  'review_report_removed',
  'review_reply_removed',
  // A provider's own option (Part 4, Q143 A; migration 028): Petra City approved it, renamed it and approved it, or
  // put one of its own options on the listing in its place.
  'option_approved',
  'option_renamed',
  'option_swapped',
  // Licence documents (Stage F6, Q206, Q208; migration 035): add your documents (the first notice, or to an applicant),
  // 7 days left, the listings left the app, they are back; a document checked, or not accepted with the reason.
  'documents_needed',
  'documents_reminder',
  'listings_paused',
  'listings_back',
  'document_checked',
  'document_refused',
  // Payouts (C4.2, migration 041): a payout was sent (it opens its statement); add your payout details.
  'payout_sent',
  'payout_details_needed',
  // Shared departures (Stage H3, migration 045): to the visitor, their shared ride runs (it reached its fewest
  // passengers by its deadline), or it was cancelled with too few and they are refunded in full (Q312 A); to the
  // driver, the same for their departure.
  'shared_ride_runs',
  'shared_ride_cancelled',
  'departure_runs',
  'departure_cancelled',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** What a notification opens: a listing (by its table), an offer, the business profile, the application, an update. */
export const NOTIFICATION_TARGETS = [
  'places',
  'activities',
  'amenities',
  'offers',
  'profile',
  'application',
  'update',
  'booking',
  // A review (D2, migration 024): the provider's Reviews, or the visitor's My reviews.
  'review',
  // The provider's licence documents (Stage F6, migration 035).
  'documents',
  // A payout's statement, or Payout details (C4.2, migration 041).
  'payout',
] as const;
export type NotificationTarget = (typeof NOTIFICATION_TARGETS)[number];

/** A transfer that runs both ways (Q214): out is From → To, back is To → From. Other trips are always out. */
export const TRIP_DIRECTIONS = ['out', 'back'] as const;
export type TripDirection = (typeof TRIP_DIRECTIONS)[number];

/**
 * A transport booking's trip as booked (Stage F7; Q212–Q219): the service and the direction; the trip's ends (or the
 * area served) as the listing named them then; where the visitor is picked up and dropped off, in their words (Q214),
 * and their flight (optional, Q219 B), cleared when they delete their account (Privacy Policy); their bags and the
 * child seats they asked for (Q218); the hours booked (by the hour, Q217); the pickup time back (a return the same day).
 * The passengers are the booking's `guests`, the vehicle its version.
 */
/**
 * A ride's point as booked (Stage H2): the driver's words and pin when the visitor booked. The booking keeps its own
 * copy, so a point the driver moves later is for new bookings only (Mohamad, 2026-12-24, 1A).
 */
export const BookedPointSchema = z.object({
  words: z.string().max(POINT_WORDS_MAX),
  lng: LngSchema,
  lat: LatSchema,
});
export type BookedPoint = z.infer<typeof BookedPointSchema>;

/** How a ride is booked: the whole car (Stage H2), or seats on one of the driver's shared departures (Stage H3). */
export const RIDE_KINDS = ['car', 'seat'] as const;
export type RideKind = (typeof RIDE_KINDS)[number];

/**
 * The new Driver's ride as booked (Stage H2; design board 16): how it is booked, its route's time (the car is kept for
 * twice it), its meeting and drop-off points as they were (1A), and the luggage by size (Q325). The route is the
 * booking's version, its From and To the trip's. Seats (Stage H3): the passengers are the booking's `guests`, and its
 * seats (`places_used`) are those and the seats booked for luggage (Mohamad's note, 2026-12-23); its departure is the
 * booking's `departure_id`.
 */
export const BookedRideSchema = z.object({
  kind: z.enum(RIDE_KINDS),
  minutes: z.int().min(1).max(MAX_ROUTE_MINUTES),
  meeting: BookedPointSchema,
  dropoff: BookedPointSchema,
  large_bags: z.int().min(0).max(MAX_CAR_BAGS),
  small_bags: z.int().min(0).max(MAX_CAR_BAGS),
  luggage_seats: z.int().min(0).max(MAX_CAR_PASSENGERS).default(0),
});
export type BookedRide = z.infer<typeof BookedRideSchema>;

/** The services a booked trip has: the four of Stage F7, and the new Driver's rides (Stage H2). */
export const BOOKED_TRIP_SERVICES = [...BOOKED_SERVICES, ROUTES_SERVICE] as const;
export type BookedTripService = (typeof BOOKED_TRIP_SERVICES)[number];

export const BookedTripSchema = z.object({
  service: z.enum(BOOKED_TRIP_SERVICES),
  direction: z.enum(TRIP_DIRECTIONS),
  from: z.string().max(TRIP_WORDS_MAX).nullable(),
  to: z.string().max(TRIP_WORDS_MAX).nullable(),
  pickup: z.string().max(TRIP_WORDS_MAX).nullable(),
  dropoff: z.string().max(TRIP_WORDS_MAX).nullable(),
  flight: z.string().max(FLIGHT_MAX).nullable(),
  bags: z.int().min(0).max(MAX_VEHICLE_BAGS),
  child_seats: z.int().min(0).max(MAX_CHILD_SEATS),
  hours: z.int().min(1).max(MAX_DAY_HOURS).nullable(),
  back_time: z.string().regex(START_TIME_PATTERN).nullable(),
  /** A ride on the new Driver's route (Stage H2); null for the trips of Stage F7. Its pickup and drop-off are its points' words. */
  ride: BookedRideSchema.nullable().default(null),
});
export type BookedTrip = z.infer<typeof BookedTripSchema>;

/**
 * A place to stay's booking as booked (Stage F9; Q230–Q237): the check-out day and the nights; each room type taken,
 * with its name then, how many rooms and extra beds (Q231, Q222); each child's age on arrival (Q232); how many babies
 * sleep in a free crib (Q222); the expected arrival time, if given; check-in until and check-out until as the place said
 * them then. Its adults, children (2 to 17) and babies are the booking's adults, children and infants; its check-in day
 * is the booking's `day`, at check-in's `start_time`.
 */
export const BookedStaySchema = z.object({
  check_out: DateSchema,
  nights: z.int().min(1).max(MAX_STAY_NIGHTS),
  rooms: z
    .array(
      z.object({
        id: z.string().regex(VERSION_ID_PATTERN),
        name: z.string().max(VERSION_NAME_MAX),
        count: z.int().min(1).max(MAX_STAY_ROOMS),
        extra_beds: z
          .int()
          .min(0)
          .max(MAX_EXTRA_BEDS * MAX_STAY_ROOMS),
      }),
    )
    .min(1)
    .max(MAX_STAY_ROOMS),
  children_ages: z.array(z.int().min(0).max(MAX_CHILD_AGE)).max(MAX_GUESTS),
  cribs: z.int().min(0).max(MAX_GUESTS),
  arrival: z.string().regex(START_TIME_PATTERN).nullable(),
  check_in_until: z.string().regex(START_TIME_PATTERN).nullable(),
  check_out_until: z.string().regex(START_TIME_PATTERN),
});
export type BookedStay = z.infer<typeof BookedStaySchema>;

/**
 * A booking (C2.1, migration 021): who booked which listing of which provider, for which day and start time (Petra),
 * how many guests, and the money as booked: the price and its unit, the total, Petra City's 20% and the provider's 80%
 * (fils). The listing's and provider's names and the meeting point are kept with it, so the record and the visitor's
 * code stay whole when the listing changes or is deleted. Kept as Jordanian accounting law requires; the visitor is
 * removed when they delete their account (Privacy Policy).
 */
export const BookingSchema = z.strictObject({
  id: IdSchema,
  code: z.string().regex(BOOKING_CODE_PATTERN),
  /** The visitor; null once they delete their account. */
  account_id: IdSchema.nullable(),
  /** null once the provider is deleted. */
  provider_id: IdSchema.nullable(),
  listing_type: z.enum(['places', 'activities', 'amenities']),
  /** null once the listing is deleted. */
  listing_id: IdSchema.nullable(),
  listing_name: z.string().max(200),
  provider_name: z.string().max(200).nullable(),
  /** The day and start time in Petra, and that moment. */
  day: DateSchema,
  start_time: z.string().regex(START_TIME_PATTERN),
  starts_at: DateTimeSchema,
  guests: z.int().min(1).max(MAX_GUESTS),
  price_fils: z.int().min(0),
  price_unit: z.string().max(32).nullable(),
  total_fils: z.int().min(0),
  commission_fils: z.int().min(0),
  provider_fils: z.int().min(0),
  meeting_point: z.string().max(MEETING_POINT_MAX).nullable(),
  lng: LngSchema.nullable(),
  lat: LatSchema.nullable(),
  /** Confirmed at once (the listing said "Confirm instantly", Q106). */
  instant: z.boolean(),
  /**
   * As booked (Stage F5, migration 034; versions.ts): the version (null: the listing's first) and its name; who's coming
   * (null before F5); the price lines; the places it holds (a group, one, Q196); the cancellation rule (Q156).
   */
  version_id: z.string().regex(VERSION_ID_PATTERN).nullable(),
  version_name: z.string().max(VERSION_NAME_MAX).nullable(),
  adults: z.int().min(0).max(MAX_GUESTS).nullable(),
  children: z.int().min(0).max(MAX_GUESTS).nullable(),
  infants: z.int().min(0).max(MAX_GUESTS).nullable(),
  lines: z
    .array(
      z.object({
        kind: z.enum(PRICE_LINE_KINDS),
        count: z.int().min(0),
        price_fils: z.int().min(0),
        amount_fils: z.int().min(0),
        /** A stay's line (Stage F9): its room type, and how many rooms or extra beds for how many nights. */
        label: z.string().max(VERSION_NAME_MAX).optional(),
        rooms: z.int().min(1).optional(),
        nights: z.int().min(1).optional(),
      }),
    )
    .nullable(),
  places_used: z.int().min(0).max(MAX_GUESTS),
  /** Its rule as booked: a tour's or a trip's two, or a stay's (Stage F9, migration 038). */
  cancellation: z.enum(STAY_CANCELLATIONS),
  /**
   * A transport booking (Stage F7, migration 036): when its vehicle is free again (Q216); a stay (Stage F9): its
   * check-out; null for the others.
   */
  ends_at: DateTimeSchema.nullable(),
  /** A transport booking's trip as booked (Stage F7, Q212–Q219); null for the others. */
  trip: BookedTripSchema.nullable(),
  /** A place to stay's booking as booked (Stage F9, migration 038); null for the others. */
  stay: BookedStaySchema.nullable(),
  status: z.enum(BOOKING_STATUSES),
  /** Waiting: the provider answers by then (24 hours, or the start if sooner), or it expires (Q107). */
  reply_by: DateTimeSchema.nullable(),
  cancelled_by: z.enum(CANCELLED_BY).nullable(),
  cancel_reason: z.string().max(500).nullable(),
  /** What the visitor gets back once it ended (Q79); paid with C3. */
  refund: z.enum(REFUNDS).nullable(),
  confirmed_at: DateTimeSchema.nullable(),
  /** When it was declined, expired, cancelled, or not paid in time. */
  ended_at: DateTimeSchema.nullable(),
  checked_in_at: DateTimeSchema.nullable(),
  /** C4 (migration 040; payouts.ts): the payout it was paid in. */
  payout_id: IdSchema.nullable(),
  /** The visitor's phone as booked (Q266); it leaves the booking when the contact details close. */
  visitor_phone: z.string().max(20).nullable(),
  /**
   * When its contact details open (set when it is confirmed: when the free cancellation ends, or at confirmation) and
   * close (3 days after the service ends); empty for a booking made before contact details (Q262–Q264).
   */
  contacts_open_at: DateTimeSchema.nullable(),
  contacts_close_at: DateTimeSchema.nullable(),
  /** "Provider didn't show" (C4.2, Q255, Q258): when Petra City marked it, and who. */
  no_show_at: DateTimeSchema.nullable(),
  no_show_by: IdSchema.nullable(),
  /** Seats on a shared departure (Stage H3, migration 045): that departure; null for every other booking. */
  departure_id: IdSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});

/**
 * One of the new Driver's shared departures (Stage H3, migration 045; Q306 A, Q312 A, Q323 A, Q332 A; design board 8):
 * a route of the listing, the day and time it leaves (Petra) and that moment, until when it keeps the car (twice the
 * route's time, the trip and the way back, Q324), the fewest passengers it runs with and its deadline (hours before it
 * leaves, and that moment). Added and cancelled by the driver at once, without review (Q332 A). At its deadline it runs
 * or, with too few passengers, it is cancelled and everyone refunded in full.
 */
export const TransportDepartureSchema = z.strictObject({
  id: IdSchema,
  listing_id: IdSchema,
  route_id: z.string().regex(VERSION_ID_PATTERN),
  day: DateSchema,
  start_time: z.string().regex(START_TIME_PATTERN),
  starts_at: DateTimeSchema,
  ends_at: DateTimeSchema,
  min_passengers: z.int().min(1).max(MAX_CAR_PASSENGERS),
  decide_hours: z.int().min(DECIDE_HOURS_MIN).max(DECIDE_HOURS_MAX),
  decides_at: DateTimeSchema,
  status: z.enum(DEPARTURE_STATUSES),
  cancelled_by: z.enum(DEPARTURE_CANCELLED_BY).nullable(),
  /** When it was decided at its deadline, or cancelled. */
  decided_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});
export type TransportDeparture = z.infer<typeof TransportDepartureSchema>;

/**
 * A provider's payout details (C4, Q247; migration 040; payouts.ts): how they are paid and the last 4 characters of
 * where; the details themselves are sealed in `sealed` (never sent), with the server's PAYOUT_KEY.
 */
export const PayoutDetailsSchema = z.strictObject({
  provider_id: IdSchema,
  method: z.enum(PAYOUT_METHODS),
  ending: z.string().max(8),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});

/**
 * A payout Petra City marked paid (C4.2; migration 040): numbered in order (PO-000001), the payout day and the last
 * service day it covers, the amount, the fee Petra City paid (Q252), the transfer's reference, where it went (how,
 * and the last 4 characters), whether it was the sandbox's money (Q248), who marked it and when. Kept as Jordanian
 * accounting law requires; the provider leaves it (set to empty) when deleted.
 */
export const PayoutSchema = z.strictObject({
  id: IdSchema,
  number: z.int().min(1),
  provider_id: IdSchema.nullable(),
  provider_name: z.string().max(200),
  payout_day: DateSchema,
  last_service_day: DateSchema,
  amount_fils: z.int().min(0),
  bookings: z.int().min(0),
  fee_fils: z.int().min(0).nullable(),
  reference: z.string().max(100).nullable(),
  method: z.enum(PAYOUT_METHODS),
  ending: z.string().max(8),
  sandbox: z.boolean(),
  paid_on: DateSchema,
  paid_by: IdSchema.nullable(),
  created_at: DateTimeSchema,
});
export type Payout = z.infer<typeof PayoutSchema>;

/**
 * A payment (Part 6, migration 030; payments.ts): the visitor's charge for a booking, or a refund paying a charge back,
 * in fils, with the payment company (the sandbox only for now, Q102), its own reference, how it was paid, and its
 * receipt's number once done (each once, in order: Q103). Kept with the booking, as Jordanian accounting law requires.
 * The payment page's key is kept only as a hash (`token_hash`, never sent).
 */
export const PaymentSchema = z.strictObject({
  id: IdSchema,
  booking_id: IdSchema,
  kind: z.enum(PAYMENT_KINDS),
  status: z.enum(PAYMENT_STATUSES),
  amount_fils: z.int().min(0),
  company: z.enum(PAYMENT_COMPANIES),
  /** The payment company's own reference for it. */
  company_ref: z.string().max(100).nullable(),
  /** How it was paid, as the company says: "Card (test)" in the sandbox. */
  method: z.string().max(60).nullable(),
  /** Its receipt's number once done: 124 is "R-000124". */
  receipt_no: z.int().min(1).nullable(),
  /** A refund: the charge it pays back. */
  refund_of: IdSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
  /** When it was paid, or paid back. */
  done_at: DateTimeSchema.nullable(),
});
export type Payment = z.infer<typeof PaymentSchema>;

/**
 * A review (stage D, migration 023; Q122–Q125): a visitor's stars (1–5) and words (optional) on a provider's listing,
 * after a checked-in booking for one that can be booked. Deleted with the visitor's account and with the listing (Q90).
 * The provider's public reply (D2) and a report (D3) have their columns here too.
 */
export const ReviewSchema = z.strictObject({
  id: IdSchema,
  account_id: IdSchema,
  listing_type: z.enum(['places', 'activities', 'amenities']),
  listing_id: IdSchema,
  /** null once the provider is deleted (their listings, and so these reviews, go with them). */
  provider_id: IdSchema.nullable(),
  /** The checked-in booking it was written after ("Booked through Petra City"); one review per booking. */
  booking_id: IdSchema.nullable(),
  stars: z.int().min(1).max(MAX_STARS),
  text: z.string().max(REVIEW_TEXT_MAX).nullable(),
  reply_text: z.string().max(REVIEW_TEXT_MAX).nullable(),
  replied_at: DateTimeSchema.nullable(),
  report_reason: z.string().max(REVIEW_REASON_MAX).nullable(),
  reported_at: DateTimeSchema.nullable(),
  /** When Petra City kept it after that report (D3, Q130): not reported again unless the visitor changes it. */
  report_kept_at: DateTimeSchema.nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});
export type Review = z.infer<typeof ReviewSchema>;
export type Booking = z.infer<typeof BookingSchema>;

/** One notification in an account's inbox (migration 019); deleted with the account. */
export const AccountNotificationSchema = z.strictObject({
  id: IdSchema,
  account_id: IdSchema,
  kind: z.enum(NOTIFICATION_KINDS),
  /** The listing's, offer's or business's name, or the update's title. */
  subject: z.string().max(200).nullable(),
  /** The reason it was sent back or refused. */
  note: z.string().max(1000).nullable(),
  target_type: z.enum(NOTIFICATION_TARGETS).nullable(),
  target_id: IdSchema.nullable(),
  created_at: DateTimeSchema,
  read_at: DateTimeSchema.nullable(),
});

/** An update Mohamad sent to providers from the dashboard (migration 019, Q100); never changed once sent. */
export const ProviderUpdateSchema = z.strictObject({
  id: IdSchema,
  title: z.string().max(120),
  message: z.string().max(2000),
  /** The provider categories it was for; empty for every provider. */
  audience: z.array(z.enum(PROVIDER_CATEGORIES)).nullable(),
  /** How many providers received it. */
  recipients: z.int().min(0),
  created_by: IdSchema.nullable(),
  created_at: DateTimeSchema,
});

/** One option as the database keeps it. */
export const OptionSchema = z.strictObject({
  id: IdSchema,
  list: z.string().max(40),
  value: z.string().max(64),
  label: LocalizedTextSchema,
  position: z.int().min(0),
  /** Built in: it came with the app (an open list's built-in options can be deleted, Q142). */
  system: z.boolean(),
  /**
   * No longer used (Mohamad, 2026-11-15, Q150): providers can choose every option of a list, and an option Mohamad does
   * not want is deleted. The column stays as it is.
   */
  providers: z.boolean(),
  /**
   * The provider who typed it in the app (Part 4, Q143 A, migration 028): their listing uses it at once; null for
   * Petra City's own options.
   */
  suggested_by: IdSchema.nullable(),
  /** A provider's option waiting for Mohamad's review: only their listings use it until he approves it. */
  waiting: z.boolean(),
  /**
   * What a trip interest includes (Stage G1, Q284, migration 043; planner/interests.ts): only the `trip_interest` list
   * uses it. Null for every other option.
   */
  rules: z.record(z.string(), z.unknown()).nullable(),
  created_at: DateTimeSchema,
  updated_at: DateTimeSchema,
});
export const AuditEntrySchema = z.strictObject({
  id: z.int().min(1),
  at: DateTimeSchema,
  user_id: IdSchema.nullable(),
  action: z.string().max(64),
  entity_type: z.string().max(40),
  entity_id: z.string().max(64).nullable(),
  before: z.unknown().nullable(),
  after: z.unknown().nullable(),
  note: z.string().nullable(),
});

const bytesColumn = z.int().min(0);
export const StorageUsageSchema = z.strictObject({
  id: z.int().min(1),
  measured_at: DateTimeSchema,
  content_bytes: bytesColumn,
  images_bytes: bytesColumn,
  audio_bytes: bytesColumn,
  database_bytes: bytesColumn,
  logs_bytes: bytesColumn,
  backups_bytes: bytesColumn,
  /** The SIQ website and everything else on the account. */
  other_bytes: bytesColumn,
  total_bytes: bytesColumn,
  quota_bytes: bytesColumn.nullable(),
});

export const ServerErrorCountSchema = z.strictObject({
  date: DateSchema,
  status: z.literal(COUNTED_ERROR_STATUSES),
  count: z.int().min(0),
});

/**
 * Every table and the schema of its rows. `extraColumns` are stored but never sent to the dashboard.
 * The migration test checks each table's columns against this list.
 */
export const TABLES = {
  users: { schema: UserSchema, extraColumns: ['password_hash'] },
  sessions: { schema: SessionSchema, extraColumns: [] },
  invitations: { schema: InvitationSchema, extraColumns: [] },
  login_attempts: { schema: LoginAttemptSchema, extraColumns: [] },
  audit_log: { schema: AuditEntrySchema, extraColumns: [] },
  sources: { schema: SourceSchema, extraColumns: [] },
  media: { schema: MediaSchema, extraColumns: [] },
  places: { schema: PlaceSchema, extraColumns: ['first_published_at'] },
  place_media: { schema: PlaceMediaSchema, extraColumns: [] },
  activity_media: { schema: ActivityMediaSchema, extraColumns: [] },
  amenity_media: { schema: AmenityMediaSchema, extraColumns: [] },
  app_visuals: { schema: AppVisualSchema, extraColumns: [] },
  settings: { schema: SettingSchema, extraColumns: [] },
  listing_availability: { schema: ListingAvailabilitySchema, extraColumns: [] },
  stay_nights: { schema: StayNightSchema, extraColumns: [] },
  room_nights: { schema: RoomNightSchema, extraColumns: [] },
  account_notifications: { schema: AccountNotificationSchema, extraColumns: [] },
  bookings: { schema: BookingSchema, extraColumns: [] },
  transport_departures: { schema: TransportDepartureSchema, extraColumns: [] },
  payments: { schema: PaymentSchema, extraColumns: ['token_hash'] },
  payout_details: { schema: PayoutDetailsSchema, extraColumns: ['sealed'] },
  payouts: { schema: PayoutSchema, extraColumns: [] },
  reviews: { schema: ReviewSchema, extraColumns: [] },
  provider_updates: { schema: ProviderUpdateSchema, extraColumns: [] },
  trail_nodes: { schema: TrailNodeSchema, extraColumns: [] },
  safe_points: { schema: SafePointSchema, extraColumns: [] },
  trail_edges: { schema: TrailEdgeSchema, extraColumns: [] },
  trails: { schema: TrailSchema, extraColumns: [] },
  trail_segments: { schema: TrailSegmentSchema, extraColumns: [] },
  trail_places: { schema: TrailPlaceSchema, extraColumns: [] },
  segment_closures: { schema: SegmentClosureSchema, extraColumns: [] },
  amenities: { schema: AmenitySchema, extraColumns: ['first_published_at'] },
  events: { schema: EventSchema, extraColumns: [] },
  activities: { schema: ActivitySchema, extraColumns: ['first_published_at'] },
  alerts: { schema: AlertSchema, extraColumns: [] },
  offers: { schema: OfferSchema, extraColumns: [] },
  content_versions: { schema: ContentVersionSchema, extraColumns: [] },
  accounts: { schema: AccountSchema, extraColumns: ['password_hash'] },
  account_sessions: { schema: AccountSessionSchema, extraColumns: [] },
  account_codes: { schema: AccountCodeSchema, extraColumns: [] },
  account_attempts: { schema: AccountAttemptSchema, extraColumns: [] },
  providers: { schema: ProviderSchema, extraColumns: [] },
  provider_documents: { schema: ProviderDocumentSchema, extraColumns: [] },
  options: { schema: OptionSchema, extraColumns: [] },
  storage_usage: { schema: StorageUsageSchema, extraColumns: [] },
  server_error_counts: { schema: ServerErrorCountSchema, extraColumns: [] },
} as const satisfies Record<string, { schema: z.ZodObject; extraColumns: readonly string[] }>;

export type TableName = keyof typeof TABLES;

export type Place = z.infer<typeof PlaceSchema>;
export type Trail = z.infer<typeof TrailSchema>;
export type TrailNode = z.infer<typeof TrailNodeSchema>;
export type SafePoint = z.infer<typeof SafePointSchema>;
export type TrailEdge = z.infer<typeof TrailEdgeSchema>;
export type TrailSegment = z.infer<typeof TrailSegmentSchema>;
export type TrailPlace = z.infer<typeof TrailPlaceSchema>;
export type SegmentClosure = z.infer<typeof SegmentClosureSchema>;
export type Amenity = z.infer<typeof AmenitySchema>;
export type ContentEvent = z.infer<typeof EventSchema>;
export type Activity = z.infer<typeof ActivitySchema>;
export type Alert = z.infer<typeof AlertSchema>;
export type Offer = z.infer<typeof OfferSchema>;
export type Media = z.infer<typeof MediaSchema>;
export type PlaceMedia = z.infer<typeof PlaceMediaSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type ContentVersion = z.infer<typeof ContentVersionSchema>;
export type User = z.infer<typeof UserSchema>;
export type Invitation = z.infer<typeof InvitationSchema>;
export type AuditEntry = z.infer<typeof AuditEntrySchema>;
export type StorageUsage = z.infer<typeof StorageUsageSchema>;
export type ServerErrorCount = z.infer<typeof ServerErrorCountSchema>;
export type AccountRecord = z.infer<typeof AccountSchema>;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type AccountClient = (typeof ACCOUNT_CLIENTS)[number];
export type AccountCodePurpose = (typeof ACCOUNT_CODE_PURPOSES)[number];
export type AccountAttemptKind = (typeof ACCOUNT_ATTEMPT_KINDS)[number];
export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number];
export type ProviderStatus = (typeof PROVIDER_STATUSES)[number];
