// The five provider pages (Stage F1; Mohamad, 2026-11-18, Q175–Q177): their listings, filters, Sort and the Petra City
// order, worked out on the phone from the content, so they work without signal. Plain data, so it is tested without a
// phone. The order itself is the shared one (packages/shared/src/ranking.ts), the same as the server's. Tour Guides
// also filters on a tour's answers (Stage F3, canvas screen 5), and Things To Do on a Things To Do listing's (Stage F4,
// Q192): a listing that has not answered is left out while that filter is on (Q182). Both filter on dietary options.
// Transportation filters on its trips (Stage F7, canvas board 8): the service, who's travelling, child seats and a
// wheelchair-accessible vehicle; a listing matches when one of its vehicles fits, and one not booked in the app is left
// out while a booking filter is on. Accommodation filters on its stays (Stage F8, canvas board 4): the official rating,
// bedrooms of whole places, facilities (each one chosen) and breakfast included; a stay matches when one of its room
// types fits, and Sort gets Official rating. Restaurants filter on their answers (Stage F10, canvas board 1): the price
// level, the meals served, the dietary options (the restaurant's own or a dish's) and every seating and feature chosen;
// Sort gets Price, Budget first.
import {
  BOOKED_SERVICES,
  ROUTES_SERVICE,
  FITNESS_LEVELS,
  LISTING_RULES,
  PRICE_LEVELS,
  PRICE_UNITS,
  RANKED_PROVIDER_CATEGORY,
  activityAnswersOf,
  availabilityId,
  breakfastIncluded,
  bookingRulesOf,
  cancellationOf,
  distanceM,
  lowestPrice,
  openNow,
  petraCityOrder,
  priceLevelRank,
  ratingShown,
  restaurantDietary,
  restaurantOf,
  starsOf,
  stayCancellationOf,
  stayOf,
  stayTakesBookings,
  transportOf,
  vehicleReady,
  versionLengths,
  versionPrices,
  versionsOf,
  wholePlaceBedrooms,
} from '@petra-city/shared';
import type {
  BookedService,
  ExperienceAnswers,
  PackRanking,
  PackReviews,
  Position,
  PriceLevel,
  RankFacts,
  RankedCategory,
  Rankable,
  RestaurantAnswers,
  StayAnswers,
  TransportAnswers,
} from '@petra-city/shared';
import { inCategory } from './categories';
import type { ContentKind, ContentRecord } from './db';
import { stayPrices } from './stays';
import { tripPrices } from './trips';

export type ListingKind = 'places' | 'activities' | 'amenities';

/** A listing on one of the five pages, with what its card, the filters and the order need. */
export interface PageListing extends Rankable {
  readonly kind: ListingKind;
  readonly record: ContentRecord;
  /** Its reviews in numbers (how many, the average), or null without any. */
  readonly stars: { readonly count: number; readonly average: number } | null;
  /** One of its offers is on today. */
  readonly offerToday: boolean;
  /**
   * An experience's answers: a tour guide's tour's (Stage F3, nothing said of a Things To Do listing's own questions) or
   * a Things To Do listing's (Stage F4); none for other listings.
   */
  readonly tour?: ExperienceAnswers | null;
  /** A transport listing's trip and vehicles (Stage F7); none for other listings. */
  readonly trip?: TransportAnswers | null;
  /** A place to stay's answers and room types (Stage F8); none for other listings. */
  readonly stay?: StayAnswers | null;
  /** A restaurant's answers and menu (Stage F10); none for other listings. */
  readonly restaurant?: RestaurantAnswers | null;
}

const words = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : (((value as { en?: unknown } | null | undefined)?.en as string | undefined) ?? '');

/**
 * A page's listings (events stay out: Things To Do shows them in their own row, Q176), each with its ranking from the
 * content pack (null until the phone has one), its reviews and whether an offer is on today.
 */
export function pageListings(
  category: RankedCategory,
  content: Partial<Record<ContentKind, readonly ContentRecord[] | undefined>>,
  ranking: readonly ContentRecord[],
  reviews: readonly ContentRecord[],
  offersToday: ReadonlySet<string>,
): PageListing[] {
  const facts = new Map(ranking.map((r) => [r.id, r as unknown as PackRanking]));
  const summaries = new Map(reviews.map((r) => [r.id, r as unknown as PackReviews]));
  return inCategory(category, content)
    .filter((item): item is { kind: ListingKind; record: ContentRecord } => item.kind !== 'events')
    .map(({ kind, record }): PageListing => {
      const key = availabilityId(kind, record.id);
      const ranked = facts.get(key);
      const summary = summaries.get(key);
      const rankFacts: RankFacts | null = ranked
        ? {
            rating: ranked.rating,
            quality: ranked.quality,
            reliability: ranked.reliability,
            first_published_at: ranked.first_published_at,
          }
        : null;
      return {
        key,
        kind,
        record,
        name: words(record.name ?? record.title),
        reviews: summary?.count ?? 0,
        recommended: record.recommended === true,
        facts: rankFacts,
        stars: summary && summary.count > 0 ? { count: summary.count, average: summary.average } : null,
        offerToday: offersToday.has(key),
        tour: kind === 'activities' ? activityAnswersOf(record) : null,
        trip: kind === 'amenities' ? transportOf(record) : null,
        stay: kind === 'places' ? stayOf(record) : null,
        restaurant: kind === 'places' ? restaurantOf(record) : null,
      };
    });
}

