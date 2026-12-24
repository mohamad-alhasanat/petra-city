// A service provider's own listings and offers (M2; Mohamad, 2026-11-07, Q81–Q86), made in the app's Provider Mode.
// A listing is an ordinary record of the guide (a place, an experience or a transport service) owned by the provider:
// every new listing or change waits for Mohamad's review, and the app keeps the published version meanwhile (Q86).
// The provider writes only the listing's own fields; status, "Recommended", links and Petra City's notes stay with
// the dashboard. No source is needed (Q84).
//
// Field and problem messages are codes (`text_required`, `price_missing`…); the app words them.
import { z } from 'zod';
import { PhoneSchema } from './accounts.ts';
import {
  BOOKING_TIMINGS,
  CANCELLATIONS,
  MAX_BOOK_UNTIL_HOURS,
  MAX_GUESTS,
  MAX_PLACES,
  MAX_PRICE_FILS,
  MAX_START_TIMES,
  MEETING_POINT_MAX,
  START_TIME_PATTERN,
  STAY_CANCELLATIONS,
  VERSION_NAME_MAX,
  sortTimes,
} from './booking.ts';
import type { Cancellation } from './booking.ts';
import type { DepartureView } from './bookings.ts';
import { contactInText } from './contact.ts';
import { HoursInputSchema, locationInDistrict } from './content.ts';
import type { FieldProblem } from './content.ts';
import { IdSchema, MAX_KINDS, ROUTES_SERVICE, TOUR_GUIDE_KIND } from './model.ts';
import type { OptionList } from './options.ts';
import type { ListingRank } from './ranking.ts';
import {
  ExperienceInputSchema,
  TourInputSchema,
  experienceColumns,
  experienceInputOf,
  experienceOf,
  experienceProblems,
  tourColumns,
  tourInputOf,
  tourOf,
  tourProblems,
} from './questions/tour.ts';
import { StayInputSchema, stayColumns, stayInputOf, stayOf, stayPrice, stayProblems } from './questions/stay.ts';
import {
  RestaurantInputSchema,
  restaurantColumns,
  restaurantInputOf,
  restaurantOf,
  restaurantProblems,
} from './questions/restaurant.ts';
import { STAY_BOOK_UNTIL_HOURS, stayCancellationOf } from './questions/stayBooking.ts';
import {
  TransportInputSchema,
  isBookedService,
  isRoutesService,
  transportColumns,
  transportInputOf,
  transportOf,
  transportPrice,
  transportProblems,
} from './questions/transport.ts';
import {
  ChildAgeSchema,
  VersionsInputSchema,
  cancellationOf,
  priceCountOf,
  versionColumns,
  versionInputOf,
  versionProblems,
  versionsOf,
} from './versions.ts';
import type { ContentStatus, LocalizedText, ProviderCategory, TransportService } from './model.ts';

/** The tables a provider's listings live in. Offers are in `offers`. */
export const LISTING_TYPES = ['places', 'activities', 'amenities'] as const;
export type ListingType = (typeof LISTING_TYPES)[number];
export const isListingType = (value: string): value is ListingType =>
  (LISTING_TYPES as readonly string[]).includes(value);
/** The content types a provider may own (migration 012): their listings and offers. */
export const OWNED_CONTENT_TYPES = [...LISTING_TYPES, 'offers'] as const;
export const isOwnedType = (value: string): value is (typeof OWNED_CONTENT_TYPES)[number] =>
  (OWNED_CONTENT_TYPES as readonly string[]).includes(value);

export interface ListingRule {
  /** The table the listing is kept in. */
  readonly type: ListingType;
  /** The column that puts it in its app category, and its value; null when the provider chooses (an experience). */
  readonly fixed: { readonly field: 'category' | 'kind' | 'type'; readonly value: string } | null;
  /**
   * The choice list of the listing's own kind (Q88): an experience's kind (needed), a place to stay's, a restaurant's or
   * a transport's type (optional). Null when the kind is fixed (a guided tour).
   */
  readonly kindList: OptionList | null;
  /**
   * Several types, up to MAX_KINDS (Part 5, Q144 B): restaurants, places to stay and transport. An experience keeps one
   * kind, which decides its page in the app.
   */
  readonly manyKinds: boolean;
  /** A restaurant or a place to stay needs its pin on the map; a guide, a driver or an experience may have none. */
  readonly locationRequired: boolean;
  /** One price in JOD with its unit (Q83): needed except for restaurants, which give a price range in words. */
  readonly priceRequired: boolean;
  readonly priceInWords: boolean;
  /** How long it takes (experiences and tours). */
  readonly duration: boolean;
  /**
   * Visitors book it in the app (C1, Q104: Things To Do and Tour Guides first; Transportation from Stage F7, Q213): it
   * needs its booking rules to be sent. An activity's pin is where visitors meet the provider (booking.ts,
   * activityBooking); a transport listing's trip says where it picks them up (questions/transport.ts), and one "not
   * booked in the app" (rentals, buses sold per seat) is not booked.
   */
  readonly bookable: boolean;
  /**
   * The category's own questions (Stage F3 onwards), kept in the listing's `details` under the same name: a tour's, a
   * Things To Do listing's (Stage F4; questions/tour.ts), a transport listing's (Stage F7; questions/transport.ts), a
   * place to stay's (Stage F8; questions/stay.ts), a restaurant's (Stage F10; questions/restaurant.ts); null while the
   * category has none yet.
   */
  readonly questions: 'tour' | 'experience' | 'transport' | 'stay' | 'restaurant' | null;
}

