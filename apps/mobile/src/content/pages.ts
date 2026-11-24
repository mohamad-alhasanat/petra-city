// The five provider pages (Stage F1; Mohamad, 2026-11-18, Q175–Q177): their listings, filters, Sort and the Petra City
// order, worked out on the phone from the content, so they work without signal. Plain data, so it is tested without a
// phone. The order itself is the shared one (packages/shared/src/ranking.ts), the same as the server's. Tour Guides
// also filters on a tour's answers (Stage F3, canvas screen 5), and Things To Do on a Things To Do listing's (Stage F4,
// Q192): a listing that has not answered is left out while that filter is on (Q182). Both filter on dietary options.
// Transportation filters on its trips (Stage F7, canvas board 8): the service, who's travelling, child seats and a
// wheelchair-accessible vehicle; a listing matches when one of its vehicles fits, and one not booked in the app is left
// out while a booking filter is on.
import {
  BOOKED_SERVICES,
  FITNESS_LEVELS,
  LISTING_RULES,
  PRICE_UNITS,
  RANKED_PROVIDER_CATEGORY,
  activityAnswersOf,
  availabilityId,
  bookingRulesOf,
  cancellationOf,
  distanceM,
  lowestPrice,
  openNow,
  petraCityOrder,
  ratingShown,
  transportOf,
  vehicleReady,
  versionLengths,
  versionPrices,
  versionsOf,
} from '@petra-city/shared';
import type {
  BookedService,
  ExperienceAnswers,
  PackRanking,
  PackReviews,
  Position,
  RankFacts,
  RankedCategory,
  Rankable,
  TransportAnswers,
} from '@petra-city/shared';
import { inCategory } from './categories';
import type { ContentKind, ContentRecord } from './db';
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
] as const;
export type Toggle = (typeof TOGGLES)[number];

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
  accommodation: ['kinds', 'price', 'rating', 'wheelchair', 'stroller', 'offer'],
  // Restaurants give a price range in words until F10's price level: no price filter.
  restaurants: ['openNow', 'kinds', 'rating', 'wheelchair', 'stroller', 'offer'],
};

/** The quick chips in the filter bar: these before each kind, these after (canvas screen 7). */
export const QUICK_CHIPS: Readonly<
  Record<RankedCategory, { readonly before: readonly ('rating' | Toggle)[]; readonly after: readonly Toggle[] }>
> = {
  tour_guides: { before: ['rating', 'instant', 'offer'], after: [] },
  things_to_do: { before: [], after: [] },
  transportation: { before: ['rating'], after: [] },
  accommodation: { before: ['rating'], after: ['offer'] },
  restaurants: { before: ['openNow'], after: ['offer'] },
};

export type SortKey = 'order' | 'price' | 'rating' | 'nearest';

/** The sorts each page offers: the Petra City order first (canvas screen 5). */
export const PAGE_SORTS: Readonly<Record<RankedCategory, readonly SortKey[]>> = {
  tour_guides: ['order', 'price', 'rating', 'nearest'],
  things_to_do: ['order', 'price', 'rating', 'nearest'],
  transportation: ['order', 'price', 'rating'],
  accommodation: ['order', 'price', 'rating', 'nearest'],
  restaurants: ['order', 'rating', 'nearest'],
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
  return tripPrices(listing.record) ?? versionPrices(versionsOf(listing.record));
}

/** Its price in one unit, in fils, or null: the lowest of its versions' or vehicles' (Q201: "From"). */
export function priceOf(listing: Pick<PageListing, 'record'>): { readonly unit: string; readonly fils: number } | null {
  const trip = tripPrices(listing.record);
  if (trip) return trip.reduce<(typeof trip)[number] | null>((low, p) => (!low || p.fils < low.fils ? p : low), null);
  return lowestPrice(versionsOf(listing.record));
}

/** A trip visitors book in the app (Stage F7). */
const bookedTrip = (listing: Pick<PageListing, 'trip'>): TransportAnswers | null =>
  listing.trip && (BOOKED_SERVICES as readonly string[]).includes(listing.trip.service ?? '') ? listing.trip : null;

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

/** Booked in the app with free cancellation until 24 hours before (Q156). */
const freeCancel = (listing: Pick<PageListing, 'record'>): boolean =>
  bookingRulesOf(listing.record) !== null && cancellationOf(listing.record) === 'free_24h';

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
}

const unique = (values: readonly string[]) => [...new Set(values)];

/** The dietary options a listing's food meets: none unless food is served (Q185). */
const dietaryOf = (tour: ExperienceAnswers | null | undefined): readonly string[] =>
  tour?.food === true ? (tour.dietary ?? []) : [];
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
    dietary: offered.has('dietary') ? unique(tours.flatMap(dietaryOf)) : [],
    handsOn: offered.has('handsOn') && tours.some(handsOn),
    services: offered.has('services') ? BOOKED_SERVICES.filter((s) => trips.some((trip) => trip.service === s)) : [],
    maxPassengers: offered.has('party') ? Math.max(0, ...vehicles.map((v) => v.seats ?? 0)) : 0,
    maxBags: offered.has('party') ? Math.max(0, ...vehicles.map((v) => v.bags ?? 0)) : 0,
    childSeat: offered.has('childSeat') && vehicles.some((v) => (v.child_seats ?? 0) >= 1),
    wheelchairVehicle:
      offered.has('wheelchairVehicle') &&
      (vehicles.some((v) => v.wheelchair) || listings.some((l) => !bookedTrip(l) && l.record.wheelchair === true)),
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
      sort: (['order', 'price', 'rating', 'nearest'] as const).find((s) => s === value?.sort) ?? 'order',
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
  if (f.dietary.length > 0 && !dietaryOf(tour).some((d) => f.dietary.includes(d))) return false;
  if (f.handsOn && !handsOn(tour)) return false;
  // A trip's (Stage F7, canvas board 8): one not booked in the app is left out while a booking filter is on; a
  // wheelchair-accessible vehicle, or for a listing not booked in the app, wheelchair users can join.
  const trip = bookedTrip(listing);
  const bookingFilter = f.services.length > 0 || f.passengers > 0 || f.bags > 0 || f.childSeat;
  if (bookingFilter && !trip) return false;
  if (trip && f.services.length > 0 && !(f.services as readonly string[]).includes(trip.service ?? '')) return false;
  if (trip && (bookingFilter || f.wheelchairVehicle) && !vehicleFits(trip, f)) return false;
  if (f.wheelchairVehicle && !trip && record.wheelchair !== true) return false;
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
 * without a price last. Guest rating: from the 3rd review, highest first, more reviews first; the others last. Nearest:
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
    if (sort === 'price') {
      // The lowest price (Q201), in the page's most used unit first.
      const price = priceOf(l);
      return price ? [units.indexOf(price.unit), price.fils] : [Number.MAX_SAFE_INTEGER, 0];
    }
    if (sort === 'rating') {
      const rating = shownRating(l);
      return rating === null ? [1, 0, 0] : [0, -rating, -(l.stars?.count ?? 0)];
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
