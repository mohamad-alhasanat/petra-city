import { describe, expect, it } from 'vitest';
import { ListingInputSchema, sendProblems } from '@petra-city/shared';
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
  driverWeek,
  newRoute,
  pointProblem,
  ridesChecks,
  routeMissing,
  routeProblem,
  stepCount,
  stepMinutes,
  wholeJodFils,
  withDayOn,
  withDayTime,
  withRoute,
  workingDays,
} from './rides';
import type { RidesDraft, RouteDraft } from './rides';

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
