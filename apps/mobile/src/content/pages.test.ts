import { describe, expect, it } from 'vitest';
import type { Position } from '@petra-city/shared';
import type { ContentRecord } from './db';
import {
  FIRST_CHOICE,
  NO_FILTERS,
  activeFilters,
  filterListings,
  fitChoice,
  hiddenByUnit,
  pageListings,
  pageOptions,
  priceOf,
  readChoice,
  sortListings,
} from './pages';
import type { PageFilters } from './pages';

// Test records only: none of these are facts about Petra. Noon in Petra on Wednesday 18 November 2026.
const at = new Date('2026-11-18T09:00:00Z');
const week = (open: string, close: string) => ({
  periods: [
    {
      label: null,
      from: null,
      to: null,
      days: {
        mon: { open, close },
        tue: { open, close },
        wed: { open, close },
        thu: { open, close },
        fri: { open, close },
        sat: { open, close },
        sun: { open, close },
      },
    },
  ],
  note: null,
});

const experience = (id: string, extra: Record<string, unknown> = {}): ContentRecord => ({
  id,
  title: { en: id },
  kind: 'cooking',
  price_fils: 20000,
  price_unit: 'person',
  duration_min: 180,
  ...extra,
});
const ranking = (id: string, rating: number, kind = 'activities'): ContentRecord => ({
  id: `${kind}:${id}`,
  type: kind,
  listing_id: id,
  rating,
  quality: 0.5,
  reliability: 1,
  first_published_at: null,
});
const stars = (id: string, count: number, average: number, kind = 'activities'): ContentRecord => ({
  id: `${kind}:${id}`,
  count,
  average,
});

function things(
  records: ContentRecord[],
  extra: { ranking?: ContentRecord[]; reviews?: ContentRecord[]; offers?: string[] } = {},
) {
  return pageListings(
    'things_to_do',
    { activities: records, events: [{ id: 'event-1', title: { en: 'An event' } }] },
    extra.ranking ?? [],
    extra.reviews ?? [],
    new Set(extra.offers ?? []),
  );
}
const ids = (listings: readonly { key: string }[]) => listings.map((l) => l.key.split(':')[1]);
/** A tour's answers with nothing said (Stage F3). */
const NO_ANSWERS = {
  private: null,
  transport: null,
  pickup: null,
  pickup_info: null,
  end: null,
  end_info: null,
  end_location: null,
  entry_ticket: null,
  fitness: null,
  uneven: null,
  after_dark: null,
  bring: null,
  not_suitable: null,
  stops: null,
  trail_id: null,
};