/** What each kind of provider lists (their category from the application), and where it shows in the app. */
export const LISTING_RULES: Record<ProviderCategory, ListingRule> = {
  restaurant: {
    type: 'places',
    fixed: { field: 'category', value: 'food' },
    kindList: 'restaurant_type',
    manyKinds: true,
    locationRequired: true,
    priceRequired: false,
    priceInWords: true,
    duration: false,
    bookable: false,
    // Its meals, price level, seating and features, dietary options, alcohol, reservations and menu (Stage F10).
    questions: 'restaurant',
  },
  accommodation: {
    type: 'places',
    fixed: { field: 'category', value: 'accommodation' },
    kindList: 'accommodation_type',
    manyKinds: true,
    locationRequired: true,
    priceRequired: true,
    priceInWords: false,
    duration: false,
    // Booked in the app from Stage F9 (Q154), once it has check-in, check-out and a ready room type (Stage F8).
    bookable: true,
    questions: 'stay',
  },
  experience: {
    type: 'activities',
    fixed: null,
    kindList: 'activity_kind',
    manyKinds: false,
    locationRequired: false,
    priceRequired: true,
    priceInWords: false,
    duration: true,
    bookable: true,
    questions: 'experience',
  },
  tour_guide: {
    type: 'activities',
    fixed: { field: 'kind', value: TOUR_GUIDE_KIND },
    kindList: null,
    manyKinds: false,
    locationRequired: false,
    priceRequired: true,
    priceInWords: false,
    duration: true,
    bookable: true,
    questions: 'tour',
  },
  transport: {
    type: 'amenities',
    fixed: { field: 'type', value: 'transport' },
    kindList: 'transport_type',
    manyKinds: true,
    locationRequired: false,
    priceRequired: true,
    priceInWords: false,
    duration: false,
    // Stage F7 (Q213): trips with a driver; a listing "not booked in the app" keeps today's price and hours.
    bookable: true,
    questions: 'transport',
  },
};

/** Visitors book this category's listings in the app (C1, Q104; Transportation from Stage F7, Q213). */
export const isBookableCategory = (category: ProviderCategory): boolean => LISTING_RULES[category].bookable;

/**
 * Booked like a Things To Do listing or a tour (C1, Stage F5): a meeting point with its pin, places at each start time,
 * versions and children's ages. A transport listing is booked by its trip and vehicles instead (Stage F7).
 */
export const activityBooking = (rule: ListingRule): boolean => rule.bookable && rule.type === 'activities';

/**
 * A transport listing visitors book in the app (Stage F7): its service is one of the booked ones. One whose provider
 * has not answered yet (an app made before F7) or "not booked in the app" keeps today's price, unit and hours.
 */
export const tripBooking = (
  category: ProviderCategory,
  transport: { readonly service: TransportService | null } | null | undefined,
): boolean => LISTING_RULES[category].questions === 'transport' && isBookedService(transport?.service);

/**
 * The new Driver's listing (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339): rides on its routes. Priced by its
 * routes, open in its working hours, booked up to the pickup (Q338) and confirmed at once (Q329); no meeting point of its
 * own (each route has its two points) and no service types.
 */
export const routesListing = (
  category: ProviderCategory,
  transport: { readonly service: TransportService | null } | null | undefined,
): boolean => LISTING_RULES[category].questions === 'transport' && isRoutesService(transport?.service);

/** Offers come from restaurants, places to stay and experiences (Q66, Q75): not from transport services. */
export const OFFER_PROVIDER_CATEGORIES = [
  'restaurant',
  'accommodation',
  'experience',
  'tour_guide',
] as const satisfies readonly ProviderCategory[];
export const canMakeOffers = (category: ProviderCategory): boolean =>
  (OFFER_PROVIDER_CATEGORIES as readonly string[]).includes(category);

/** A price in fils as people read it in JOD: 12500 → "12.5", 12000 → "12", 12345 → "12.345". */
export const formatJod = (fils: number): string => String(Math.round(fils) / 1000);

/** A price typed in JOD ("12.5", "12,5") in fils, or null when it is not a number. */
export function parseJod(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 ? Math.round(value * 1000) : null;
}

/** The most photos a provider adds to one listing (M2.4). */
export const MAX_LISTING_PHOTOS = 12;
/** A place to stay's, whose room types pick from them (Stage F8, Q226). */
export const MAX_STAY_PHOTOS = 20;
/** The most photos one listing of this category has. */
export const maxListingPhotos = (category: ProviderCategory | null | undefined): number =>
  category === 'accommodation' ? MAX_STAY_PHOTOS : MAX_LISTING_PHOTOS;

/** Petra City's commission on a completed booking, in percent of the listed price (Provider Agreement §4, Q79). */
export const COMMISSION_PERCENT = 20;

