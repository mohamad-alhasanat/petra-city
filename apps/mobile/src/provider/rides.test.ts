import { describe, expect, it } from 'vitest';
import { ListingInputSchema, sendProblems } from '@petra-city/shared';
import type { DepartureView } from '@petra-city/shared';
import {
  addStepsOf,
  draftFromListing,
  emptyDraft,
  inputFromDraft,
  intoRoutes,
  newVehicle,
  stepOfField,
  withVehicle,
} from './draft';
import type { ListingDraft } from './draft';
import {
  NO_RIDES_DRAFT,
  bagAllowance,
  bookedOnDepartures,
  cleanRoute,
  comingDepartures,
  departureDraftProblem,
  departureTimeOn,
  driverWeek,
  firstWorkingDay,
  newRoute,
  pointProblem,
  ridesChecks,
  routeMissing,
  routeOnNext,
  routeProblem,
  seatRouteDrafts,
  stepCount,
  stepDepartureTime,
  stepMinutes,
  wholeJodFils,
  withDayOn,
  withDayTime,
  withRoute,
  workHoursOn,
  workingDays,
} from './rides';
import type { DepartureDraft, RidesDraft, RouteDraft } from './rides';

/** Test points: an airport near Amman and a car park near Petra (invented spots inside Jordan, for tests only). */
const AIRPORT = { words: 'Test arrivals exit', position: [35.99, 31.72] as [number, number] };
const PETRA = { words: 'Test car park', position: [35.47, 30.32] as [number, number] };

const route = (patch: Partial<RouteDraft> = {}): RouteDraft => ({
  ...newRoute(),
  id: 'rtest1',
  from: 'Test Airport',
  to: 'Test Town',
  car: '80',
  seat: '15',
  minutes: 180,
  meeting: AIRPORT,
  dropoff: PETRA,
  ...patch,
});

const both: RidesDraft = { ...NO_RIDES_DRAFT, privateRides: true, sharedRides: true };