describe('the five provider pages (Stage F1)', () => {
  it('list the page’s listings, not its events, with their ranking, reviews and offers', () => {
    const listings = things([experience('a'), experience('tour', { kind: 'guided_tour' })], {
      ranking: [ranking('a', 0.8)],
      reviews: [stars('a', 4, 4.6)],
      offers: ['activities:a'],
    });
    expect(listings).toHaveLength(1);
    expect(listings[0]).toMatchObject({
      key: 'activities:a',
      kind: 'activities',
      name: 'a',
      reviews: 4,
      recommended: false,
      stars: { count: 4, average: 4.6 },
      offerToday: true,
      facts: { rating: 0.8, quality: 0.5, reliability: 1, first_published_at: null },
    });
  });

  it('offer only the filters some listing has', () => {
    const listings = things([
      experience('a', { languages: ['en'], wheelchair: true }),
      experience('b', { kind: 'turkish_bath', price_unit: 'hour', price_fils: 8000, duration_min: 60 }),
    ]);
    expect(pageOptions('things_to_do', listings)).toEqual({
      kinds: ['cooking', 'turkish_bath'],
      units: [
        { unit: 'person', count: 1, min: 20000, max: 20000 },
        { unit: 'hour', count: 1, min: 8000, max: 8000 },
      ],
      durations: ['short', 'mid'],
      rating: false,
      languages: ['en'],
      wheelchair: true,
      stroller: false,
      freeCancel: false,
      instant: false,
      offer: false,
      openNow: false,
      privacy: [],
      fitness: [],
      pickup: false,
      ticket: false,
      afterDark: false,
      dietary: [],
      handsOn: false,
      services: [],
      maxPassengers: 0,
      maxBags: 0,
      childSeat: false,
      wheelchairVehicle: false,
      officialRatings: [],
      bedrooms: [],
      facilities: [],
      breakfast: false,
      priceLevels: [],
      meals: [],
      features: [],
    });
  });

  it('filter Accommodation on its stays and sort it by official rating (Stage F8)', () => {
    const room = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      name: { en: id },
      count: 2,
      whole_place: false,
      bedrooms: null,
      beds: null,
      sleeps: 2,
      max_adults: 2,
      size_m2: null,
      features: null,
      breakfast: 'not_served',
      extra_beds: 0,
      extra_bed_fils: null,
      cribs: false,
      photos: null,
      price_fils: 40000,
      ...extra,
    });
    const stay = (id: string, rooms: unknown[], facilities: string[], extra: Record<string, unknown> = {}) => ({
      id,
      name: { en: id },
      category: 'accommodation',
      price_fils: 99000,
      price_unit: 'night',
      details: {
        stay: {
          check_in_from: '14:00',
          check_in_until: null,
          check_out_until: '11:00',
          facilities,
          children: null,
          children_from_age: null,
          pets: null,
          smoking: null,
          parties: null,
          quiet_from: null,
          quiet_until: null,
          rooms,
        },
      },
      ...extra,
    });
    const listings = pageListings(
      'accommodation',
      {
        places: [
          stay('flat', [room('apartment', { whole_place: true, bedrooms: 2, price_fils: 95000 })], ['wifi', 'parking']),
          stay(
            'hotel',
            [
              room('doubleroom', { breakfast: 'included', price_fils: 45000 }),
              room('suiteroom', { price_fils: 90000 }),
            ],
            ['wifi'],
            { official_rating: 'stars_4' },
          ),
          // A stay without answers keeps its own price (it was live before F8).
          {
            id: 'camp',
            name: { en: 'camp' },
            category: 'accommodation',
            price_fils: 30000,
            price_unit: 'night',
            official_rating: 'not_rated',
          },
        ],
      },
      [],
      [],
      new Set(),
    );
    const byId = (id: string) => listings.find((l) => l.record.id === id)!;
    expect(priceOf(byId('hotel'))).toEqual({ unit: 'night', fils: 45000 });
    expect(priceOf(byId('camp'))).toEqual({ unit: 'night', fils: 30000 });
    const options = pageOptions('accommodation', listings);
    expect(options).toMatchObject({
      officialRatings: ['stars_4', 'not_rated'],
      bedrooms: [2],
      facilities: ['wifi', 'parking'],
      breakfast: true,
    });
    const names = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at)).sort();
    expect(names({ officialRatings: ['stars_4'] })).toEqual(['hotel']);
    expect(names({ bedrooms: 2 })).toEqual(['flat']);
    // Every facility chosen.
    expect(names({ facilities: ['wifi', 'parking'] })).toEqual(['flat']);
    expect(names({ facilities: ['wifi'] })).toEqual(['flat', 'hotel']);
    expect(names({ breakfast: true })).toEqual(['hotel']);
    expect(names({ price: { unit: 'night', min: 90000, max: 96000 } })).toEqual(['flat', 'hotel']);
    expect(activeFilters({ ...NO_FILTERS, officialRatings: ['stars_4'], bedrooms: 2, breakfast: true })).toBe(3);
    // The most stars first; the others after, in the Petra City order.
    expect(sortListings('accommodation', listings, 'stars', at)[0]?.listing.record.id).toBe('hotel');
    // Kept on the phone and read back.
    const kept = readChoice(
      JSON.stringify({ sort: 'stars', filters: { bedrooms: 3, facilities: ['wifi'], breakfast: true } }),
    );
    expect(kept.sort).toBe('stars');
    expect(kept.filters).toMatchObject({ bedrooms: 3, facilities: ['wifi'], breakfast: true, officialRatings: [] });
    expect(readChoice(JSON.stringify({ filters: { bedrooms: 7 } })).filters.bedrooms).toBe(0);
    expect(fitChoice('accommodation', kept, options).filters).toMatchObject({ bedrooms: 0, facilities: ['wifi'] });
  });

  it('filter Transportation on its trips: a vehicle that fits, and nothing not booked under a booking filter (Stage F7)', () => {
    const vehicle = (id: string, extra: Record<string, unknown> = {}) => ({
      id,
      name: { en: id },
      seats: 3,
      bags: 2,
      child_seats: 0,
      air_con: true,
      wheelchair: false,
      count: 1,
      price_fils: 45000,
      ...extra,
    });
    const trip = (
      id: string,
      transport: Record<string, unknown>,
      extra: Record<string, unknown> = {},
    ): ContentRecord => ({
      id,
      type: 'transport',
      name: { en: id },
      booking_timing: 'opening_hours',
      cancellation: 'free_24h',
      details: {
        transport: {
          from: { en: 'Test From' },
          to: { en: 'Test To' },
          both_ways: true,
          area: null,
          drive_min: 180,
          min_hours: null,
          day_hours: null,
          ...transport,
        },
      },
      ...extra,
    });
    const listings = pageListings(
      'transportation',
      {
        amenities: [
          trip('small', { service: 'one_way', vehicles: [vehicle('sedan')] }),
          trip('big', {
            service: 'return',
            both_ways: null,
            vehicles: [
              vehicle('sedan'),
              vehicle('minivan', { seats: 7, bags: 6, child_seats: 2, wheelchair: true, price_fils: 60000 }),
            ],
          }),
          trip('hourly', {
            service: 'by_hour',
            from: null,
            to: null,
            both_ways: null,
            drive_min: null,
            area: { en: 'Test Area' },
            min_hours: 2,
            vehicles: [vehicle('auto1', { price_fils: 15000 })],
          }),
          {
            id: 'bikes',
            type: 'transport',
            name: { en: 'bikes' },
            price_fils: 10000,
            price_unit: 'day',
            wheelchair: true,
            details: {
              transport: {
                service: 'not_booked',
                from: null,
                to: null,
                both_ways: null,
                area: null,
                drive_min: null,
                min_hours: null,
                day_hours: null,
                vehicles: null,
              },
            },
          },
        ],
      },
      [],
      [],
      new Set(),
    );
    const options = pageOptions('transportation', listings);
    expect(options.services).toEqual(['one_way', 'return', 'by_hour']);
    expect(options.maxPassengers).toBe(7);
    expect(options.maxBags).toBe(6);
    expect(options.childSeat).toBe(true);
    expect(options.wheelchairVehicle).toBe(true);
    // Each vehicle's price, per vehicle ("trip") or per hour; the rental keeps its own.
    expect(options.units.map((u) => u.unit).sort()).toEqual(['day', 'hour', 'trip']);
    expect(options.units.find((u) => u.unit === 'trip')).toMatchObject({ count: 2, min: 45000, max: 60000 });
    expect(priceOf(listings[1]!)).toEqual({ unit: 'trip', fils: 45000 });

    const names = (f: Partial<PageFilters>) =>
      filterListings(listings, { ...NO_FILTERS, ...f }, at).map((l) => l.record.id);
    expect(names({})).toEqual(['small', 'big', 'hourly', 'bikes']);
    // A booking filter leaves out what is not booked in the app.
    expect(names({ services: ['one_way', 'return'] })).toEqual(['small', 'big']);
    expect(names({ passengers: 5 })).toEqual(['big']);
    expect(names({ bags: 3 })).toEqual(['big']);
    expect(names({ childSeat: true })).toEqual(['big']);
    // A wheelchair-accessible vehicle; a listing not booked in the app: wheelchair users can join.
    expect(names({ wheelchairVehicle: true })).toEqual(['big', 'bikes']);
    expect(names({ passengers: 5, wheelchairVehicle: true })).toEqual(['big']);
    expect(names({ price: { unit: 'trip', min: 50000, max: 70000 } })).toEqual(['big']);
    expect(activeFilters({ ...NO_FILTERS, services: ['one_way'], passengers: 2, bags: 1, childSeat: true })).toBe(4);
    // Kept on the phone and read back; a count no vehicle takes any more is dropped.
    const kept = readChoice(JSON.stringify({ filters: { services: ['one_way', 'flying'], passengers: 9, bags: 2 } }));
    expect(kept.filters.services).toEqual(['one_way']);
    expect(fitChoice('transportation', kept, options).filters).toMatchObject({ passengers: 0, bags: 2 });
  });

  it('find the new Driver by its car, priced by its whole car, else a seat (Stage H2)', () => {
    const route = (id: string, car: number | null, seat: number | null) => ({
      id,
      from: { en: 'Test A' },
      to: { en: 'Test B' },
      car_fils: car,
      seat_fils: seat,
      minutes: 120,
      meeting: { words: { en: 'Test exit' }, lng: 35.99, lat: 31.72 },
      dropoff: { words: { en: 'Test park' }, lng: 35.47, lat: 30.32 },
    });
    const rides = (id: string, transport: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      ({
        id,
        type: 'transport',
        name: { en: id },
        booking_timing: 'opening_hours',
        cancellation: 'free_24h',
        details: {
          transport: {
            service: 'routes',
            from: null,
            to: null,
            both_ways: null,
            area: null,
            drive_min: null,
            min_hours: null,
            day_hours: null,
            vehicles: null,
            private_rides: true,
            shared_rides: false,
            passengers: 7,
            large_bags: 4,
            small_bags: 2,
            features: [],
            routes: [route('route1', 80000, 15000), route('route2', 30000, null)],
            ...transport,
          },
        },
        ...extra,
      }) as ContentRecord;
    const listings = pageListings(
      'transportation',
      {
        amenities: [
          rides('van', {}),
          rides('seats', { private_rides: false, shared_rides: true, passengers: 4, large_bags: 1, small_bags: 1 }),
          rides('car', { passengers: 3, large_bags: 2, small_bags: 1 }, { wheelchair: true }),
        ],
      },
      [],
      [],
      new Set(),
    );
    const options = pageOptions('transportation', listings);
    expect(options.maxPassengers).toBe(7);
    expect(options.maxBags).toBe(6);
    // Its routes' whole car ("trip"), else its routes' seat ("person").
    expect(priceOf(listings[0]!)).toEqual({ unit: 'trip', fils: 30000 });
    expect(priceOf(listings[1]!)).toEqual({ unit: 'person', fils: 15000 });

    const names = (f: Partial<PageFilters>) =>
      filterListings(listings, { ...NO_FILTERS, ...f }, at).map((l) => l.record.id);
    expect(names({})).toEqual(['van', 'seats', 'car']);
    // Everyone counts, and the bags large and small together.
    expect(names({ passengers: 5 })).toEqual(['van']);
    expect(names({ bags: 4 })).toEqual(['van']);
    expect(names({ passengers: 4, bags: 2 })).toEqual(['van', 'seats']);
    // None of Stage F7's services, and no child seats (Q333 C); wheelchair users as the driver answered.
    expect(names({ services: ['one_way'] })).toEqual([]);
    expect(names({ childSeat: true })).toEqual([]);
    expect(names({ wheelchairVehicle: true })).toEqual(['car']);
  });

  it("filter Tour Guides on a tour's answers, leaving out a tour that has not answered (Stage F3, Q182)", () => {
    const answers = (tour: Record<string, unknown>) => ({
      kind: 'guided_tour',
      details: { tour: { ...NO_ANSWERS, ...tour } },
    });
    const listings = pageListings(
      'tour_guides',
      {
        activities: [
          experience('a', answers({ private: true, fitness: 'easy', pickup: true })),
          experience('b', answers({ private: false, fitness: 'challenging', after_dark: true, entry_ticket: true })),
          experience('c', { kind: 'guided_tour' }),
        ],
      },
      [],
      [],
      new Set(),
    );
    expect(pageOptions('tour_guides', listings)).toMatchObject({
      privacy: ['private', 'shared'],
      fitness: ['easy', 'challenging'],
      pickup: true,
      ticket: true,
      afterDark: true,
    });
    const only = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at));
    expect(only({ privacy: ['private'] })).toEqual(['a']);
    expect(only({ privacy: ['private', 'shared'] })).toEqual(['a', 'b']);
    expect(only({ fitness: ['challenging'] })).toEqual(['b']);
    expect(only({ pickup: true })).toEqual(['a']);
    expect(only({ ticket: true, afterDark: true })).toEqual(['b']);
    expect(only({})).toEqual(['a', 'b', 'c']);
    expect(activeFilters({ ...NO_FILTERS, privacy: ['shared'], fitness: ['easy'], ticket: true })).toBe(3);
    // A saved choice keeps the tour filters this page still has.
    const kept = readChoice(
      JSON.stringify({ filters: { privacy: ['shared', 'x'], fitness: ['easy'], afterDark: true } }),
    );
    expect(kept.filters).toMatchObject({ privacy: ['shared'], fitness: ['easy'], afterDark: true });
  });

  it("filter Things To Do on a listing's answers, and both pages on dietary options (Stage F4, Q192, Q193)", () => {
    // Answers as the server writes them: every question, said or not.
    const own = (answers: Record<string, unknown>) => ({ details: { experience: { ...NO_ANSWERS, ...answers } } });
    const listings = things([
      experience('a', own({ food: true, dietary: ['vegan', 'halal'], participation: 'hands_on', private: true })),
      experience('b', own({ food: true, dietary: ['halal'], participation: 'watch', fitness: 'easy' })),
      // Dietary options without food served count for nothing (Q185).
      experience('c', own({ food: false, dietary: ['vegan'], participation: 'both', pickup: true })),
      experience('d'),
      // A tour's answers never count on Things To Do.
      experience('e', { details: { tour: { ...NO_ANSWERS, food: true, dietary: ['vegan'] } } }),
    ]);
    expect(pageOptions('things_to_do', listings)).toMatchObject({
      privacy: ['private'],
      fitness: ['easy'],
      dietary: ['vegan', 'halal'],
      handsOn: true,
      pickup: true,
    });
    const only = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at));
    expect(only({ dietary: ['vegan'] })).toEqual(['a']);
    expect(only({ dietary: ['vegan', 'halal'] })).toEqual(['a', 'b']);
    expect(only({ handsOn: true })).toEqual(['a', 'c']);
    expect(only({ handsOn: true, privacy: ['private'] })).toEqual(['a']);
    expect(only({})).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(activeFilters({ ...NO_FILTERS, dietary: ['vegan', 'halal'], handsOn: true })).toBe(3);
    expect(readChoice(JSON.stringify({ filters: { dietary: ['vegan', 1], handsOn: true } })).filters).toMatchObject({
      dietary: ['vegan'],
      handsOn: true,
    });

    // Tour Guides: a dietary filter on a tour's food (Q193).
    const tours = pageListings(
      'tour_guides',
      {
        activities: [
          experience('t', {
            kind: 'guided_tour',
            details: { tour: { ...NO_ANSWERS, food: true, dietary: ['vegan'] } },
          }),
          experience('u', { kind: 'guided_tour' }),
        ],
      },
      [],
      [],
      new Set(),
    );
    expect(pageOptions('tour_guides', tours)).toMatchObject({ dietary: ['vegan'], handsOn: false });
    expect(ids(filterListings(tours, { ...NO_FILTERS, dietary: ['vegan'] }, at))).toEqual(['t']);
  });

  it('filter: any of a filter’s values, every filter that is on', () => {
    const listings = things(
      [
        experience('a', { languages: ['en', 'ar'] }),
        experience('b', { kind: 'turkish_bath', languages: ['fr'] }),
        experience('c', { duration_min: 90, instant_confirm: true }),
      ],
      { reviews: [stars('a', 3, 4.6), stars('b', 2, 5)] },
    );
    const only = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at));
    expect(only({ kinds: ['cooking'] })).toEqual(['a', 'c']);
    expect(only({ languages: ['ar', 'fr'] })).toEqual(['a', 'b']);
    expect(only({ durations: ['short'] })).toEqual(['c']);
    expect(only({ instant: true })).toEqual(['c']);
    // From the 3rd review only (Q124): b's two 5-star reviews do not count yet.
    expect(only({ rating: 4.5 })).toEqual(['a']);
    expect(only({ kinds: ['cooking'], languages: ['fr'] })).toEqual([]);
  });

  it('filter prices in one unit at a time, saying how many other units are hidden (Q177)', () => {
    const listings = things([
      experience('a', { price_fils: 15000 }),
      experience('b', { price_fils: 30000 }),
      experience('c', { price_unit: 'hour', price_fils: 5000 }),
      experience('d', { price_fils: null, price_unit: null }),
    ]);
    const f = { ...NO_FILTERS, price: { unit: 'person', min: 10000, max: 20000 } };
    expect(ids(filterListings(listings, f, at))).toEqual(['a']);
    expect(hiddenByUnit(listings, f, at)).toBe(2);
  });

  it('find restaurants open now', () => {
    const listings = pageListings(
      'restaurants',
      {
        places: [
          { id: 'open', name: { en: 'Open' }, category: 'food', hours: week('08:00', '22:00') },
          { id: 'later', name: { en: 'Later' }, category: 'food', hours: week('18:00', '23:00') },
          { id: 'none', name: { en: 'None' }, category: 'food', hours: null },
        ],
      },
      [],
      [],
      new Set(),
    );
    expect(pageOptions('restaurants', listings).openNow).toBe(true);
    expect(ids(filterListings(listings, { ...NO_FILTERS, openNow: true }, at))).toEqual(['open']);
  });

  it('filter Restaurants on their answers and sort them by price level (Stage F10)', () => {
    const answers = (extra: Record<string, unknown>) => ({
      meals: null,
      price_level: null,
      features: null,
      dietary: null,
      alcohol: null,
      reservations: null,
      menu_tax: null,
      menu: null,
      ...extra,
    });
    const dish = (name: string, dietary: string[] | null = null) => ({
      name: { en: name },
      description: null,
      price_fils: null,
      dietary,
    });
    const place = (id: string, restaurant: Record<string, unknown> | null) => ({
      id,
      name: { en: id },
      category: 'food',
      details: restaurant ? { restaurant: answers(restaurant) } : null,
    });
    const listings = pageListings(
      'restaurants',
      {
        places: [
          place('budget', {
            price_level: 'budget',
            meals: ['breakfast', 'lunch'],
            features: ['wifi', 'outdoor_terrace'],
          }),
          place('upscale', { price_level: 'upscale', meals: ['dinner'], dietary: ['halal'], features: ['wifi'] }),
          place('dishes', {
            price_level: 'mid_range',
            menu: [{ name: { en: 'Mains' }, dishes: [dish('Soup', ['vegan']), dish('', ['gluten_free'])] }],
          }),
          place('silent', null),
        ],
      },
      [],
      [],
      new Set(),
    );
    const options = pageOptions('restaurants', listings);
    expect(options.priceLevels).toEqual(['budget', 'mid_range', 'upscale']);
    expect(options.meals).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(options.features).toEqual(['wifi', 'outdoor_terrace']);
    // A dish's tags count, but only those of dishes visitors see (named ones).
    expect([...options.dietary].sort()).toEqual(['halal', 'vegan']);
    const only = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at));
    expect(only({ priceLevels: ['budget', 'upscale'] })).toEqual(['budget', 'upscale']);
    expect(only({ meals: ['dinner', 'lunch'] })).toEqual(['budget', 'upscale']);
    expect(only({ dietary: ['vegan'] })).toEqual(['dishes']);
    expect(only({ dietary: ['halal'] })).toEqual(['upscale']);
    // Every feature chosen; one that hasn't answered is left out.
    expect(only({ features: ['wifi', 'outdoor_terrace'] })).toEqual(['budget']);
    expect(only({ features: ['wifi'] })).toEqual(['budget', 'upscale']);
    // Price: Budget first, then Mid-range and Upscale, those without a level last.
    expect(ids(sortListings('restaurants', listings, 'price', at).map((s) => s.listing))).toEqual([
      'budget',
      'dishes',
      'upscale',
      'silent',
    ]);
    // Kept on the phone, fitted to what the page has.
    const saved = readChoice(
      JSON.stringify({
        sort: 'price',
        filters: { priceLevels: ['budget', 'cheap'], meals: ['dinner', 'supper'], features: ['wifi', 'gone'] },
      }),
    );
    expect(fitChoice('restaurants', saved, options)).toEqual({
      sort: 'price',
      filters: { ...NO_FILTERS, priceLevels: ['budget'], meals: ['dinner'], features: ['wifi'] },
    });
    expect(
      activeFilters({ ...NO_FILTERS, priceLevels: ['budget'], meals: ['dinner'], features: ['wifi', 'parking'] }),
    ).toBe(4);
  });

  it('keep a saved choice only as far as the page still has it', () => {
    const listings = things([experience('a', { languages: ['en'] })]);
    const options = pageOptions('things_to_do', listings);
    const saved = readChoice(
      JSON.stringify({
        sort: 'price',
        filters: {
          kinds: ['cooking', 'gone'],
          languages: ['en', 'de'],
          price: { unit: 'person', min: 0, max: 99000 },
          rating: 4,
          offer: true,
        },
      }),
    );
    expect(fitChoice('things_to_do', saved, options)).toEqual({
      sort: 'price',
      filters: {
        ...NO_FILTERS,
        kinds: ['cooking'],
        languages: ['en'],
        price: { unit: 'person', min: 20000, max: 20000 },
      },
    });
    // Transportation has no Nearest sort.
    expect(
      fitChoice('transportation', { ...FIRST_CHOICE, sort: 'nearest' }, pageOptions('transportation', [])).sort,
    ).toBe('order');
    expect(readChoice('not json')).toEqual(FIRST_CHOICE);
    expect(activeFilters({ ...NO_FILTERS, kinds: ['a', 'b'], rating: 4, offer: true })).toBe(4);
  });

  it('sort by the Petra City order, price, guest rating or distance, ties in the Petra City order', () => {
    const near: Position = [35.44, 30.32];
    const listings = things(
      [
        experience('a', { price_fils: 30000, location: [35.45, 30.33], recommended: true }),
        experience('b', { price_fils: 10000, location: [35.441, 30.321] }),
        experience('c', { price_unit: 'hour', price_fils: 1000 }),
      ],
      {
        ranking: [ranking('a', 0.2), ranking('b', 0.9), ranking('c', 0.5)],
        reviews: [stars('a', 5, 4.9), stars('b', 3, 4.2), stars('c', 1, 5)],
      },
    );
    const order = sortListings('things_to_do', listings, 'order', at);
    // a is Mohamad's pick: first, labelled; then by score.
    expect(order.map((s) => [s.listing.record.id, s.pinned])).toEqual([
      ['a', true],
      ['b', false],
      ['c', false],
    ]);
    expect(ids(sortListings('things_to_do', listings, 'price', at).map((s) => s.listing))).toEqual(['b', 'a', 'c']);
    expect(ids(sortListings('things_to_do', listings, 'rating', at).map((s) => s.listing))).toEqual(['a', 'b', 'c']);
    expect(ids(sortListings('things_to_do', listings, 'nearest', at, near).map((s) => s.listing))).toEqual([
      'b',
      'a',
      'c',
    ]);
    // Nearest without a position: the Petra City order, without the label.
    expect(sortListings('things_to_do', listings, 'nearest', at).map((s) => s.pinned)).toEqual([false, false, false]);
  });

  it('look at every version for the price and the length, and filter on free cancellation (Stage F5, Q201)', () => {
    const at = new Date('2026-11-10T09:00:00Z');
    const bookable = { booking_timing: 'start_times', start_times: ['09:00'], places: 4, max_guests: 4 };
    const listings = things([
      // A morning class per person, and a private one-price version for up to 6 that lasts 7 hours.
      experience('a', {
        ...bookable,
        versions: [
          {
            id: 'vtestgrp',
            name: { en: 'Test private' },
            price_fils: 120000,
            price_unit: 'group',
            group_size: 6,
            duration_min: 420,
          },
        ],
      }),
      experience('b', { ...bookable, price_fils: 30000, cancellation: 'non_refundable' }),
      experience('c', { price_fils: 10000 }),
    ]);
    const options = pageOptions('things_to_do', listings);
    expect(options.units).toEqual([
      { unit: 'person', count: 3, min: 10000, max: 30000 },
      { unit: 'group', count: 1, min: 120000, max: 120000 },
    ]);
    expect(options.durations).toEqual(['mid', 'long']);
    expect(options.freeCancel).toBe(true);
    const only = (f: Partial<PageFilters>) => ids(filterListings(listings, { ...NO_FILTERS, ...f }, at));
    expect(only({ price: { unit: 'group', min: 100000, max: 130000 } })).toEqual(['a']);
    expect(only({ price: { unit: 'person', min: 15000, max: 25000 } })).toEqual(['a']);
    expect(only({ durations: ['long'] })).toEqual(['a']);
    // Free cancellation: booked in the app, and not non-refundable.
    expect(only({ freeCancel: true })).toEqual(['a']);
    // From the lowest price: sorted by it.
    expect(priceOf(listings[0]!)).toEqual({ fils: 20000, unit: 'person' });
  });
});