/** What the provider is paid for a booking at this listed price, in fils (the price less the commission). */
export const providerShareFils = (priceFils: number): number =>
  Math.round((priceFils * (100 - COMMISSION_PERCENT)) / 100);

// ── What the app sends ──────────────────────────────────────────────────────────────────────────

const trimmedOrNull = (value: unknown) => {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(trimmedOrNull, schema.nullable());
const requiredText = (max: number) => z.string().trim().min(1, 'text_required').max(max, 'text_too_long');
const UrlInput = z.url({ protocol: /^https?$/, error: 'url_invalid' }).max(2048, 'text_too_long');
/** Values of an open choice list (checked by the API, Q88), in the order chosen. */
const OptionValues = z
  .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
  .max(40, 'choice_required')
  .default([]);
const whole = (max: number) => z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(max, 'number_invalid');

/**
 * A listing as the provider fills it in, whatever its kind; the rules of the provider's category (LISTING_RULES) say
 * which fields count and which are needed (listingProblems). Texts are in the provider's words, plain.
 */
export const ListingInputSchema = z.strictObject({
  name: requiredText(200),
  description: requiredText(4000),
  /** Its kind or type, from the category's choice list (LISTING_RULES.kindList; checked by the API, Q88). */
  kind: optional(z.string().max(64, 'choice_required')),
  /**
   * Its types where it may have several (LISTING_RULES.manyKinds; Part 5, Q144 B): up to MAX_KINDS, `kind` being the
   * first. Null from an app made before, which sends its first type as `kind`.
   */
  kinds: z
    .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
    .max(MAX_KINDS, 'too_many_kinds')
    .nullable()
    .default(null),
  lng: optional(z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid')),
  lat: optional(z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid')),
  phone: PhoneSchema,
  whatsapp: optional(PhoneSchema),
  website: optional(UrlInput),
  /** A simple week plus a note (Q85). */
  hours: optional(HoursInputSchema),
  price_fils: optional(whole(MAX_PRICE_FILS)),
  /** A value of the `price_unit` choice list (checked by the API, Q88). */
  price_unit: optional(z.string().max(32, 'choice_required')),
  /** Restaurants: the price range in words (Q83). */
  price_info: optional(z.string().max(200, 'text_too_long')),
  /** Experiences and tours, in minutes. */
  duration_min: optional(whole(10080)),
  /**
   * What is included and not included (values of the `included_item` list), the languages it is offered in
   * (`language`), and who can join (B1, Q96, 2026-11-09). An app made before sends none of them.
   */
  included: OptionValues,
  not_included: OptionValues,
  languages: OptionValues,
  wheelchair: z.boolean({ error: 'choice_required' }).nullable().default(null),
  stroller: z.boolean({ error: 'choice_required' }).nullable().default(null),
  /**
   * How visitors book it (C1, 2026-11-10; booking.ts): at set start times or any time in the opening hours, booking
   * closing some hours before the start, the most guests in one booking, confirmed by the provider or at once, and the
   * meeting point in words (its pin is lng/lat). Asked of bookable listings only; an app made before sends none.
   */
  booking_timing: optional(z.enum(BOOKING_TIMINGS, { error: 'choice_required' })),
  start_times: z
    .array(z.string().trim().regex(START_TIME_PATTERN, 'time_invalid'))
    .max(MAX_START_TIMES, 'times_too_many')
    .default([]),
  book_until_hours: optional(whole(MAX_BOOK_UNTIL_HOURS)),
  max_guests: optional(z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_GUESTS, 'number_invalid')),
  instant_confirm: z.boolean({ error: 'choice_required' }).default(false),
  meeting_point: optional(z.string().max(MEETING_POINT_MAX, 'text_too_long')),
  /** Places at each start time; for "any time in opening hours", places per day (C2.1, Q112). */
  places: optional(z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_PLACES, 'number_invalid')),
  /**
   * A tour guide's answers to the tour's questions (Stage F3, Q182–Q184), every one optional. Null when not sent (an app
   * made before, or a category without them): the listing keeps the answers it has.
   */
  tour: TourInputSchema.nullable().default(null),
  /** A Things To Do provider's answers to its own questions (Stage F4, Q185–Q192), the same way. */
  experience: ExperienceInputSchema.nullable().default(null),
  /**
   * A driver's trip and vehicles (Stage F7, Q212–Q218; questions/transport.ts). Null when not sent (an app made before
   * F7): the listing keeps its answers and is not booked in the app.
   */
  transport: TransportInputSchema.nullable().default(null),
  /**
   * A place to stay's check-in and check-out, facilities, house rules and room types (Stage F8, Q220–Q227;
   * questions/stay.ts). Null when not sent (a category without them): the listing keeps its answers.
   */
  stay: StayInputSchema.nullable().default(null),
  /**
   * A restaurant's meals, price level, seating and features, dietary options, alcohol, reservations and menu (Stage F10,
   * Q238–Q245; questions/restaurant.ts), every one optional. Null when not sent (an app made before F10): the listing
   * keeps its answers.
   */
  restaurant: RestaurantInputSchema.nullable().default(null),
  /**
   * Versions, children and cancellation (Stage F5, Q156, Q157, Q160, Q163, Q194–Q198; versions.ts): the first version's
   * name, child price (per person) and group size (one price for the party, Q195); the children's ages; the second and
   * third versions; the cancellation rule. Undefined when not sent (an app made before F5): the listing keeps its own.
   */
  version_name: z
    .preprocess(
      (value) => (typeof value === 'string' ? value.trim() || null : value),
      z.string().max(VERSION_NAME_MAX, 'text_too_long').nullable(),
    )
    .optional(),
  child_price_fils: optional(whole(MAX_PRICE_FILS)).optional(),
  group_size: optional(
    z.int({ error: 'number_invalid' }).min(1, 'number_invalid').max(MAX_GUESTS, 'number_invalid'),
  ).optional(),
  child_age_from: ChildAgeSchema.optional(),
  child_age_to: ChildAgeSchema.optional(),
  versions: VersionsInputSchema.nullable().optional(),
  /**
   * A tour's, an activity's or a trip's two rules, or a place to stay's five (Stage F9, Q156); a stay's settings are
   * written only when this is sent (an app made before F9 sends none).
   */
  cancellation: z.enum(STAY_CANCELLATIONS, { error: 'choice_required' }).nullable().optional(),
});
export type ListingInput = z.infer<typeof ListingInputSchema>;

/**
 * A listing saved while the provider writes it (B1: Add a listing in steps, Finish later): only the name is needed;
 * "Send for review" checks the rest (ListingInputSchema, sendProblems). The new Driver's draft may wait for its name
 * (Stage H): its vehicle, which names it, comes at step 3, after the rides and the routes.
 */
export const ListingDraftSchema = ListingInputSchema.extend({
  name: z.string().trim().max(200, 'text_too_long').default(''),
  description: z.string().trim().max(4000, 'text_too_long').default(''),
  phone: z.preprocess(
    (value) => (typeof value === 'string' ? value.trim() : (value ?? '')),
    z.union([z.literal(''), PhoneSchema]),
  ),
}).superRefine((input, ctx) => {
  if (input.name === '' && input.transport?.service !== ROUTES_SERVICE) {
    ctx.addIssue({ code: 'custom', path: ['name'], message: 'text_required' });
  }
});

/** Photos needed to send a listing for review (Q94, as on Viator); more make it Excellent (quality.ts). */
export const PHOTOS_TO_SEND = 3;

/**
 * What stops a listing from being sent for review, for the app's last step (Check and send): the boxes every listing
 * needs, listingProblems, and fewer than PHOTOS_TO_SEND photos. The API checks the same when it is sent.
 */
export function sendProblems(category: ProviderCategory, input: ListingInput, photos: number): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const field of ['name', 'description', 'phone'] as const) {
    if (input[field].trim() === '') problems.push({ field, message: 'text_required' });
  }
  problems.push(...listingProblems(category, input));
  if (photos < PHOTOS_TO_SEND) problems.push({ field: 'photos', message: 'photos_needed' });
  return problems;
}

