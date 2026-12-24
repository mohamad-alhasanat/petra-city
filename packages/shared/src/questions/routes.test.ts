import { describe, expect, it } from 'vitest';
import { JORDAN } from '../jordan.ts';
import { inJordan } from '../jordan-check.ts';
import { ListingDraftSchema, listingColumns, listingFromRecord, sendProblems } from '../listings.ts';
import type { ListingInput } from '../listings.ts';
import { BookedTripSchema } from '../model.ts';
import type { TransportAnswers } from '../model.ts';
import {
  DepartureRequestSchema,
  NO_TRANSPORT_INPUT,
  RideRequestSchema,
  bagsLeft,
  carRouteReady,
  carRoutesOf,
  decidesAtOf,
  departureOpen,
  departureProblems,
  departureRuns,
  mostSeats,
  rideKeptMinutes,
  rideProblems,
  rideQuote,
  ridesBookable,
  routesProblems,
  seatAllowance,
  seatBagsCap,
  seatProblems,
  seatQuote,
  seatRouteReady,
  seatRoutesOf,
  seatsLeft,
  transportAnswered,
  transportColumns,
  transportInputOf,
  transportPrice,
  transportProblems,
} from './transport.ts';
import type { DepartureRequest, RouteInput, TransportInput } from './transport.ts';

// The new Driver (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339, design approved 2026-12-24). Test values only:
// no real business, vehicle, price, route or point.

const meeting = { words: 'Test arrivals exit', lng: 35.99, lat: 31.72 };
const dropoff = { words: 'Test car park', lng: 35.44, lat: 30.33 };
const route = (id: string, extra: Partial<RouteInput> = {}): RouteInput => ({
  id,
  from: 'Test airport',
  to: 'Test town',
  car_fils: 100000,
  seat_fils: 20000,
  minutes: 180,
  meeting,
  dropoff,
  ...extra,
});

const rides: TransportInput = {
  ...NO_TRANSPORT_INPUT,
  service: 'routes',
  private_rides: true,
  shared_rides: true,
  routes: [
    route('route01'),
    route('route02', { from: 'Test town', to: 'Test camp', car_fils: 80000, seat_fils: 15000 }),
  ],
  passengers: 7,
  large_bags: 4,
  small_bags: 2,
  features: ['air_conditioning', 'wifi'],
};

const open = { open: '07:00', close: '21:00' };
const week: ListingInput['hours'] = {
  periods: [
    {
      label: null,
      from: null,
      to: null,
      days: { mon: open, tue: open, wed: open, thu: open, fri: 'closed', sat: open, sun: open },
    },
  ],
  note: null,
};

const listing = (transport: TransportInput | null, extra: Partial<ListingInput> = {}): ListingInput => ({
  name: 'Test van 2020',
  description: 'Test rides for the tests.',
  kind: null,
  kinds: [],
  lng: null,
  lat: null,
  phone: '+000 00 000 0000',
  whatsapp: null,
  website: null,
  hours: week,
  price_fils: null,
  price_unit: null,
  price_info: null,
  duration_min: null,
  included: [],
  not_included: [],
  languages: ['english'],
  wheelchair: null,
  stroller: null,
  booking_timing: null,
  start_times: [],
  book_until_hours: null,
  max_guests: null,
  instant_confirm: false,
  meeting_point: null,
  places: null,
  tour: null,
  experience: null,
  transport,
  stay: null,
  restaurant: null,
  cancellation: 'free_24h',
  ...extra,
});

const answersOf = (input: TransportInput): TransportAnswers => {
  const answers = transportColumns(input);
  if (!answers) throw new Error('no answers');
  return answers;
};
const problemsOf = (input: TransportInput): string[] =>
  routesProblems(answersOf(input), 'transport').map((p) => `${p.field} ${p.message}`);

