// A listing on one of the five provider pages, one step at a time (Stage F2; Mohamad, 2026-11-18, Q178, Q179): which of
// today's fields each step holds. Every field of the form is in exactly one step (steps.test.ts checks it), so nothing
// is added or removed and every field keeps its words. Each category's own questions get a step of their own (Stage
// F3: a tour's, The tour, on Tour Guides; F4: a Things To Do listing's, The experience).
import type { ContentType, RankedCategory } from '@petra-city/shared';
import { categoryOf, isRankedCategory } from '@petra-city/shared';

export type StepId =
  | 'basics'
  | 'details'
  | 'tour'
  | 'experience'
  | 'trip'
  | 'stay'
  | 'restaurant'
  | 'menu'
  | 'price'
  | 'hours'
  | 'rooms'
  | 'booking'
  | 'location'
  | 'photos'
  | 'publish';

/** The tables whose records can be listings on the five pages: experiences, places, services. */
export type StepType = 'activities' | 'places' | 'amenities';

export interface Step {
  readonly id: StepId;
  /** The form's fields in this step, in this order. */
  readonly fields: readonly string[];
}

const ACTIVITY_BASICS: Step = {
  id: 'basics',
  fields: ['title', 'kind', 'provider', 'description', 'website', 'phone', 'whatsapp'],
};
const ACTIVITY_DETAILS: Step = {
  id: 'details',
  fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'],
};
const ACTIVITY_REST: readonly Step[] = [
  // Stage F5 (canvas screen 9, approved 2026-11-19): up to 3 versions, each with its own length, price, start times,
  // places and most per booking, then the children's ages and the cancellation rule; the opening hours stay here.
  {
    id: 'price',
    fields: [
      'version_name',
      'duration_min',
      'price_fils',
      'price_unit',
      'child_price_fils',
      'group_size',
      'start_times',
      'places',
      'max_guests',
      'versions',
      'child_age_from',
      'child_age_to',
      'cancellation',
      'price_info',
      'hours',
    ],
  },
  {
    id: 'booking',
    fields: ['booking_timing', 'book_until_hours', 'instant_confirm', 'meeting_point', 'booking_url'],
  },
  { id: 'location', fields: ['place_id'] },
  { id: 'photos', fields: [] },
  { id: 'publish', fields: ['recommended'] },
];

const PLACE_BASICS: Step = {
  id: 'basics',
  fields: ['name', 'category', 'kinds', 'summary', 'description', 'official_url', 'phone', 'whatsapp'],
};
const PLACE_DETAILS: Step = {
  id: 'details',
  fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'],
};
const PLACE_PRICE_FIELDS = ['price_fils', 'price_unit', 'price_info', 'ticket_info', 'hours', 'visit_min'] as const;
const PLACE_REST: readonly Step[] = [
  { id: 'location', fields: [] },
  { id: 'photos', fields: [] },
  { id: 'publish', fields: ['recommended'] },
];

/** Where today's fields go (canvas screen 6, approved 2026-11-18). Contact stays for Petra City only (Q89). */
export const STEPS: Readonly<Record<StepType, readonly Step[]>> = {
  activities: [ACTIVITY_BASICS, ACTIVITY_DETAILS, ...ACTIVITY_REST],
  places: [PLACE_BASICS, PLACE_DETAILS, { id: 'price', fields: PLACE_PRICE_FIELDS }, ...PLACE_REST],
  // Transportation, the one service page (Stage F7, canvas board 9, approved 2026-11-21): The trip after Details; its
  // vehicles (in The trip's answers) and hours on Price and times; how visitors book it, with its cancellation rule. A
  // service not booked in the app keeps today's price, unit and hours there.
  amenities: [
    { id: 'basics', fields: ['type', 'kinds', 'name', 'notes', 'website', 'phone', 'whatsapp'] },
    { id: 'details', fields: ['included', 'not_included', 'languages', 'wheelchair', 'stroller'] },
    { id: 'trip', fields: ['details'] },
    { id: 'price', fields: ['price_fils', 'price_unit', 'hours'] },
    { id: 'booking', fields: ['booking_timing', 'start_times', 'book_until_hours', 'instant_confirm', 'cancellation'] },
    { id: 'location', fields: [] },
    { id: 'photos', fields: [] },
    { id: 'publish', fields: ['recommended'] },
  ],
};

/**
 * A place to stay (Stage F8, canvas board 7, approved 2026-11-25): The stay after Details, with check-in and check-out
 * in place of opening hours (Q227); Rooms and prices in place of Price and hours: its room types, and its old price and
 * unit only while it has none. Its hours, price range and ticket words are kept, not shown. Booking after Rooms and
 * prices (Stage F9, canvas board 9, approved 2026-11-26): how guests book it.
 */
export const STAY_STEPS: readonly Step[] = [
  PLACE_BASICS,
  PLACE_DETAILS,
  { id: 'stay', fields: ['details'] },
  { id: 'rooms', fields: PLACE_PRICE_FIELDS },
  { id: 'booking', fields: ['instant_confirm', 'book_until_hours', 'cancellation'] },
  ...PLACE_REST,
];

/**
 * A place to stay's fields that its steps keep but do not show: opening hours, a price range, ticket words (Q227), what
 * is included and not (Q229), and a site's Time to allow (Stage G1).
 */
export const STAY_HIDDEN: ReadonlySet<string> = new Set([
  'hours',
  'price_info',
  'ticket_info',
  'included',
  'not_included',
  'visit_min',
]);