/** What a listing still needs, for the provider's category (beyond the shape ListingInputSchema checks). */
export function listingProblems(category: ProviderCategory, input: ListingInput): FieldProblem[] {
  const rule = LISTING_RULES[category];
  const problems: FieldProblem[] = [];
  // Visitors book in the app: no phone number, link or email in the listing's own words (Q89), nor in its versions'
  // names (Stage F5).
  for (const field of ['name', 'description', 'price_info', 'meeting_point', 'version_name'] as const) {
    if (contactInText(input[field])) problems.push({ field, message: 'contact_in_text' });
  }
  (input.versions ?? []).forEach((v, i) => {
    if (contactInText(v.name)) problems.push({ field: `versions.${i}.name`, message: 'contact_in_text' });
  });
  if (category === 'experience' && input.kind === null) problems.push({ field: 'kind', message: 'choice_required' });
  // A transport listing visitors book (Stage F7): priced by its vehicles, picked up where visitors say.
  const trips = tripBooking(category, input.transport);
  // The new Driver (Stage H): priced by its routes, booked in its working hours (design board 8).
  const routes = routesListing(category, input.transport);
  if ((input.lng === null) !== (input.lat === null)) {
    problems.push({ field: input.lng === null ? 'lng' : 'lat', message: 'location_incomplete' });
  } else if (input.lng === null) {
    // An activity's pin is its meeting point (C1).
    if (rule.locationRequired || activityBooking(rule)) problems.push({ field: 'lng', message: 'location_missing' });
  } else if (!locationInDistrict(input)) {
    // Petra City shows only Petra District (CLAUDE.md: scope).
    problems.push({ field: 'lng', message: 'outside_boundary' });
  }
  // A place to stay is priced by its room types (Stage F8, Q225).
  const stays = rule.questions === 'stay';
  if (rule.priceRequired && !trips && !routes && !stays) {
    if (input.price_fils === null) problems.push({ field: 'price_fils', message: 'price_missing' });
    if (input.price_unit === null) problems.push({ field: 'price_unit', message: 'choice_required' });
  }
  if (activityBooking(rule)) {
    problems.push(...bookingProblems(input));
    // Each version's price, places, start times and limits, and the children's ages (Stage F5).
    problems.push(...versionProblems(listingColumns(category, input)));
  }
  // A trip's pickup times, book until and the hours they need (Stage F7, Q215); no meeting point.
  if (trips) problems.push(...bookingProblems(input, { meetingPoint: false }));
  // The new Driver's languages, one at least (design board 6), its working hours, one day at least (board 8, "Turn on
  // at least one day"), and its cancellation rule, chosen by the driver for the whole car and seats alike (Q337 A).
  if (routes) {
    if (input.languages.length === 0) problems.push({ field: 'languages', message: 'choice_required' });
    if (!workingDays(input.hours)) problems.push({ field: 'hours', message: 'hours_needed' });
    if (!input.cancellation) problems.push({ field: 'cancellation', message: 'choice_required' });
  }
  // A transport listing's service, trip and vehicles (Stage F7): what its service needs, no contact details in the
  // words. An app made before F7 sends none: the listing is not booked in the app, as before.
  if (rule.questions === 'transport' && input.transport) {
    problems.push(...transportProblems(transportColumns(input.transport), 'transport'));
  }
  // A place to stay's check-in and check-out and at least one room type (Stage F8, plan approved 2026-11-25): sending
  // needs them, so a stay already live has them with its next change.
  if (stays) problems.push(...stayProblems(input.stay ? stayColumns(input.stay) : null, 'stay'));
  // Booking (Stage F9): a stay's last booking for a night is one of its four; a tour's, an activity's or a trip's
  // cancellation one of its two (a stay's five are its own, Q156).
  if (stays && input.book_until_hours !== null) {
    if (!(STAY_BOOK_UNTIL_HOURS as readonly number[]).includes(input.book_until_hours)) {
      problems.push({ field: 'book_until_hours', message: 'choice_required' });
    }
  }
  if (!stays && input.cancellation && !(CANCELLATIONS as readonly string[]).includes(input.cancellation)) {
    problems.push({ field: 'cancellation', message: 'choice_required' });
  }
  // A tour's or a Things To Do listing's answers (Stages F3, F4): spots inside Petra District, no contact details in
  // the words.
  if (rule.questions === 'tour' && input.tour) problems.push(...tourProblems(tourColumns(input.tour), 'tour'));
  if (rule.questions === 'experience' && input.experience) {
    problems.push(...experienceProblems(experienceColumns(input.experience), 'experience'));
  }
  // A restaurant's menu (Stage F10): each section named and with a dish, each dish named, no contact details (Q89).
  if (rule.questions === 'restaurant' && input.restaurant) {
    problems.push(...restaurantProblems(restaurantColumns(input.restaurant), 'restaurant'));
  }
  return problems;
}