describe('the new Driver’s answers (Stage H)', () => {
  it('keep the rides, the routes with their points, the car and its features, and read back as typed', () => {
    const answers = answersOf(rides);
    expect(answers).toMatchObject({
      service: 'routes',
      private_rides: true,
      shared_rides: true,
      passengers: 7,
      large_bags: 4,
      small_bags: 2,
      features: ['air_conditioning', 'wifi'],
      // Not today's trips' answers.
      from: null,
      vehicles: null,
    });
    expect(answers.routes?.[0]).toEqual({
      id: 'route01',
      from: { en: 'Test airport' },
      to: { en: 'Test town' },
      car_fils: 100000,
      seat_fils: 20000,
      minutes: 180,
      meeting: { words: { en: 'Test arrivals exit' }, lng: 35.99, lat: 31.72 },
      dropoff: { words: { en: 'Test car park' }, lng: 35.44, lat: 30.33 },
    });
    expect(transportInputOf(answers)).toEqual(rides);
    // A trip of today keeps none of them.
    const old = answersOf({ ...rides, service: 'one_way' });
    expect(old).toMatchObject({ routes: null, private_rides: null, passengers: null, features: null });
  });

  it('need a ride, a route, both prices it uses in whole JOD, its time, both points and the car (board 9)', () => {
    expect(problemsOf(rides)).toEqual([]);
    expect(transportProblems(answersOf(rides), 'transport')).toEqual([]);
    expect(problemsOf({ ...rides, private_rides: false, shared_rides: false, routes: [] })).toEqual([
      'transport.private_rides rides_needed',
      'transport.routes route_needed',
    ]);
    expect(problemsOf({ ...rides, passengers: null, small_bags: null })).toEqual([
      'transport.passengers number_required',
      'transport.small_bags number_required',
    ]);
    const half = route('route03', { from: null, car_fils: 20500, seat_fils: null, minutes: null, meeting: null });
    expect(problemsOf({ ...rides, routes: [half] })).toEqual([
      'transport.routes.0.from text_required',
      'transport.routes.0.car_fils whole_jod',
      'transport.routes.0.seat_fils price_missing',
      'transport.routes.0.minutes number_required',
      'transport.routes.0.meeting point_needed',
    ]);
    // Only the prices of the rides offered.
    expect(problemsOf({ ...rides, shared_rides: false, routes: [route('route04', { seat_fils: null })] })).toEqual([]);
    expect(problemsOf({ ...rides, private_rides: false, routes: [route('route05', { car_fils: null })] })).toEqual([]);
  });

  it('refuse a route to the same place, a route twice, and a point outside Jordan or with contact details', () => {
    const same = route('route06', { from: 'Test town', to: ' test  TOWN ' });
    const twice = [route('route07'), route('route08', { from: 'test airport', to: 'Test Town' })];
    expect(problemsOf({ ...rides, routes: [same] })).toEqual(['transport.routes.0.to same_place']);
    expect(problemsOf({ ...rides, routes: twice })).toEqual(['transport.routes.1.to route_twice']);
    const outside = route('route09', { dropoff: { ...dropoff, lng: 36.29, lat: 33.51 } });
    const contact = route('route10', { to: 'Call 0790000000', meeting: { ...meeting, words: 'www.example.test' } });
    expect(problemsOf({ ...rides, routes: [outside, contact] })).toEqual([
      'transport.routes.0.dropoff outside_jordan',
      'transport.routes.1.to contact_in_text',
      'transport.routes.1.meeting contact_in_text',
    ]);
    // Petra City's own check of a provider's words is the dashboard's (contact: false).
    expect(routesProblems(answersOf({ ...rides, routes: [contact] }), 'transport', { contact: false })).toEqual([]);
  });

  it('are priced from the cheapest whole car, else the cheapest seat, and seat the car’s passengers', () => {
    expect(transportPrice(answersOf(rides))).toEqual({ price_fils: 80000, price_unit: 'trip' });
    expect(transportPrice(answersOf({ ...rides, private_rides: false }))).toEqual({
      price_fils: 15000,
      price_unit: 'person',
    });
    expect(transportPrice(answersOf({ ...rides, routes: [] }))).toBeNull();
    expect(mostSeats(answersOf(rides))).toBe(7);
  });

  it('count for the listing’s quality when answered', () => {
    const answers = answersOf(rides);
    expect(transportAnswered(answers, 'transport_service')).toBe(true);
    expect(transportAnswered(answers, 'transport_route')).toBe(true);
    expect(transportAnswered(answers, 'transport_time')).toBe(true);
    expect(transportAnswered(answers, 'transport_vehicles')).toBe(true);
    const bare = answersOf({ ...NO_TRANSPORT_INPUT, service: 'routes' });
    expect(transportAnswered(bare, 'transport_route')).toBe(false);
    expect(transportAnswered(bare, 'transport_vehicles')).toBe(false);
  });
});