// ── Filters ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** How long it takes: up to 2 hours, 2 to 4 hours, 4 hours or more. */
export const DURATIONS = ['short', 'mid', 'long'] as const;
export type Duration = (typeof DURATIONS)[number];
export const durationOf = (minutes: number): Duration => (minutes <= 120 ? 'short' : minutes < 240 ? 'mid' : 'long');

/** Guest rating thresholds, from a listing's 3rd review (Q124). */
export const RATING_STEPS = [4, 4.5] as const;

/**
 * Filters that are on or off; a tour's (Stage F3): hotel pickup, the Petra entry ticket included, after dark; a Things
 * To Do listing's (Stage F4, Q190): hands-on; a bookable listing's free cancellation (Stage F5, Q156).
 */
export const TOGGLES = [
  'wheelchair',
  'stroller',
  'freeCancel',
  'instant',
  'offer',
  'openNow',
  'pickup',
  'ticket',
  'afterDark',
  'handsOn',
  'childSeat',
  'wheelchairVehicle',
  'breakfast',
] as const;
export type Toggle = (typeof TOGGLES)[number];

/** Bedrooms of a whole place (Q168): 1, 2, or 3 and more (0: any). */
export const BEDROOMS = [1, 2, 3] as const;

/** A trip's toggles (Stage F7): a vehicle with a child seat, or with wheelchair access. */
export const TRIP_TOGGLES: readonly Toggle[] = ['childSeat', 'wheelchairVehicle', 'freeCancel', 'instant'];

/** A tour for the visitor's own group only, or shared with other visitors (Stage F3). */
export const PRIVACY = ['private', 'shared'] as const;
export type Privacy = (typeof PRIVACY)[number];
export type Fitness = (typeof FITNESS_LEVELS)[number];

export interface PageFilters {
  readonly kinds: readonly string[];
  /** A tour's answers (Stage F3): private or shared, and how fit visitors need to be. */
  readonly privacy: readonly Privacy[];
  readonly fitness: readonly Fitness[];
  /** Prices in one unit at a time (Q177), in fils. */
  readonly price: { readonly unit: string; readonly min: number; readonly max: number } | null;
  readonly durations: readonly Duration[];
  readonly rating: number | null;
  readonly languages: readonly string[];
  /** Dietary options the food meets (Stage F4, Q187): values of the dietary list. */
  readonly dietary: readonly string[];
  readonly wheelchair: boolean;
  readonly stroller: boolean;
  /** Free cancellation until 24 hours before (Stage F5): no non-refundable listing. */
  readonly freeCancel: boolean;
  readonly instant: boolean;
  readonly offer: boolean;
  readonly openNow: boolean;
  readonly pickup: boolean;
  readonly ticket: boolean;
  readonly afterDark: boolean;
  readonly handsOn: boolean;
  /** A trip's (Stage F7): its service, and the passengers and bags one of its vehicles must take (0: any). */
  readonly services: readonly BookedService[];
  readonly passengers: number;
  readonly bags: number;
  /** A vehicle with at least one child seat. */
  readonly childSeat: boolean;
  /** A wheelchair-accessible vehicle; a listing not booked in the app: wheelchair users can join. */
  readonly wheelchairVehicle: boolean;
  /** A place to stay's (Stage F8): its official rating (values of the official_rating list, any of them, Q164). */
  readonly officialRatings: readonly string[];
  /** A whole place with this many bedrooms (Q168; 3: three or more; 0: any). */
  readonly bedrooms: number;
  /** Facilities, each one chosen (values of the facility list, Q224). */
  readonly facilities: readonly string[];
  /** A room type with breakfast in the price (Q223). */
  readonly breakfast: boolean;
  /** A restaurant's (Stage F10): its price level, the meals it serves (any of them), its seating and features (each). */
  readonly priceLevels: readonly PriceLevel[];
  readonly meals: readonly string[];
  readonly features: readonly string[];
}

export const NO_FILTERS: PageFilters = {
  kinds: [],
  privacy: [],
  fitness: [],
  price: null,
  durations: [],
  rating: null,
  languages: [],
  dietary: [],
  wheelchair: false,
  stroller: false,
  freeCancel: false,
  instant: false,
  offer: false,
  openNow: false,
  pickup: false,
  ticket: false,
  afterDark: false,
  handsOn: false,
  services: [],
  passengers: 0,
  bags: 0,
  childSeat: false,
  wheelchairVehicle: false,
  officialRatings: [],
  bedrooms: 0,
  facilities: [],
  breakfast: false,
  priceLevels: [],
  meals: [],
  features: [],
};