/**
 * What a bookable listing's own booking rules still need (C1, Q108): when visitors can come, book until, the meeting
 * point (an activity's; a trip has none, Stage F7). Each version's start times, places and most in one booking are
 * versionProblems' (Stage F5); a trip's set pickup times need at least one.
 */
export function bookingProblems(
  input: ListingInput,
  { meetingPoint = true }: { meetingPoint?: boolean } = {},
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  if (input.booking_timing === null) problems.push({ field: 'booking_timing', message: 'choice_required' });
  else if (input.booking_timing === 'opening_hours' && input.hours === null) {
    problems.push({ field: 'hours', message: 'hours_needed' });
  } else if (!meetingPoint && input.booking_timing === 'start_times' && input.start_times.length === 0) {
    problems.push({ field: 'start_times', message: 'times_needed' });
  }
  if (input.book_until_hours === null) problems.push({ field: 'book_until_hours', message: 'number_required' });
  if (meetingPoint && input.meeting_point === null) {
    problems.push({ field: 'meeting_point', message: 'text_required' });
  }
  return problems;
}

const text = (value: string | null): LocalizedText | null => (value === null || value === '' ? null : { en: value });

/** At least one day open in the week's hours (the new Driver's working hours, Stage H). */
const workingDays = (hours: ListingInput['hours']): boolean =>
  (hours?.periods ?? []).some((p) => Object.values(p.days).some((d) => d !== null && d !== 'closed'));
/** None chosen is stored as null. */
const list = (values: readonly string[]): string[] | null => (values.length === 0 ? null : [...values]);

/**
 * A listing's types where it may have several (Part 5): the ones sent, or, from an app made before (null), its one
 * type; each once, in the order chosen.
 */
export const kindsOf = (input: Pick<ListingInput, 'kind' | 'kinds'>): string[] => [
  ...new Set(input.kinds ?? (input.kind ? [input.kind] : [])),
];
const english = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value;
  return (value as LocalizedText).en ?? null;
};

/**
 * The columns a listing writes in its table. Fields that do not apply to the category are left empty (a restaurant has
 * no single price; a place to stay no price range in words). The record's own grouping column (place category, kind
 * of experience, service type) is set here too, so the listing always lands in its category.
 */