describe('the new Driver’s listing (Stage H)', () => {
  it('is sent with its routes, working hours and cancellation rule; booked up to the pickup and confirmed at once', () => {
    expect(sendProblems('transport', listing(rides), 3)).toEqual([]);
    const columns = listingColumns('transport', listing(rides, { book_until_hours: 12, instant_confirm: false }));
    expect(columns).toMatchObject({
      name: { en: 'Test van 2020' },
      price_fils: 80000,
      price_unit: 'trip',
      booking_timing: 'opening_hours',
      start_times: null,
      // No Book until (Q338) and every booking confirmed at once (Q329), whatever an app sends.
      book_until_hours: 0,
      instant_confirm: true,
      cancellation: 'free_24h',
      kind: null,
    });
    expect(columns.details).toMatchObject({ transport: { service: 'routes', passengers: 7 } });
    const shut = 'closed' as const;
    const none = { mon: shut, tue: shut, wed: shut, thu: shut, fri: shut, sat: shut, sun: shut };
    const noDays = listing(rides, {
      hours: { note: null, periods: [{ label: null, from: null, to: null, days: none }] },
    });
    expect(sendProblems('transport', noDays, 3).map((p) => p.field)).toEqual(['hours']);
    expect(sendProblems('transport', listing(rides, { cancellation: null }), 3).map((p) => p.field)).toEqual([
      'cancellation',
    ]);
    // At least one language (design board 6).
    expect(sendProblems('transport', listing(rides, { languages: [] }), 3).map((p) => p.field)).toEqual(['languages']);
    // No price or unit of its own: its routes price it.
    expect(sendProblems('transport', listing(rides), 3).map((p) => p.field)).not.toContain('price_fils');
  });

  it('may be saved without its name until its vehicle is typed (step 3), unlike any other listing', () => {
    const nameless = { ...listing(rides), name: '', description: '', phone: '' };
    const draft = ListingDraftSchema.safeParse(nameless);
    expect(draft.success).toBe(true);
    expect(listingColumns('transport', draft.data as ListingInput).name).toEqual({ en: '' });
    expect(ListingDraftSchema.safeParse({ ...nameless, transport: null }).success).toBe(false);
    expect(ListingDraftSchema.safeParse({ ...nameless, transport: { ...rides, service: 'one_way' } }).success).toBe(
      false,
    );
    // Sending needs the name.
    expect(sendProblems('transport', { ...listing(rides), name: '' }, 3).map((p) => p.field)).toEqual(['name']);
  });

  it('reads back from its record as the driver typed it', () => {
    const columns = listingColumns('transport', listing(rides));
    const back = listingFromRecord('amenities', { ...columns, status: 'draft' });
    expect(back.transport).toEqual(rides);
    expect(back.name).toBe('Test van 2020');
    expect(back.cancellation).toBe('free_24h');
  });
});