describe('the new Driver’s route form (Stage H, design board 2)', () => {
  it('reads prices in whole JOD only', () => {
    expect(wholeJodFils('100')).toBe(100000);
    expect(wholeJodFils(' 20 ')).toBe(20000);
    for (const text of ['', '0', '12.5', '-3', 'ten', '123456']) expect(wholeJodFils(text), text).toBeNull();
  });

  it('says what stops a route, in the design’s order', () => {
    expect(routeProblem(route(), [], both)).toBeNull();
    expect(routeProblem(route({ to: ' ' }), [], both)).toBe('ends');
    expect(routeProblem(route({ to: ' test  AIRPORT ' }), [], both)).toBe('same_place');
    expect(routeProblem(route({ id: 'rtest2' }), [route()], both)).toBe('twice');
    expect(routeProblem(route({ from: 'Call 0791234567' }), [], both)).toBe('contact');
    expect(routeProblem(route({ car: '80.5' }), [], both)).toBe('car_price');
    expect(routeProblem(route({ seat: '' }), [], both)).toBe('seat_price');
    expect(routeProblem(route({ meeting: null }), [], both)).toBe('meeting');
    expect(routeProblem(route({ dropoff: null }), [], both)).toBe('dropoff');
    // Only the prices of the rides offered are asked.
    expect(routeProblem(route({ seat: '' }), [], { privateRides: true, sharedRides: false })).toBeNull();
    // At 20 routes a new one can't be added, but one of them can still be saved.
    const twenty = Array.from({ length: 20 }, (_, i) => route({ id: `rtest${i}`, to: `Town ${i}` }));
    expect(routeProblem(route({ id: 'rnew01', to: 'Elsewhere' }), twenty, both)).toBe('full');
    expect(routeProblem(twenty[3] as RouteDraft, twenty, both)).toBeNull();
  });

  it('lists what a saved route lacks, adds, writes and removes routes', () => {
    expect(routeMissing(route({ car: '', meeting: null }), both)).toEqual(['car', 'meeting']);
    const one = withRoute([], 'rtest1', route());
    const two = withRoute(one, 'rtest2', route({ id: 'rtest2', to: 'Other Town' }));
    expect(two.map((r) => r.id)).toEqual(['rtest1', 'rtest2']);
    expect(withRoute(two, 'rtest1', route({ car: '90' }))[0]?.car).toBe('90');
    expect(withRoute(two, 'rtest1', null).map((r) => r.id)).toEqual(['rtest2']);
  });

  it('keeps the time in 30-minute steps between 30 minutes and 12 hours', () => {
    expect(stepMinutes(120, 1)).toBe(150);
    expect(stepMinutes(30, -1)).toBe(30);
    expect(stepMinutes(720, 1)).toBe(720);
  });

  it('lets Next add a complete route in the form, or say what it lacks (Q341, 2026-12-25)', () => {
    const rides: RidesDraft = { ...both, routes: [] };
    // Nothing typed: Next goes on.
    expect(routeOnNext({ ...newRoute(), id: 'rtest9' }, rides)).toEqual({ kind: 'none' });
    // Both points saved and the prices typed, but "Add the route" not tapped: Next adds it, its words trimmed.
    const added = routeOnNext(route({ from: ' Test Airport ' }), rides);
    expect(added).toEqual({ kind: 'add', routes: [route({ from: 'Test Airport' })] });
    // Something missing: Next stays and says what.
    expect(routeOnNext(route({ seat: '' }), rides)).toEqual({ kind: 'problem', problem: 'seat_price' });
    expect(routeOnNext(route({ dropoff: null }), rides)).toEqual({ kind: 'problem', problem: 'dropoff' });
    // A saved route opened with Edit: unchanged, Next goes on; changed, Next saves the change in its place.
    const saved: RidesDraft = { ...both, routes: [route(), route({ id: 'rtest2', to: 'Other Town' })] };
    expect(routeOnNext(route(), saved)).toEqual({ kind: 'none' });
    const changed = routeOnNext(route({ car: '90' }), saved);
    expect(changed.kind === 'add' && changed.routes.map((r) => [r.id, r.car])).toEqual([
      ['rtest1', '90'],
      ['rtest2', '80'],
    ]);
    expect(routeOnNext(route({ car: '' }), saved)).toEqual({ kind: 'problem', problem: 'car_price' });
    expect(cleanRoute(route({ car: ' 80 ', to: 'Test Town ' }))).toEqual(route());
  });

  it('needs a point’s words and its pin, in Jordan, without contact details', () => {
    expect(pointProblem('Test exit', AIRPORT.position)).toBeNull();
    expect(pointProblem('  ', AIRPORT.position)).toBe('words');
    expect(pointProblem('www.example.com', AIRPORT.position)).toBe('contact');
    expect(pointProblem('Test exit', null)).toBe('pin');
    // Damascus.
    expect(pointProblem('Test exit', [36.29, 33.51])).toBe('outside');
  });
});