export type FilterGroup =
  | 'kinds'
  | 'privacy'
  | 'price'
  | 'durations'
  | 'fitness'
  | 'rating'
  | 'languages'
  | 'dietary'
  | 'services'
  | 'party'
  | 'officialRating'
  | 'bedrooms'
  | 'facilities'
  | 'priceLevel'
  | 'meals'
  | 'features'
  | Toggle;

/**
 * The filters each page offers, in the order of its Filters sheet (canvas screen 7; Tour Guides: F3 screen 5; Things To
 * Do: F4 screen 5, Q192).
 */
export const PAGE_FILTERS: Readonly<Record<RankedCategory, readonly FilterGroup[]>> = {
  tour_guides: [
    'privacy',
    'price',
    'durations',
    'fitness',
    'rating',
    'languages',
    'dietary',
    'pickup',
    'ticket',
    'afterDark',
    'wheelchair',
    'stroller',
    'freeCancel',
    'instant',
    'offer',
  ],
  things_to_do: [
    'kinds',
    'privacy',
    'price',
    'durations',
    'fitness',
    'rating',
    'languages',
    'dietary',
    'handsOn',
    'pickup',
    'ticket',
    'afterDark',
    'wheelchair',
    'stroller',
    'freeCancel',
    'instant',
    'offer',
  ],
  // Stage F7 (canvas board 8): the service, who's travelling, a child seat, a wheelchair-accessible vehicle, free
  // cancellation and confirmed at once, then the price, guest rating, languages and types as before.
  transportation: [
    'services',
    'party',
    'childSeat',
    'wheelchairVehicle',
    'freeCancel',
    'instant',
    'kinds',
    'price',
    'rating',
    'languages',
  ],
  // Stage F8 (canvas board 4): the official rating, the types, bedrooms of whole places, facilities, breakfast included,
  // then the price per night, guest rating and the rest as before; booked in the app from Stage F9 (canvas board 1):
  // free cancellation and confirmed at once.
  accommodation: [
    'officialRating',
    'kinds',
    'bedrooms',
    'facilities',
    'breakfast',
    'freeCancel',
    'instant',
    'price',
    'rating',
    'wheelchair',
    'stroller',
    'offer',
  ],
  // Stage F10 (canvas board 1): open now and the types, then the price level, meals, dietary options and seating and
  // features, then the guest rating and the rest as before. Their price stays in words (Q83): no price slider.
  restaurants: [
    'openNow',
    'kinds',
    'priceLevel',
    'meals',
    'dietary',
    'features',
    'rating',
    'wheelchair',
    'stroller',
    'offer',
  ],
};

/** The quick chips in the filter bar: these before each kind, these after (canvas screen 7). */
export const QUICK_CHIPS: Readonly<
  Record<RankedCategory, { readonly before: readonly ('rating' | Toggle)[]; readonly after: readonly Toggle[] }>
> = {
  tour_guides: { before: ['rating', 'instant', 'offer'], after: [] },
  things_to_do: { before: [], after: [] },
  transportation: { before: ['rating'], after: [] },
  accommodation: { before: ['rating', 'freeCancel', 'breakfast'], after: ['offer'] },
  restaurants: { before: ['openNow'], after: ['offer'] },
};

/** Official rating (Stage F8): places to stay, the most stars first. */
export type SortKey = 'order' | 'price' | 'rating' | 'stars' | 'nearest';
const SORT_KEYS: readonly SortKey[] = ['order', 'price', 'rating', 'stars', 'nearest'];

/** The sorts each page offers: the Petra City order first (canvas screen 5). */
export const PAGE_SORTS: Readonly<Record<RankedCategory, readonly SortKey[]>> = {
  tour_guides: ['order', 'price', 'rating', 'nearest'],
  things_to_do: ['order', 'price', 'rating', 'nearest'],
  transportation: ['order', 'price', 'rating'],
  accommodation: ['order', 'price', 'rating', 'stars', 'nearest'],
  restaurants: ['order', 'price', 'rating', 'nearest'],
};

/** A page's filters and sort, as the phone keeps them for that page. */
export interface PageChoice {
  readonly filters: PageFilters;
  readonly sort: SortKey;
}
export const FIRST_CHOICE: PageChoice = { filters: NO_FILTERS, sort: 'order' };

/** The kinds of a listing: an experience's one kind, or a place's or service's types (up to 3, Part 5). */
export function kindsOf(listing: Pick<PageListing, 'kind' | 'record'>): string[] {
  const { record } = listing;
  if (listing.kind !== 'activities' && Array.isArray(record.kinds) && record.kinds.length > 0) {
    return record.kinds.map(String);
  }
  return typeof record.kind === 'string' && record.kind !== '' ? [record.kind] : [];
}

/**
 * Every price a listing has, in fils with its unit: each version's (Stage F5, Q201), or its one price; a trip booked in
 * the app, each vehicle's (Stage F7).
 */
export function pricesOf(listing: Pick<PageListing, 'record'>): { readonly unit: string; readonly fils: number }[] {
  return tripPrices(listing.record) ?? stayPrices(listing.record) ?? versionPrices(versionsOf(listing.record));
}

