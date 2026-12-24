import { describe, expect, it } from 'vitest';
import {
  NO_TRIP,
  newRoute,
  newVehicle,
  pointSet,
  priceText,
  routeName,
  tripBooked,
  tripEditOf,
  tripRoutes,
  tripText,
  typedCoordinate,
  typedNumber,
  typedPrice,
} from './transportForm.ts';

describe("a transport trip in the dashboard's form (Stage F7)", () => {
  it('reads the trip from the details, and nothing from anything else', () => {
    const text = JSON.stringify({ transport: { service: 'one_way', from: { en: 'Airport' }, drive_min: 180 } });
    expect(tripEditOf(text)).toMatchObject({ service: 'one_way', from: { en: 'Airport' }, drive_min: 180, to: null });
    expect(tripEditOf('')).toEqual(NO_TRIP);
    expect(tripEditOf('{ not json')).toEqual(NO_TRIP);
    expect(tripEditOf(JSON.stringify({ transport: { service: 'flying' } })).service).toBeNull();
  });

  it('keeps nothing when nothing is said, and no empty vehicle list', () => {
    expect(tripText(NO_TRIP)).toBe('');
    expect(tripText({ ...NO_TRIP, vehicles: [] })).toBe('');
    const kept = JSON.parse(tripText({ ...NO_TRIP, service: 'by_hour', vehicles: [] })) as {
      transport: { service: string; vehicles: unknown };
    };
    expect(kept.transport.service).toBe('by_hour');
    expect(kept.transport.vehicles).toBeNull();
  });

  it('turns whole numbers into numbers and leaves anything else as typed, for the API to name', () => {
    expect(typedNumber('7')).toBe(7);
    expect(typedNumber(' 12 ')).toBe(12);
    expect(typedNumber('')).toBeNull();
    expect(typedNumber('seven')).toBe('seven');
    expect(typedNumber('2.5')).toBe('2.5');
  });

  it('keeps a price in JOD as fils, with a comma or a point', () => {
    expect(typedPrice('45')).toBe(45000);
    expect(typedPrice('12.5')).toBe(12500);
    expect(typedPrice('12,250')).toBe(12250);
    expect(typedPrice('12.')).toBe('12.');
    expect(typedPrice('')).toBeNull();
    expect(priceText(12500)).toBe('12.5');
    expect(priceText('12.')).toBe('12.');
  });

  it('is booked in the app for the four booked services only (Q213)', () => {
    expect(tripBooked({ ...NO_TRIP, service: 'return' })).toBe(true);
    expect(tripBooked({ ...NO_TRIP, service: 'not_booked' })).toBe(false);
    expect(tripBooked(NO_TRIP)).toBe(false);
    expect(newVehicle().id).toMatch(/^[a-z0-9]{4,16}$/);
  });
});

describe("the new Driver's answers in the dashboard's form (Stage H)", () => {
  it('keeps its routes, drops a point with nothing in it, and keeps a part-set one for the API to name', () => {
    const route = {
      ...newRoute(),
      from: { en: 'Test airport' },
      to: { en: 'Test town' },
      meeting: { words: null, lng: null, lat: null },
      dropoff: { words: { en: 'Test car park' }, lng: null, lat: null },
    };
    const kept = JSON.parse(
      tripText({ ...NO_TRIP, service: 'routes', private_rides: true, routes: [route], features: [] }),
    ) as { transport: Record<string, unknown> & { routes: Record<string, unknown>[] } };
    expect(kept.transport.routes[0]).toMatchObject({ meeting: null, dropoff: { words: { en: 'Test car park' } } });
    expect(kept.transport.features).toBeNull();
    expect(tripText({ ...NO_TRIP, routes: [] })).toBe('');
    expect(tripRoutes(tripEditOf(JSON.stringify(kept)))).toBe(true);
    expect(tripBooked(tripEditOf(JSON.stringify(kept)))).toBe(false);
  });

  it('names a route by its places and knows when a point is set', () => {
    expect(routeName({ ...newRoute(), from: { en: ' Test airport ' }, to: { en: 'Test town' } })).toBe(
      'Test airport → Test town',
    );
    expect(routeName(newRoute())).toBe('');
    expect(newRoute()).toMatchObject({ minutes: 120, car_fils: null, meeting: null });
    expect(pointSet({ words: { en: 'Test exit' }, lng: 35.99, lat: 31.72 })).toBe(true);
    expect(pointSet({ words: { en: ' ' }, lng: 35.99, lat: 31.72 })).toBe(false);
    expect(pointSet({ words: { en: 'Test exit' }, lng: '35.9x', lat: 31.72 })).toBe(false);
    expect(pointSet(null)).toBe(false);
  });

  it('reads a coordinate as a number, with a point or a comma, and leaves anything else as typed', () => {
    expect(typedCoordinate('35.993201')).toBe(35.993201);
    expect(typedCoordinate(' -12,5 ')).toBe(-12.5);
    expect(typedCoordinate('')).toBeNull();
    expect(typedCoordinate('35.9x')).toBe('35.9x');
  });
});