export function listingColumns(category: ProviderCategory, input: ListingInput): Record<string, unknown> {
  const rule = LISTING_RULES[category];
  const price = rule.priceInWords
    ? { price_fils: null, price_unit: null }
    : { price_fils: input.price_fils, price_unit: input.price_unit };
  const shared = {
    lng: input.lng,
    lat: input.lat,
    // A draft may have no phone yet (B1).
    phone: input.phone === '' ? null : input.phone,
    whatsapp: input.whatsapp,
    hours: input.hours,
    ...price,
    included: list(input.included),
    not_included: list(input.not_included),
    languages: list(input.languages),
    wheelchair: input.wheelchair,
    stroller: input.stroller,
  };
  // Several types (Part 5): `kind` is the first, for app builds made before.
  const kinds = rule.manyKinds ? kindsOf(input) : input.kind ? [input.kind] : [];
  if (rule.type === 'places') {
    // A place to stay's answers (Stage F8): written only when sent. Its price is its cheapest room type per night
    // (Q225), and check-in and check-out take the place of opening hours (Q227): hours saved before are kept.
    const stay = rule.questions === 'stay' && input.stay ? stayColumns(input.stay) : undefined;
    const columns: Record<string, unknown> = { ...shared };
    // How guests book it (Stage F9; Q230, Q156): written when an app that asks it sends its cancellation rule.
    if (rule.questions === 'stay' && input.cancellation) {
      Object.assign(columns, {
        instant_confirm: input.instant_confirm,
        book_until_hours: (STAY_BOOK_UNTIL_HOURS as readonly number[]).includes(input.book_until_hours ?? 0)
          ? (input.book_until_hours ?? 0)
          : 0,
        cancellation: input.cancellation,
      });
    }
    // A restaurant's answers and menu (Stage F10): written only when sent, so an app made before keeps the ones it has.
    const restaurant =
      rule.questions === 'restaurant' && input.restaurant ? restaurantColumns(input.restaurant) : undefined;
    if (restaurant !== undefined) columns.details = restaurant ? { restaurant } : null;
    if (stay !== undefined) {
      const roomPrice = stayPrice(stay);
      delete columns.hours;
      Object.assign(columns, {
        details: stay ? { stay } : null,
        price_fils: roomPrice?.price_fils ?? null,
        price_unit: roomPrice?.price_unit ?? null,
      });
    }
    return {
      ...columns,
      name: text(input.name),
      description: text(input.description),
      category: rule.fixed?.value,
      kind: kinds[0] ?? null,
      kinds: list(kinds),
      official_url: input.website,
      price_info: rule.priceInWords ? text(input.price_info) : null,
    };
  }
  if (rule.type === 'activities') {
    // A tour's or a Things To Do listing's answers (Stages F3, F4): written only when sent, so an app made before
    // keeps the ones the listing has.
    const answers =
      rule.questions === 'tour' && input.tour
        ? { tour: tourColumns(input.tour) }
        : rule.questions === 'experience' && input.experience
          ? { experience: experienceColumns(input.experience) }
          : undefined;
    // Versions, children and cancellation (Stage F5): written only when sent; a field that does not apply to how the
    // first version's price counts is left empty (a child price per person only, a group size for one price per party).
    const count = priceCountOf(input.price_unit);
    const sent = <T>(value: T | undefined, column: string, keep: (v: T) => unknown = (v) => v) =>
      value === undefined ? {} : { [column]: keep(value) };
    return {
      ...shared,
      ...(answers === undefined ? {} : { details: Object.values(answers)[0] ? answers : null }),
      ...sent(input.version_name, 'version_name', (v) => text(v)),
      ...sent(input.child_price_fils, 'child_price_fils', (v) => (count === 'person' ? v : null)),
      ...sent(input.group_size, 'group_size', (v) => (count === 'group' ? v : null)),
      ...sent(input.child_age_from, 'child_age_from'),
      ...sent(input.child_age_to, 'child_age_to'),
      ...sent(input.versions, 'versions', (list) =>
        list && list.length > 0 ? list.map((v) => versionColumns(v, input.booking_timing)) : null,
      ),
      ...(input.cancellation && tourRule(input.cancellation) ? { cancellation: input.cancellation } : {}),
      title: text(input.name),
      description: text(input.description),
      kind: rule.fixed?.value ?? input.kind,
      website: input.website,
      duration_min: input.duration_min,
      // C1: the booking rules (start times only when the listing has set start times).
      booking_timing: input.booking_timing,
      start_times: input.booking_timing === 'start_times' ? list(sortTimes(input.start_times)) : null,
      book_until_hours: input.book_until_hours,
      // One price for the party counts its people against the group size instead (Q195).
      max_guests: count === 'group' ? null : input.max_guests,
      instant_confirm: input.instant_confirm,
      meeting_point: text(input.meeting_point),
      places: input.places,
    };
  }
  // A transport listing's trip and vehicles (Stage F7): written only when sent, so an app made before keeps the ones the
  // listing has. One booked in the app is priced from its cheapest vehicle and has its booking rules (Q215, Q156); one
  // not booked in the app has none, and keeps its own price and unit.
  const transport = rule.questions === 'transport' && input.transport ? transportColumns(input.transport) : undefined;
  // The new Driver (Stage H): booked in its working hours, up to the pickup (Q338), confirmed at once (Q329); priced from
  // its cheapest whole car, else its cheapest seat.
  const routes = transport !== undefined && isRoutesService(transport?.service);
  const booked = transport !== undefined && (isBookedService(transport?.service) || routes);
  const tripPrice = booked ? transportPrice(transport) : null;
  return {
    ...shared,
    ...(booked ? { price_fils: tripPrice?.price_fils ?? null, price_unit: tripPrice?.price_unit ?? null } : {}),
    ...(transport === undefined
      ? {}
      : {
          details: transport ? { transport } : null,
          booking_timing: routes ? 'opening_hours' : booked ? input.booking_timing : null,
          start_times:
            !routes && booked && input.booking_timing === 'start_times' ? list(sortTimes(input.start_times)) : null,
          book_until_hours: routes ? 0 : booked ? input.book_until_hours : null,
          instant_confirm: routes || (booked && input.instant_confirm),
          ...(input.cancellation && tourRule(input.cancellation) ? { cancellation: input.cancellation } : {}),
        }),
    // The new Driver's draft may wait for its name (Stage H): the column always holds a text.
    name: text(input.name) ?? { en: '' },
    notes: text(input.description),
    type: rule.fixed?.value,
    kind: kinds[0] ?? null,
    kinds: list(kinds),
    website: input.website,
  };
}