/** Its price in one unit, in fils, or null: the lowest of its versions' or vehicles' (Q201: "From"). */
export function priceOf(listing: Pick<PageListing, 'record'>): { readonly unit: string; readonly fils: number } | null {
  const priced = tripPrices(listing.record) ?? stayPrices(listing.record);
  if (priced) {
    return priced.reduce<(typeof priced)[number] | null>((low, p) => (!low || p.fils < low.fils ? p : low), null);
  }
  return lowestPrice(versionsOf(listing.record));
}

/** A trip visitors book in the app (Stage F7). */
const bookedTrip = (listing: Pick<PageListing, 'trip'>): TransportAnswers | null =>
  listing.trip && (BOOKED_SERVICES as readonly string[]).includes(listing.trip.service ?? '') ? listing.trip : null;

/** The new Driver's listing (Stage H2): rides on its own routes, in one car. */
const ridesTrip = (listing: Pick<PageListing, 'trip'>): TransportAnswers | null =>
  listing.trip?.service === ROUTES_SERVICE ? listing.trip : null;

/** A driver's car takes them all: everyone, babies too, and the bags (large and small together). */
const carFits = (trip: TransportAnswers, f: PageFilters): boolean =>
  (trip.passengers ?? 0) >= f.passengers && (trip.large_bags ?? 0) + (trip.small_bags ?? 0) >= f.bags;

/** One of the trip's vehicles takes them all (canvas board 8: a listing matches when one of its vehicles fits). */
const vehicleFits = (trip: TransportAnswers, f: PageFilters): boolean =>
  (trip.vehicles ?? []).some(
    (v) =>
      vehicleReady(v) &&
      (v.seats ?? 0) >= f.passengers &&
      (v.bags ?? 0) >= f.bags &&
      (!f.childSeat || (v.child_seats ?? 0) >= 1) &&
      (!f.wheelchairVehicle || v.wheelchair),
  );

/** Every length a listing has, in minutes: each version's (Q201). */
const lengthsOf = (listing: Pick<PageListing, 'record'>): number[] => versionLengths(versionsOf(listing.record));

/**
 * Booked in the app with free cancellation until 24 hours before (Q156); a place to stay booked in the app (Stage F9)
 * with free cancellation until 1, 3, 7 or 14 days before check-in.
 */
const freeCancel = (listing: Pick<PageListing, 'record'>): boolean => {
  if (listing.record.category === 'accommodation') {
    return stayTakesBookings(stayOf(listing.record)) && stayCancellationOf(listing.record) !== 'non_refundable';
  }
  return bookingRulesOf(listing.record) !== null && cancellationOf(listing.record) === 'free_24h';
};

const shownRating = (l: Pick<PageListing, 'stars'>): number | null =>
  l.stars && ratingShown(l.stars.count) ? l.stars.average : null;

/** What a page's listings have, so only filters that find something are offered. */
export interface PageOptions {
  readonly kinds: readonly string[];
  /** Price units in use, the most used first, each with its lowest and highest price in fils. */
  readonly units: readonly {
    readonly unit: string;
    readonly count: number;
    readonly min: number;
    readonly max: number;
  }[];
  readonly durations: readonly Duration[];
  readonly rating: boolean;
  readonly languages: readonly string[];
  readonly wheelchair: boolean;
  readonly stroller: boolean;
  readonly freeCancel: boolean;
  readonly instant: boolean;
  readonly offer: boolean;
  readonly openNow: boolean;
  readonly privacy: readonly Privacy[];
  readonly fitness: readonly Fitness[];
  readonly pickup: boolean;
  readonly ticket: boolean;
  readonly afterDark: boolean;
  readonly dietary: readonly string[];
  readonly handsOn: boolean;
  /** A trip's (Stage F7): the services in use, the most passengers and bags a vehicle takes (0: no trip filter). */
  readonly services: readonly BookedService[];
  readonly maxPassengers: number;
  readonly maxBags: number;
  readonly childSeat: boolean;
  readonly wheelchairVehicle: boolean;
  /** A place to stay's (Stage F8): the official ratings, bedrooms and facilities in use, and breakfast included. */
  readonly officialRatings: readonly string[];
  readonly bedrooms: readonly number[];
  readonly facilities: readonly string[];
  readonly breakfast: boolean;
  /** A restaurant's (Stage F10): the price levels, meals and seating and features in use. */
  readonly priceLevels: readonly PriceLevel[];
  readonly meals: readonly string[];
  readonly features: readonly string[];
}

const unique = (values: readonly string[]) => [...new Set(values)];

/** A whole place's bedrooms as the filter counts them: 1, 2, or 3 for three and more. */
const bedroomStep = (n: number): number => Math.min(n, 3);

/** The dietary options a listing's food meets: none unless food is served (Q185). */
const dietaryOf = (tour: ExperienceAnswers | null | undefined): readonly string[] =>
  tour?.food === true ? (tour.dietary ?? []) : [];
/**
 * The dietary options a listing meets for the Dietary filter: an experience's food's, or a restaurant's own and its
 * dishes' (Stage F10).
 */