describe('the car and its hours (design boards 5 and 8)', () => {
  it('rounds a shared seat’s bags up (his note, 2026-12-23)', () => {
    expect(bagAllowance({ passengers: 6, largeBags: 4, smallBags: 2 })).toEqual({ large: 1, small: 1 });
    expect(bagAllowance({ passengers: 3, largeBags: 4, smallBags: 0 })).toEqual({ large: 2, small: 0 });
    expect(bagAllowance({ passengers: null, largeBags: 4, smallBags: 2 })).toEqual({ large: 0, small: 0 });
  });

  it('steps a count from not said', () => {
    expect(stepCount(null, 1, 1, 50)).toBe(1);
    expect(stepCount(null, -1, 0, 30)).toBe(0);
    expect(stepCount(50, 1, 1, 50)).toBe(50);
  });

  it('starts every day 07:00 to 21:00 but Friday, and moves times by 30 minutes', () => {
    const week = driverWeek();
    expect(workingDays(week)).toBe(6);
    expect(week.fri.open).toBe(false);
    expect(week.mon).toEqual({ open: true, from: '07:00', to: '21:00' });
    const fri = withDayOn(week, 'fri', true);
    expect(fri.fri).toEqual({ open: true, from: '07:00', to: '21:00' });
    expect(withDayTime(week, 'mon', 'from', -1).mon.from).toBe('06:30');
    // The start stays 30 minutes before the end, and a day ends by 23:30.
    const late = { ...week, mon: { open: true, from: '20:30', to: '21:00' } };
    expect(withDayTime(late, 'mon', 'from', 1).mon.from).toBe('20:30');
    const end = { ...week, mon: { open: true, from: '07:00', to: '23:30' } };
    expect(withDayTime(end, 'mon', 'to', 1).mon.to).toBe('23:30');
  });
});