/** A tour's, an activity's or a trip's own cancellation rule (Q156): never a stay's longer ones. */
const tourRule = (value: string): value is Cancellation => (CANCELLATIONS as readonly string[]).includes(value);

/** A listing's record (or its published copy) as the provider's form shows it. */
export function listingFromRecord(type: ListingType, record: Readonly<Record<string, unknown>>): ListingInput {
  const value = <T>(key: string): T | null => (record[key] ?? null) as T | null;
  const stayRecord = type === 'places' && record.category === 'accommodation';
  return {
    name: english(type === 'activities' ? record.title : record.name) ?? '',
    description: english(type === 'amenities' ? record.notes : record.description) ?? '',
    kind: value<string>('kind'),
    // A record from before Part 5 has its one type only.
    kinds:
      type === 'activities'
        ? null
        : (value<string[]>('kinds') ?? (typeof record.kind === 'string' ? [record.kind] : [])),
    lng: value<number>('lng'),
    lat: value<number>('lat'),
    phone: value<string>('phone') ?? '',
    whatsapp: value<string>('whatsapp'),
    website: type === 'places' ? value<string>('official_url') : value<string>('website'),
    hours: value<ListingInput['hours']>('hours'),
    price_fils: value<number>('price_fils'),
    price_unit: value<ListingInput['price_unit']>('price_unit'),
    price_info: type === 'places' ? english(record.price_info) : null,
    duration_min: type === 'activities' ? value<number>('duration_min') : null,
    included: value<string[]>('included') ?? [],
    not_included: value<string[]>('not_included') ?? [],
    languages: value<string[]>('languages') ?? [],
    wheelchair: value<boolean>('wheelchair'),
    stroller: value<boolean>('stroller'),
    // A transport listing has booking rules too (Stage F7), without a meeting point, places or most guests; a place to
    // stay (Stage F9) has its last booking for a night and Confirm instantly.
    booking_timing: type !== 'places' ? value<ListingInput['booking_timing']>('booking_timing') : null,
    start_times: type !== 'places' ? (value<string[]>('start_times') ?? []) : [],
    book_until_hours: type !== 'places' || stayRecord ? value<number>('book_until_hours') : null,
    max_guests: type === 'activities' ? value<number>('max_guests') : null,
    instant_confirm: (type !== 'places' || stayRecord) && record.instant_confirm === true,
    meeting_point: type === 'activities' ? english(record.meeting_point) : null,
    places: type === 'activities' ? value<number>('places') : null,
    tour: type === 'activities' && record.kind === TOUR_GUIDE_KIND ? tourInputOf(tourOf(record)) : null,
    experience:
      type === 'activities' && record.kind !== TOUR_GUIDE_KIND ? experienceInputOf(experienceOf(record)) : null,
    transport: type === 'amenities' ? transportInputOf(transportOf(record)) : null,
    stay: type === 'places' && record.category === 'accommodation' ? stayInputOf(stayOf(record)) : null,
    restaurant: type === 'places' && record.category === 'food' ? restaurantInputOf(restaurantOf(record)) : null,
    ...(type === 'amenities' ? { cancellation: cancellationOf(record) } : {}),
    ...(stayRecord ? { cancellation: stayCancellationOf(record) } : {}),
    ...(type === 'activities'
      ? {
          version_name: english(record.version_name),
          child_price_fils: value<number>('child_price_fils'),
          group_size: value<number>('group_size'),
          child_age_from: value<number>('child_age_from'),
          child_age_to: value<number>('child_age_to'),
          versions: versionsOf(record).slice(1).map(versionInputOf),
          cancellation: cancellationOf(record),
        }
      : {}),
  };
}

// ── Offers ──────────────────────────────────────────────────────────────────────────────────────