const listingDietary = (l: Pick<PageListing, 'tour' | 'restaurant'>): readonly string[] => [
  ...dietaryOf(l.tour),
  ...restaurantDietary(l.restaurant ?? null),
];
/** Visitors do it themselves, at least in part (Q190). */
const handsOn = (tour: ExperienceAnswers | null | undefined): boolean =>
  tour?.participation === 'hands_on' || tour?.participation === 'both';

export function pageOptions(category: RankedCategory, listings: readonly PageListing[]): PageOptions {
  const offered = new Set(PAGE_FILTERS[category]);
  const units = new Map<string, { unit: string; count: number; min: number; max: number }>();
  if (offered.has('price')) {
    for (const listing of listings) {
      // Each version's price (Q201): a listing counts once in each unit it has.
      const counted = new Set<string>();
      for (const price of pricesOf(listing)) {
        const was = units.get(price.unit);
        units.set(price.unit, {
          unit: price.unit,
          count: (was?.count ?? 0) + (counted.has(price.unit) ? 0 : 1),
          min: Math.min(was?.min ?? price.fils, price.fils),
          max: Math.max(was?.max ?? price.fils, price.fils),
        });
        counted.add(price.unit);
      }
    }
  }
  const builtIn = (unit: string) => {
    const i = (PRICE_UNITS as readonly string[]).indexOf(unit);
    return i === -1 ? PRICE_UNITS.length : i;
  };
  const durations = new Set(listings.flatMap(lengthsOf).map(durationOf));
  const tours = listings.map((l) => l.tour).filter((tour): tour is ExperienceAnswers => Boolean(tour));
  const trips = listings.map(bookedTrip).filter((trip): trip is TransportAnswers => trip !== null);
  const vehicles = trips.flatMap((trip) => (trip.vehicles ?? []).filter(vehicleReady));
  // The new Driver's cars (Stage H2).
  const cars = listings.map(ridesTrip).filter((trip): trip is TransportAnswers => trip !== null);
  return {
    kinds: offered.has('kinds') ? unique(listings.flatMap(kindsOf)) : [],
    units: [...units.values()].sort(
      (a, b) => b.count - a.count || builtIn(a.unit) - builtIn(b.unit) || a.unit.localeCompare(b.unit),
    ),
    durations: offered.has('durations') ? DURATIONS.filter((d) => durations.has(d)) : [],
    rating: offered.has('rating') && listings.some((l) => (shownRating(l) ?? 0) >= RATING_STEPS[0]),
    languages: offered.has('languages')
      ? unique(listings.flatMap((l) => (Array.isArray(l.record.languages) ? l.record.languages.map(String) : [])))
      : [],
    wheelchair: offered.has('wheelchair') && listings.some((l) => l.record.wheelchair === true),
    stroller: offered.has('stroller') && listings.some((l) => l.record.stroller === true),
    freeCancel: offered.has('freeCancel') && listings.some(freeCancel),
    instant: offered.has('instant') && listings.some((l) => l.record.instant_confirm === true),
    offer: offered.has('offer') && listings.some((l) => l.offerToday),
    openNow: offered.has('openNow') && listings.some((l) => l.record.hours !== null && l.record.hours !== undefined),
    privacy: offered.has('privacy')
      ? PRIVACY.filter((p) => tours.some((tour) => tour.private === (p === 'private')))
      : [],
    fitness: offered.has('fitness')
      ? FITNESS_LEVELS.filter((level) => tours.some((tour) => tour.fitness === level))
      : [],
    pickup: offered.has('pickup') && tours.some((tour) => tour.pickup === true),
    ticket: offered.has('ticket') && tours.some((tour) => tour.entry_ticket === true),
    afterDark: offered.has('afterDark') && tours.some((tour) => tour.after_dark === true),
    dietary: offered.has('dietary') ? unique(listings.flatMap(listingDietary)) : [],
    handsOn: offered.has('handsOn') && tours.some(handsOn),
    services: offered.has('services') ? BOOKED_SERVICES.filter((s) => trips.some((trip) => trip.service === s)) : [],
    maxPassengers: offered.has('party')
      ? Math.max(0, ...vehicles.map((v) => v.seats ?? 0), ...cars.map((c) => c.passengers ?? 0))
      : 0,
    maxBags: offered.has('party')
      ? Math.max(0, ...vehicles.map((v) => v.bags ?? 0), ...cars.map((c) => (c.large_bags ?? 0) + (c.small_bags ?? 0)))
      : 0,
    childSeat: offered.has('childSeat') && vehicles.some((v) => (v.child_seats ?? 0) >= 1),
    wheelchairVehicle:
      offered.has('wheelchairVehicle') &&
      (vehicles.some((v) => v.wheelchair) || listings.some((l) => !bookedTrip(l) && l.record.wheelchair === true)),
    officialRatings: offered.has('officialRating')
      ? unique(
          listings.flatMap((l) => (typeof l.record.official_rating === 'string' ? [l.record.official_rating] : [])),
        )
      : [],
    bedrooms: offered.has('bedrooms')
      ? BEDROOMS.filter((b) => listings.some((l) => wholePlaceBedrooms(l.stay).some((n) => bedroomStep(n) === b)))
      : [],
    facilities: offered.has('facilities') ? unique(listings.flatMap((l) => l.stay?.facilities ?? [])) : [],
    breakfast: offered.has('breakfast') && listings.some((l) => breakfastIncluded(l.stay)),
    priceLevels: offered.has('priceLevel')
      ? PRICE_LEVELS.filter((level) => listings.some((l) => l.restaurant?.price_level === level))
      : [],
    meals: offered.has('meals') ? unique(listings.flatMap((l) => l.restaurant?.meals ?? [])) : [],
    features: offered.has('features') ? unique(listings.flatMap((l) => l.restaurant?.features ?? [])) : [],
  };
}