describe('the new Driver’s listing in Provider Mode (Stage H)', () => {
  const typed: ListingDraft = {
    ...emptyDraft({ phone: '+962790000000' }),
    name: 'Test Van 2020',
    description: 'Test rides between the test airport and the test town.',
    languages: ['english'],
    hoursOn: true,
    week: driverWeek(),
    trip: { ...emptyDraft(null).trip, service: 'routes' },
    rides: { ...both, routes: [route()], passengers: 7, largeBags: 4, smallBags: 2, features: ['wifi'] },
  };

  it('has 8 steps and Check and send, and opens the step that asks a field', () => {
    expect(addStepsOf('transport', 'routes')).toEqual([
      'rides',
      'routes',
      'vehicle',
      'features',
      'capacity',
      'languages',
      'about',
      'workhours',
      'check',
    ]);
    // Not booked in the app (Q336 A): today's steps, with no trip to answer.
    expect(addStepsOf('transport', 'not_booked')).toEqual(['basics', 'photos', 'details', 'price', 'check']);
    expect(stepOfField('transport.private_rides', 'transport', 'routes')).toBe(1);
    expect(stepOfField('transport.routes.0.meeting', 'transport', 'routes')).toBe(2);
    expect(stepOfField('name', 'transport', 'routes')).toBe(3);
    expect(stepOfField('photos', 'transport', 'routes')).toBe(3);
    expect(stepOfField('transport.features', 'transport', 'routes')).toBe(4);
    expect(stepOfField('transport.small_bags', 'transport', 'routes')).toBe(5);
    expect(stepOfField('languages', 'transport', 'routes')).toBe(6);
    expect(stepOfField('phone', 'transport', 'routes')).toBe(7);
    expect(stepOfField('hours.periods.0.days.mon', 'transport', 'routes')).toBe(8);
    expect(stepOfField('cancellation', 'transport', 'routes')).toBe(8);
    expect(stepOfField('kind', 'transport', 'routes')).toBeNull();
  });

  it('is sent with its rides, routes, car and hours, and comes back the same', () => {
    const input = inputFromDraft('transport', typed);
    expect(input).toMatchObject({
      name: 'Test Van 2020',
      price_fils: null,
      price_unit: null,
      cancellation: 'free_24h',
      transport: {
        service: 'routes',
        vehicles: [],
        private_rides: true,
        shared_rides: true,
        passengers: 7,
        large_bags: 4,
        small_bags: 2,
        features: ['wifi'],
        routes: [
          {
            id: 'rtest1',
            from: 'Test Airport',
            to: 'Test Town',
            car_fils: 80000,
            seat_fils: 15000,
            minutes: 180,
            meeting: { words: 'Test arrivals exit', lng: 35.99, lat: 31.72 },
            dropoff: { words: 'Test car park', lng: 35.47, lat: 30.32 },
          },
        ],
      },
    });
    expect(sendProblems('transport', ListingInputSchema.parse(input), 3)).toEqual([]);
    const again = draftFromListing(ListingInputSchema.parse(input));
    expect(again.rides).toEqual(typed.rides);
    expect(again.trip.service).toBe('routes');
  });

  it('lists Check and send in the design’s order, orange where something is missing', () => {
    const checks = ridesChecks({
      rides: typed.rides,
      name: typed.name,
      photos: 2,
      features: 1,
      included: 0,
      notIncluded: 0,
      languages: 1,
      description: typed.description,
      days: 6,
      departures: 2,
      visitorPhone: true,
    });
    expect(checks.map((c) => [c.key, c.ok])).toEqual([
      ['rides_both', true],
      ['routes_ok', true],
      ['vehicle_ok', true],
      ['photos_few', false],
      ['features', true],
      ['capacity_ok', true],
      ['languages_ok', true],
      ['description_ok', true],
      ['hours_ok', true],
      // Shared rides offered: the departures coming (a reminder, not a stop, when none).
      ['departures_ok', true],
    ]);
    const empty = ridesChecks({
      rides: { ...NO_RIDES_DRAFT, privateRides: true, routes: [route({ car: '' })] },
      name: ' ',
      photos: 0,
      features: 0,
      included: 0,
      notIncluded: 0,
      languages: 0,
      description: 'Call 0791234567',
      days: 0,
      departures: 0,
      visitorPhone: false,
    });
    expect(empty.filter((c) => !c.ok).map((c) => c.key)).toEqual([
      'routes_lacking',
      'vehicle_none',
      'photos_few',
      'capacity_none',
      'languages_none',
      'description_contact',
      'hours_none',
      'phone_none',
    ]);
    // The phone's line opens Phone for visitors, and stops the sending like the others.
    expect(empty.at(-1)).toMatchObject({ opens: 'visitor_phone', blocking: true });
  });

  it('turns a trip booked the old way into routes, keeping what its driver wrote (Q317 A)', () => {
    const vehicle = { ...newVehicle(), id: 'vtest1', name: 'Test Minivan', seats: '7', airCon: true, price: '60' };
    const old = withVehicle(
      {
        ...emptyDraft(null),
        name: 'Test transfers',
        trip: {
          ...emptyDraft(null).trip,
          service: 'one_way',
          from: 'Test Airport',
          to: 'Test Town',
          bothWays: true,
          driveHours: '2',
          driveMinutes: '40',
        },
      },
      0,
      vehicle,
    );
    const converted = intoRoutes(old);
    expect(converted.name).toBe('Test Minivan');
    expect(converted.trip.service).toBe('routes');
    expect(converted.rides).toMatchObject({
      privateRides: true,
      sharedRides: false,
      passengers: 7,
      largeBags: null,
      smallBags: null,
      features: ['air_conditioning'],
    });
    // Both ways: two routes, each 3 hours (2 h 40 rounded up to 30 minutes) and the vehicle's price for the car.
    expect(converted.rides.routes.map((r) => [r.from, r.to, r.minutes, r.car, r.meeting])).toEqual([
      ['Test Airport', 'Test Town', 180, '60', null],
      ['Test Town', 'Test Airport', 180, '60', null],
    ]);
    expect(workingDays(converted.week)).toBe(6);
  });
});