const RequiredDate = z.preprocess(
  trimmedOrNull,
  z.iso.date({ error: (issue) => (issue.input === null ? 'date_required' : 'date_invalid') }),
);

/** An offer on one of the provider's restaurants, places to stay or experiences (Q66, Q75). */
export const ProviderOfferInputSchema = z
  .strictObject({
    /** The provider's own listing the offer comes from. */
    listing_id: IdSchema,
    title: requiredText(120),
    details: optional(z.string().max(2000, 'text_too_long')),
    starts_on: optional(z.iso.date({ error: 'date_invalid' })),
    ends_on: RequiredDate,
  })
  .superRefine((value, ctx) => {
    if (value.starts_on && value.ends_on < value.starts_on) {
      ctx.addIssue({ code: 'custom', path: ['ends_on'], message: 'ends_before_start' });
    }
    for (const field of ['title', 'details'] as const) {
      if (contactInText(value[field])) ctx.addIssue({ code: 'custom', path: [field], message: 'contact_in_text' });
    }
  });
export type ProviderOfferInput = z.infer<typeof ProviderOfferInputSchema>;

/** An offer's record as the provider's form shows it. */
export function offerFromRecord(record: Readonly<Record<string, unknown>>): ProviderOfferInput {
  return {
    listing_id: String(record.place_id ?? record.activity_id ?? ''),
    title: english(record.title) ?? '',
    details: english(record.details),
    starts_on: (record.starts_on ?? null) as string | null,
    ends_on: String(record.ends_on ?? ''),
  };
}

// ── Requests and answers ────────────────────────────────────────────────────────────────────────

/** POST /account/listings, POST /account/offers: `data` is checked against the input schema. */
export const CreateListingRequestSchema = z.strictObject({ data: z.unknown() });
/**
 * POST /account/listings/:type/:id, POST /account/offers/:id: with the revision the provider saw. A listing is saved as
 * a draft, or sent for review with `send` (B1, 2026-11-09); an offer is always sent.
 */
export const SaveListingRequestSchema = z.strictObject({
  revision: z.int().min(1),
  data: z.unknown(),
  send: z.boolean().optional(),
});

/**
 * Where a listing or offer stands, as the provider sees it:
 * - draft: saved by the provider, not sent for review yet (B1; a live listing keeps its live version meanwhile);
 * - waiting: new, waiting for review; change_waiting: live, and a change waits for review;
 * - live: in the app as it is; sent_back: not approved, with Mohamad's reason (a live version stays in the app).
 * A deleted listing is gone (Q90): there is no archived state.
 */
export const LISTING_STATES = ['draft', 'waiting', 'change_waiting', 'live', 'sent_back'] as const;
export type ListingState = (typeof LISTING_STATES)[number];

export function listingState(
  status: ContentStatus,
  live: boolean,
  reviewNote: string | null,
  providerDraft = false,
): ListingState {
  if (status === 'published') return 'live';
  // Sent back: the reason stays in view while the provider changes it.
  if (status === 'draft' && reviewNote) return 'sent_back';
  if (status === 'draft' && providerDraft) return 'draft';
  // In review, or a draft of Petra City's own corrections.
  return live ? 'change_waiting' : 'waiting';
}

interface OwnedView {
  readonly id: string;
  readonly state: ListingState;
  /** A published version is in the app. */
  readonly live: boolean;
  /** Why it was sent back, when it was. */
  readonly review_note: string | null;
  readonly revision: number;
  readonly updated_at: string;
}

/** A photo of a provider's listing (M2.4), served to its provider at `url` (with their sign-in). */
export interface ListingPhoto {
  readonly id: string;
  readonly url: string;
  readonly width: number | null;
  readonly height: number | null;
}

/** One of the provider's listings: its current version (what waits for review, or what is live). */
export interface ProviderListing extends OwnedView {
  readonly type: ListingType;
  readonly listing: ListingInput;
  /** Its photos in order (the first opens it in the app). */
  readonly photos: readonly ListingPhoto[];
  /** Its place in the Petra City order (Stage F1) while it is live; null otherwise. */
  readonly rank: ListingRank | null;
  /** Out of the app until one of the business's licence documents is checked (Stage F6, Q173). */
  readonly paused: boolean;
  /**
   * Its published version is a trip booked the old way (Stage F7): out of the app, so not live, until its driver's
   * routes are published (Stage H, Q317 A).
   */
  readonly old_trip: boolean;
  /** A place to stay's official rating, set only by Petra City (Stage F8, Q165); null otherwise. */
  readonly official_rating: string | null;
  /**
   * A Driver listing's shared departures still to leave, soonest first, with their seats booked (Stage H3): Provider
   * Mode's Today and Calendar show them. Missing for every other listing.
   */
  readonly departures?: readonly DepartureView[];
}

export interface ProviderOfferView extends OwnedView {
  readonly offer: ProviderOfferInput;
  /** The name of the listing it comes from. */
  readonly listing_name: string;
}

/** GET /account/listings */
export interface ProviderListings {
  readonly category: ProviderCategory;
  readonly listings: readonly ProviderListing[];
  readonly offers: readonly ProviderOfferView[];
}