/**
 * A choice kept on the phone, fitted to what the page has now: values no listing has any more are dropped (a filter
 * nobody can see must never hide everything), a price range is kept inside the prices there are, and a sort the page
 * does not offer goes back to the Petra City order.
 */
export function fitChoice(category: RankedCategory, choice: PageChoice, options: PageOptions): PageChoice {
  const f = choice.filters;
  const unit = f.price ? options.units.find((u) => u.unit === f.price?.unit) : undefined;
  return {
    sort: PAGE_SORTS[category].includes(choice.sort) ? choice.sort : 'order',
    filters: {
      kinds: f.kinds.filter((k) => options.kinds.includes(k)),
      privacy: f.privacy.filter((p) => options.privacy.includes(p)),
      fitness: f.fitness.filter((level) => options.fitness.includes(level)),
      price:
        f.price && unit
          ? {
              unit: unit.unit,
              min: Math.min(Math.max(f.price.min, unit.min), unit.max),
              max: Math.max(Math.min(f.price.max, unit.max), unit.min),
            }
          : null,
      durations: f.durations.filter((d) => options.durations.includes(d)),
      rating:
        options.rating && f.rating !== null && (RATING_STEPS as readonly number[]).includes(f.rating) ? f.rating : null,
      languages: f.languages.filter((l) => options.languages.includes(l)),
      dietary: f.dietary.filter((d) => options.dietary.includes(d)),
      wheelchair: f.wheelchair && options.wheelchair,
      stroller: f.stroller && options.stroller,
      freeCancel: f.freeCancel && options.freeCancel,
      instant: f.instant && options.instant,
      offer: f.offer && options.offer,
      openNow: f.openNow && options.openNow,
      pickup: f.pickup && options.pickup,
      ticket: f.ticket && options.ticket,
      afterDark: f.afterDark && options.afterDark,
      handsOn: f.handsOn && options.handsOn,
      services: f.services.filter((s) => options.services.includes(s)),
      passengers: f.passengers <= options.maxPassengers ? f.passengers : 0,
      bags: f.bags <= options.maxBags ? f.bags : 0,
      childSeat: f.childSeat && options.childSeat,
      wheelchairVehicle: f.wheelchairVehicle && options.wheelchairVehicle,
      officialRatings: f.officialRatings.filter((r) => options.officialRatings.includes(r)),
      bedrooms: options.bedrooms.includes(f.bedrooms) ? f.bedrooms : 0,
      facilities: f.facilities.filter((x) => options.facilities.includes(x)),
      breakfast: f.breakfast && options.breakfast,
      priceLevels: f.priceLevels.filter((level) => options.priceLevels.includes(level)),
      meals: f.meals.filter((m) => options.meals.includes(m)),
      features: f.features.filter((x) => options.features.includes(x)),
    },
  };
}

/** A choice read back from the phone, or the first choice when it cannot be read. */
export function readChoice(text: string | null): PageChoice {
  if (!text) return FIRST_CHOICE;
  try {
    const value = JSON.parse(text) as Partial<PageChoice> | null;
    const f = (value?.filters ?? {}) as Partial<PageFilters>;
    const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    const price = f.price as PageFilters['price'] | undefined;
    return {
      sort: SORT_KEYS.find((s) => s === value?.sort) ?? 'order',
      filters: {
        kinds: strings(f.kinds),
        privacy: strings(f.privacy).filter((p): p is Privacy => (PRIVACY as readonly string[]).includes(p)),
        fitness: strings(f.fitness).filter((l): l is Fitness => (FITNESS_LEVELS as readonly string[]).includes(l)),
        price:
          price && typeof price.unit === 'string' && typeof price.min === 'number' && typeof price.max === 'number'
            ? { unit: price.unit, min: price.min, max: price.max }
            : null,
        durations: strings(f.durations).filter((d): d is Duration => (DURATIONS as readonly string[]).includes(d)),
        rating: typeof f.rating === 'number' ? f.rating : null,
        languages: strings(f.languages),
        dietary: strings(f.dietary),
        wheelchair: f.wheelchair === true,
        stroller: f.stroller === true,
        freeCancel: f.freeCancel === true,
        instant: f.instant === true,
        offer: f.offer === true,
        openNow: f.openNow === true,
        pickup: f.pickup === true,
        ticket: f.ticket === true,
        afterDark: f.afterDark === true,
        handsOn: f.handsOn === true,
        services: strings(f.services).filter((s): s is BookedService =>
          (BOOKED_SERVICES as readonly string[]).includes(s),
        ),
        passengers:
          typeof f.passengers === 'number' && Number.isInteger(f.passengers) && f.passengers > 0 ? f.passengers : 0,
        bags: typeof f.bags === 'number' && Number.isInteger(f.bags) && f.bags > 0 ? f.bags : 0,
        childSeat: f.childSeat === true,
        wheelchairVehicle: f.wheelchairVehicle === true,
        officialRatings: strings(f.officialRatings),
        bedrooms:
          typeof f.bedrooms === 'number' && (BEDROOMS as readonly number[]).includes(f.bedrooms) ? f.bedrooms : 0,
        facilities: strings(f.facilities),
        breakfast: f.breakfast === true,
        priceLevels: strings(f.priceLevels).filter((l): l is PriceLevel =>
          (PRICE_LEVELS as readonly string[]).includes(l),
        ),
        meals: strings(f.meals),
        features: strings(f.features),
      },
    };
  } catch {
    return FIRST_CHOICE;
  }
}