describe('shared departures (Stage H3, design board 8)', () => {
  // Every day 07:00 to 21:00 but Friday. The clock: Tuesday 3 November 2026 at 10:00 UTC, 13:00 in Petra.
  const week = driverWeek();
  const at = new Date('2026-11-03T10:00:00.000Z');
  const draft: DepartureDraft = { routeId: 'rtest1', day: '2026-11-05', time: 9 * 60, min: 3, decide: 24 };
  // Thursday 09:00 in Petra: it keeps the car until 15:00, twice the route's 3 hours.
  const view = (patch: Partial<DepartureView> = {}): DepartureView => ({
    id: 'dtest1',
    route_id: 'rtest1',
    day: '2026-11-05',
    start_time: '09:00',
    starts_at: '2026-11-05T06:00:00.000Z',
    ends_at: '2026-11-05T12:00:00.000Z',
    min_passengers: 3,
    decide_hours: 24,
    decides_at: '2026-11-04T06:00:00.000Z',
    status: 'scheduled',
    cancelled_by: null,
    seats: 7,
    booked: 0,
    paid: 0,
    large_booked: 0,
    small_booked: 0,
    large_left: 4,
    small_left: 2,
    allowance: { large: 1, small: 1 },
    ...patch,
  });

  it('are added on the routes with seats, from the next day the driver works, in their hours', () => {
    const rides = { ...both, routes: [route(), route({ id: 'rtest2', seat: '' })] };
    expect(seatRouteDrafts(rides).map((r) => r.id)).toEqual(['rtest1']);
    expect(seatRouteDrafts({ ...rides, sharedRides: false })).toEqual([]);
    // After Wednesday, Thursday; after Thursday, Saturday (Friday is off).
    expect(firstWorkingDay(week, '2026-11-04')).toBe('2026-11-05');
    expect(firstWorkingDay(week, '2026-11-05')).toBe('2026-11-07');
    expect(workHoursOn(week, '2026-11-06')).toBeNull();
    expect(workHoursOn(week, '2026-11-05')).toEqual({ from: 7 * 60, to: 21 * 60 });
    expect(departureTimeOn(week, '2026-11-05')).toBe(7 * 60);
    expect(stepDepartureTime(0, -1)).toBe(0);
    expect(stepDepartureTime(23 * 60 + 30, 1)).toBe(23 * 60 + 30);
  });

  it('are checked on the phone as the API checks them: the route, the day, the hours, the time, the car', () => {
    const problem = (patch: Partial<DepartureDraft> = {}, departures: DepartureView[] = []) =>
      departureDraftProblem({ ...draft, ...patch }, week, [route()], departures, at)?.kind ?? null;
    expect(problem()).toBeNull();
    expect(problem({ routeId: null })).toBe('no_route');
    expect(problem({ day: '2026-11-06' })).toBe('not_working_day');
    expect(problem({ time: 6 * 60 + 30 })).toBe('outside_hours');
    expect(problem({ time: 21 * 60 })).toBe('outside_hours');
    // Today at 13:00 in Petra: 12:30 has gone, and 14:00 would be decided 24 hours before, already past.
    expect(problem({ day: '2026-11-03', time: 12 * 60 + 30 })).toBe('too_late');
    expect(problem({ day: '2026-11-03', time: 14 * 60 })).toBe('deadline_passed');
    // The car is out 09:00–15:00: 07:00 and 14:30 can't be back in time, 15:00 can; a cancelled one keeps no car.
    expect(problem({ time: 7 * 60 }, [view()])).toBe('car_busy');
    expect(problem({ time: 14 * 60 + 30 }, [view()])).toBe('car_busy');
    expect(problem({ time: 15 * 60 }, [view()])).toBeNull();
    expect(problem({ time: 14 * 60 + 30 }, [view({ status: 'cancelled' })])).toBeNull();
  });

  it('count those still to leave, and what the car can’t go below while they come', () => {
    const a = view({ booked: 3, large_booked: 2, small_booked: 1 });
    const b = view({ id: 'b', booked: 5, large_booked: 1, small_booked: 2 });
    const gone = view({ id: 'c', starts_at: '2026-11-03T09:00:00.000Z', booked: 7, large_booked: 4 });
    const off = view({ id: 'd', status: 'cancelled', booked: 6 });
    expect(comingDepartures([a, b, gone, off], at)).toBe(2);
    expect(bookedOnDepartures([a, b, gone, off], at)).toEqual({ seats: 5, large: 2, small: 2 });
    expect(bookedOnDepartures([], at)).toEqual({ seats: 0, large: 0, small: 0 });
  });
});