/**
 * A restaurant (Stage F10, canvas board 7, approved 2026-11-27): The restaurant after Details (its meals, price level,
 * price range in words, seating and features, dietary options, alcohol and reservations), then Menu (its sections and
 * dishes, in the same `details`), then Opening hours in place of Price and hours. Its single price and unit, ticket words
 * and what is included and not are kept, not shown (RESTAURANT_HIDDEN).
 */
export const RESTAURANT_STEPS: readonly Step[] = [
  PLACE_BASICS,
  PLACE_DETAILS,
  { id: 'restaurant', fields: ['details', 'price_info'] },
  { id: 'menu', fields: [] },
  { id: 'hours', fields: ['price_fils', 'price_unit', 'ticket_info', 'hours', 'visit_min'] },
  ...PLACE_REST,
];

/** A restaurant's fields that its steps keep but do not show (Stage F10; as Q229 did for places to stay). */
export const RESTAURANT_HIDDEN: ReadonlySet<string> = new Set([
  'price_fils',
  'price_unit',
  'ticket_info',
  'included',
  'not_included',
  'visit_min',
]);

/** A tour guide's tour (Stage F3, canvas approved 2026-11-19): its own questions after Details, 8 steps. */
export const TOUR_STEPS: readonly Step[] = [
  ACTIVITY_BASICS,
  ACTIVITY_DETAILS,
  { id: 'tour', fields: ['details'] },
  ...ACTIVITY_REST,
];

const isStepType = (type: ContentType): type is StepType => Object.hasOwn(STEPS, type);

/**
 * The page a listing is on, when it is one of the five provider pages (Q178); null for every other record, which keeps
 * today's one page. Decided by the saved record (or, for a new one, the page it was added on), so changing a place's
 * category does not change the layout while typing.
 */
export function stepPageOf(type: ContentType, record: Readonly<Record<string, unknown>>): RankedCategory | null {
  if (!isStepType(type)) return null;
  const page = categoryOf(type, record);
  return isRankedCategory(page) ? page : null;
}

/** A Things To Do listing (Stage F4, canvas approved 2026-11-19): its own questions after Details, 8 steps. */
export const EXPERIENCE_STEPS: readonly Step[] = [
  ACTIVITY_BASICS,
  ACTIVITY_DETAILS,
  { id: 'experience', fields: ['details'] },
  ...ACTIVITY_REST,
];

/** A listing's steps: its table's, with its category's own questions (a tour's, a Things To Do listing's). */
export function stepsOf(type: StepType, page: RankedCategory): readonly Step[] {
  if (type === 'places') {
    return page === 'accommodation' ? STAY_STEPS : page === 'restaurants' ? RESTAURANT_STEPS : STEPS.places;
  }
  if (type !== 'activities') return STEPS[type];
  return page === 'tour_guides' ? TOUR_STEPS : page === 'things_to_do' ? EXPERIENCE_STEPS : STEPS.activities;
}

/**
 * The step's name in the words: experiences have times, places and services opening hours, a transport trip booked in
 * the app its vehicles and hours (`trip`, Stage F7), the new Driver its Rides and routes and its Working hours
 * (`'routes'`, Stage H). A place to stay's are The stay and Rooms and prices (Stage F8), and its own Booking (Stage F9).
 */
export const stepWords = (type: StepType, id: StepId, trip: boolean | 'routes' = false): string =>
  id === 'booking' && type === 'places'
    ? 'stayBooking'
    : trip === 'routes' && (id === 'trip' || id === 'price')
      ? // The new Driver (Stage H): Rides and routes, then Working hours.
        id === 'trip'
        ? 'routes'
        : 'workHours'
      : id !== 'price'
        ? id
        : type === 'activities'
          ? 'priceTimes'
          : trip
            ? 'priceVehicles'
            : 'priceHours';

/**
 * The provider's calendar (read only) sits with the times: Booking for experiences and trips, Rooms and prices for a
 * place to stay, Opening hours for a restaurant (Stage F10), else Price and hours.
 */
export const calendarStep = (type: StepType, page: RankedCategory | null = null): StepId =>
  type !== 'places' ? 'booking' : page === 'accommodation' ? 'rooms' : page === 'restaurants' ? 'hours' : 'price';

/**
 * The step that holds a field, or where a problem with it is fixed ("name.en" → name; location; photos). A transport
 * trip's vehicles are its answers', shown on Price and times (Stage F7).
 */
export function stepOfField(type: StepType, page: RankedCategory, field: string): StepId | null {
  const key = field.split('.')[0] ?? field;
  if (key === 'lng' || key === 'lat') return 'location';
  if (key === 'gallery') return 'photos';
  if (type === 'amenities' && field.startsWith('details.transport.vehicles')) return 'price';
  // A place to stay's room types are on Rooms and prices (Stage F8), its other answers on The stay.
  if (type === 'places' && field.startsWith('details.stay.rooms')) return 'rooms';
  // A restaurant's menu has its own step (Stage F10), its other answers are on The restaurant.
  if (type === 'places' && (field === 'details.restaurant.menu' || field.startsWith('details.restaurant.menu.'))) {
    return 'menu';
  }
  if (type === 'places' && field === 'details.restaurant.menu_tax') return 'menu';
  return stepsOf(type, page).find((step) => step.fields.includes(key))?.id ?? null;
}

/** A step from the address, or the first one. */
export function stepFrom(type: StepType, page: RankedCategory, value: string | null): StepId {
  return stepsOf(type, page).find((step) => step.id === value)?.id ?? 'basics';
}