/** How many filters are on (the number on the Filters button). */
export function activeFilters(f: PageFilters): number {
  return (
    f.kinds.length +
    f.privacy.length +
    f.fitness.length +
    (f.price ? 1 : 0) +
    f.durations.length +
    (f.rating !== null ? 1 : 0) +
    f.languages.length +
    f.dietary.length +
    f.services.length +
    (f.passengers > 0 ? 1 : 0) +
    (f.bags > 0 ? 1 : 0) +
    f.officialRatings.length +
    (f.bedrooms > 0 ? 1 : 0) +
    f.facilities.length +
    f.priceLevels.length +
    f.meals.length +
    f.features.length +
    TOGGLES.filter((t) => f[t]).length
  );
}

/** Whether a listing passes every filter that is on (several values of one filter: any of them). */
export function passes(listing: PageListing, f: PageFilters, at: Date, ignorePrice = false): boolean {
  const { record } = listing;
  if (f.kinds.length > 0 && !kindsOf(listing).some((k) => f.kinds.includes(k))) return false;
  // A listing passes when one of its versions fits (Q201).
  if (f.price && !ignorePrice) {
    const range = f.price;
    if (!pricesOf(listing).some((p) => p.unit === range.unit && p.fils >= range.min && p.fils <= range.max)) {
      return false;
    }
  }
  if (f.durations.length > 0 && !lengthsOf(listing).some((m) => f.durations.includes(durationOf(m)))) return false;
  if (f.rating !== null && (shownRating(listing) ?? 0) < f.rating) return false;
  if (f.languages.length > 0) {
    const spoken = Array.isArray(record.languages) ? record.languages.map(String) : [];
    if (!spoken.some((l) => f.languages.includes(l))) return false;
  }
  if (f.wheelchair && record.wheelchair !== true) return false;
  if (f.stroller && record.stroller !== true) return false;
  if (f.freeCancel && !freeCancel(listing)) return false;
  if (f.instant && record.instant_confirm !== true) return false;
  if (f.offer && !listing.offerToday) return false;
  if (f.openNow && openNow(record.hours as never, at).state !== 'open') return false;
  // An experience's answers (Stages F3, F4): one that has not answered is left out while the filter is on.
  const tour = listing.tour ?? null;
  if (f.privacy.length > 0 && (tour?.private == null || !f.privacy.includes(tour.private ? 'private' : 'shared'))) {
    return false;
  }
  if (f.fitness.length > 0 && (!tour?.fitness || !f.fitness.includes(tour.fitness))) return false;
  if (f.pickup && tour?.pickup !== true) return false;
  if (f.ticket && tour?.entry_ticket !== true) return false;
  if (f.afterDark && tour?.after_dark !== true) return false;
  // A restaurant's own dietary options or its dishes' tags count too (Stage F10).
  if (f.dietary.length > 0 && !listingDietary(listing).some((d) => f.dietary.includes(d))) return false;
  if (f.handsOn && !handsOn(tour)) return false;
  // A trip's (Stage F7, canvas board 8): one not booked in the app is left out while a booking filter is on; a
  // wheelchair-accessible vehicle, or for a listing not booked in the app, wheelchair users can join.
  const trip = bookedTrip(listing);
  const bookingFilter = f.services.length > 0 || f.passengers > 0 || f.bags > 0 || f.childSeat;
  // The new Driver (Stage H2): its car takes who's travelling; it has no services of Stage F7 and no child seats (Q333 C).
  const car = ridesTrip(listing);
  if (car) {
    if (f.services.length > 0 || f.childSeat) return false;
    if ((f.passengers > 0 || f.bags > 0) && !carFits(car, f)) return false;
    if (f.wheelchairVehicle && record.wheelchair !== true) return false;
  }
  if (bookingFilter && !trip && !car) return false;
  if (trip && f.services.length > 0 && !(f.services as readonly string[]).includes(trip.service ?? '')) return false;
  if (trip && (bookingFilter || f.wheelchairVehicle) && !vehicleFits(trip, f)) return false;
  if (f.wheelchairVehicle && !trip && !car && record.wheelchair !== true) return false;
  // A place to stay's (Stage F8): no official rating is left out while that filter is on (Q166); a stay matches when
  // one of its room types fits (bedrooms, breakfast); every facility chosen.
  const stay = listing.stay ?? null;
  if (f.officialRatings.length > 0) {
    const rating = typeof record.official_rating === 'string' ? record.official_rating : null;
    if (!rating || !f.officialRatings.includes(rating)) return false;
  }
  if (f.bedrooms > 0 && !wholePlaceBedrooms(stay).some((n) => bedroomStep(n) === f.bedrooms)) return false;
  if (f.facilities.length > 0 && !f.facilities.every((x) => (stay?.facilities ?? []).includes(x))) return false;
  if (f.breakfast && !breakfastIncluded(stay)) return false;
  // A restaurant's (Stage F10): one that hasn't answered is left out while the filter is on; every feature chosen.
  const restaurant = listing.restaurant ?? null;
  if (f.priceLevels.length > 0) {
    const level = restaurant?.price_level ?? null;
    if (!level || !f.priceLevels.includes(level)) return false;
  }
  if (f.meals.length > 0 && !(restaurant?.meals ?? []).some((m) => f.meals.includes(m))) return false;
  if (f.features.length > 0 && !f.features.every((x) => (restaurant?.features ?? []).includes(x))) return false;
  return true;
}