describe('the whole car on a route (Stage H2)', () => {
  it('is booked on a route with its whole-car price, its time and both points, while private rides are offered', () => {
    const answers = answersOf(rides);
    expect(carRoutesOf(answers).map((r) => r.id)).toEqual(['route01', 'route02']);
    expect(ridesBookable(answers)).toBe(true);
    const first = answers.routes![0]!;
    expect(carRouteReady(answers, { ...first, car_fils: null })).toBe(false);
    expect(carRouteReady(answers, { ...first, minutes: null })).toBe(false);
    expect(carRouteReady(answers, { ...first, dropoff: null })).toBe(false);
    // Seats only: booked with the driver's departures (Stage H3), not as a whole car.
    const seats = answersOf({ ...rides, private_rides: false });
    expect(carRoutesOf(seats)).toEqual([]);
    expect(ridesBookable(seats)).toBe(true);
    expect(ridesBookable(answersOf({ ...rides, service: 'one_way' }))).toBe(false);
  });

  it('keeps the car for twice the route’s time, at one price for the whole car (Q314, Q311)', () => {
    const first = answersOf(rides).routes![0]!;
    expect(rideKeptMinutes(first)).toBe(360);
    expect(rideQuote(first)).toEqual({
      lines: [{ kind: 'vehicle', count: 1, price_fils: 100000, amount_fils: 100000 }],
      total_fils: 100000,
    });
    expect(rideQuote({ ...first, car_fils: null })).toBeNull();
  });

  it('takes everyone and the luggage by size, up to what the car takes (Q325, Q334)', () => {
    const answers = answersOf(rides);
    const ride = (passengers: number, large_bags = 0, small_bags = 0) =>
      rideProblems(answers, RideRequestSchema.parse({ passengers, large_bags, small_bags })).map(
        (p) => `${p.field} ${p.message}`,
      );
    expect(ride(7, 4, 2)).toEqual([]);
    expect(ride(8)).toEqual(['ride.passengers too_many_passengers']);
    expect(ride(1, 5, 3)).toEqual(['ride.large_bags too_many_bags', 'ride.small_bags too_many_bags']);
    expect(RideRequestSchema.safeParse({ passengers: 0 }).success).toBe(false);
    expect(RideRequestSchema.parse({ passengers: 2 })).toEqual({
      passengers: 2,
      large_bags: 0,
      small_bags: 0,
      luggage_seats: 0,
    });
  });

  it('is kept with its booking as a copy of its points; bookings made before it read without one (1A)', () => {
    const old = {
      service: 'one_way',
      direction: 'out',
      from: 'Test airport',
      to: 'Test town',
      pickup: 'Terminal 1',
      dropoff: 'Test hotel',
      flight: null,
      bags: 2,
      child_seats: 0,
      hours: null,
      back_time: null,
    };
    expect(BookedTripSchema.parse(old).ride).toBeNull();
    const ride = {
      kind: 'car',
      minutes: 180,
      meeting: { words: 'Test arrivals exit', lng: 35.99, lat: 31.72 },
      dropoff: { words: 'Test car park', lng: 35.44, lat: 30.33 },
      large_bags: 2,
      small_bags: 1,
    };
    // A ride booked before Stage H3 reads with no seats for luggage.
    expect(BookedTripSchema.parse({ ...old, service: 'routes', ride }).ride).toEqual({ ...ride, luggage_seats: 0 });
  });
});