/** The listings the filters let through. */
export const filterListings = (listings: readonly PageListing[], f: PageFilters, at: Date): PageListing[] =>
  listings.filter((l) => passes(l, f, at));

/** Listings left out only because their price is in another unit (or not given) while the price filter is on. */
export function hiddenByUnit(listings: readonly PageListing[], f: PageFilters, at: Date): number {
  if (!f.price) return 0;
  const unit = f.price.unit;
  return listings.filter((l) => passes(l, f, at, true) && !pricesOf(l).some((p) => p.unit === unit)).length;
}

// ── Sort ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface ShownListing {
  readonly listing: PageListing;
  /** One of the Recommended picks shown first, with its label (Petra City order only). */
  readonly pinned: boolean;
}

const locationOf = (record: ContentRecord): Position | null => {
  const at = record.location as Position | null | undefined;
  return Array.isArray(at) && at.length === 2 ? at : null;
};

/**
 * The listings in the chosen sort. Every sort keeps the Petra City order for equal values; the Recommended picks lead
 * (with their label) in the Petra City order only. Price: the page's most used unit first, cheapest first, listings
 * without a price last; restaurants by their price level, Budget first, those without one last (Stage F10). Guest
 * rating: from the 3rd review, highest first, more reviews first; the others last. Nearest:
 * from where the visitor is; listings without a pin last.
 */
export function sortListings(
  category: RankedCategory,
  listings: readonly PageListing[],
  sort: SortKey,
  at: Date,
  here: Position | null = null,
): ShownListing[] {
  const order = petraCityOrder(category, listings, at);
  if (sort === 'order' || (sort === 'nearest' && !here)) {
    return order.map((r) => ({ listing: r.item, pinned: sort === 'order' && r.pinned }));
  }
  const rank = new Map(order.map((r, i) => [r.item.key, i]));
  const units = pageOptions(category, listings).units.map((u) => u.unit);
  const keyOf = (l: PageListing): readonly number[] => {
    if (sort === 'price' && category === 'restaurants') return [priceLevelRank(l.restaurant?.price_level)];
    if (sort === 'price') {
      // The lowest price (Q201), in the page's most used unit first.
      const price = priceOf(l);
      return price ? [units.indexOf(price.unit), price.fils] : [Number.MAX_SAFE_INTEGER, 0];
    }
    if (sort === 'rating') {
      const rating = shownRating(l);
      return rating === null ? [1, 0, 0] : [0, -rating, -(l.stars?.count ?? 0)];
    }
    if (sort === 'stars') {
      // The most stars first; "not rated", Petra City's own classes and none after them (Stage F8).
      const stars = typeof l.record.official_rating === 'string' ? starsOf(l.record.official_rating) : null;
      return stars === null ? [1, 0] : [0, -stars];
    }
    const pin = locationOf(l.record);
    return pin && here ? [0, distanceM(here, pin)] : [1, 0];
  };
  const keys = new Map(listings.map((l) => [l.key, keyOf(l)]));
  return [...listings]
    .sort((a, b) => {
      const ka = keys.get(a.key) ?? [];
      const kb = keys.get(b.key) ?? [];
      for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
        const d = (ka[i] ?? 0) - (kb[i] ?? 0);
        if (d !== 0) return d;
      }
      return (rank.get(a.key) ?? 0) - (rank.get(b.key) ?? 0);
    })
    .map((listing) => ({ listing, pinned: false }));
}

/** Whether a page's listings are booked in the app (they then show start times, confirmation and the Book button). */
export const bookedPage = (category: RankedCategory): boolean =>
  LISTING_RULES[RANKED_PROVIDER_CATEGORY[category]].bookable;