describe('seats on a shared departure (Stage H3)', () => {
  const answers = answersOf(rides);
  const first = answers.routes![0]!;

  it('are booked on a route with its seat price, its time and both points, while shared rides are offered', () => {
    expect(seatRoutesOf(answers).map((r) => r.id)).toEqual(['route01', 'route02']);
    expect(seatRouteReady(answers, { ...first, seat_fils: null })).toBe(false);
    expect(seatRouteReady(answers, { ...first, minutes: null })).toBe(false);
    expect(seatRouteReady(answers, { ...first, meeting: null })).toBe(false);
    // The whole car only: no seats; seats only: still booked.
    expect(seatRoutesOf(answersOf({ ...rides, shared_rides: false }))).toEqual([]);
    expect(ridesBookable(answersOf({ ...rides, private_rides: false }))).toBe(true);
  });

  it('cost the route’s seat price each, babies too, the same whoever else books (Q309, Q334 A)', () => {
    expect(seatQuote(first, 3)).toEqual({
      lines: [{ kind: 'seat', count: 3, price_fils: 20000, amount_fils: 60000 }],
      total_fils: 60000,
    });
    expect(seatQuote(first, 0)).toBeNull();
    expect(seatQuote({ ...first, seat_fils: null }, 1)).toBeNull();
  });

  it('bring each seat’s share of the bags, rounded up, while the departure has bags left (Q325 A)', () => {
    // 7 seats, 4 large and 2 small: 1 large + 1 small a seat; 6 seats with 4 large and 2 small, the same.
    expect(seatAllowance(answers)).toEqual({ large: 1, small: 1 });
    expect(seatAllowance(answersOf({ ...rides, passengers: 2 }))).toEqual({ large: 2, small: 1 });
    expect(seatAllowance(answersOf({ ...rides, large_bags: 0, small_bags: 0 }))).toEqual({ large: 0, small: 0 });
    const load = { seats: 7, large_bags: 4, small_bags: 2, booked: 3, paid: 2, large_booked: 3, small_booked: 0 };
    expect(seatsLeft(load)).toBe(4);
    expect(bagsLeft(load)).toEqual({ large: 1, small: 2 });
    // Two seats may bring 2 large and 2 small, but the departure has only 1 large suitcase left.
    expect(seatBagsCap(answers, load, 2)).toEqual({ large: 1, small: 2 });
    const ask = (passengers: number, large_bags = 0, small_bags = 0, luggage_seats = 0) =>
      seatProblems(answers, load, RideRequestSchema.parse({ passengers, large_bags, small_bags, luggage_seats })).map(
        (p) => `${p.field} ${p.message}`,
      );
    expect(ask(2, 1, 2)).toEqual([]);
    expect(ask(2, 2)).toEqual(['ride.large_bags too_many_bags']);
    expect(ask(1, 0, 2)).toEqual(['ride.small_bags too_many_bags']);
    expect(ask(5)).toEqual(['ride.passengers seats_left']);
    // A seat for luggage is a paid seat with its own allowance (Mohamad's note, 2026-12-23).
    expect(ask(1, 0, 2, 1)).toEqual([]);
    expect(ask(3, 0, 0, 2)).toEqual(['ride.luggage_seats seats_left']);
  });

  it('run with their fewest passengers paid by the deadline, hours before they leave (Q312 A, Q323 A)', () => {
    const starts = new Date('2026-11-05T06:00:00.000Z');
    const deadline = decidesAtOf(starts, 24);
    expect(deadline.toISOString()).toBe('2026-11-04T06:00:00.000Z');
    expect(departureRuns(3, 2)).toBe(false);
    expect(departureRuns(3, 3)).toBe(true);
    const d = { status: 'scheduled', starts_at: starts.toISOString(), decides_at: deadline.toISOString() };
    expect(departureOpen(d, new Date('2026-11-04T05:59:00.000Z'))).toBe(true);
    // After its deadline it takes no new seats until it runs; then up to when it leaves (Q338).
    expect(departureOpen(d, deadline)).toBe(false);
    expect(departureOpen({ ...d, status: 'runs' }, new Date('2026-11-05T05:59:00.000Z'))).toBe(true);
    expect(departureOpen({ ...d, status: 'runs' }, starts)).toBe(false);
    expect(departureOpen({ ...d, status: 'cancelled' }, new Date('2026-11-03T00:00:00.000Z'))).toBe(false);
  });

  it('are added on a route with seats, for no more passengers than the car takes, before their deadline', () => {
    const at = new Date('2026-11-03T10:00:00.000Z');
    const deadline = new Date('2026-11-04T06:00:00.000Z');
    const request = DepartureRequestSchema.parse({
      route_id: 'route01',
      day: '2026-11-05',
      start_time: '09:00',
      min_passengers: 3,
      decide_hours: 24,
    });
    const problems = (r: DepartureRequest, by = deadline, a: TransportAnswers = answers) =>
      departureProblems(a, r, by, at).map((p) => `${p.field} ${p.message}`);
    expect(problems(request)).toEqual([]);
    expect(problems({ ...request, route_id: 'nosuchroute' })).toEqual(['route_id route_no_seats']);
    expect(problems(request, deadline, answersOf({ ...rides, shared_rides: false }))).toEqual([
      'route_id route_no_seats',
    ]);
    expect(problems({ ...request, min_passengers: 8 })).toEqual(['min_passengers number_too_big']);
    expect(problems(request, at)).toEqual(['decide_hours deadline_passed']);
    // Its deadline is 6 to 72 hours before it leaves, in steps of 6.
    for (const decide_hours of [0, 5, 10, 78]) {
      expect(DepartureRequestSchema.safeParse({ ...request, decide_hours }).success).toBe(false);
    }
    expect(DepartureRequestSchema.safeParse({ ...request, min_passengers: 0 }).success).toBe(false);
  });
});

describe('a point in Jordan (Q303)', () => {
  it('is anywhere in the country or on its line, never outside it', () => {
    expect(inJordan([35.93, 31.95])).toBe(true);
    expect(inJordan([35.0, 29.53])).toBe(true);
    expect(inJordan([36.29, 33.51])).toBe(false);
    expect(inJordan([34.95, 29.56])).toBe(false);
    expect(inJordan([44.36, 33.31])).toBe(false);
    expect(inJordan([Number.NaN, 31])).toBe(false);
    const ring = JORDAN.type === 'Polygon' ? JORDAN.coordinates[0] : JORDAN.coordinates[0]?.[0];
    expect(ring?.every((p) => inJordan(p))).toBe(true);
  });
});
