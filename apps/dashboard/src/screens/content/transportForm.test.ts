import { describe, expect, it } from 'vitest';
import {
  NO_TRIP,
  newVehicle,
  priceText,
  tripBooked,
  tripEditOf,
  tripText,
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
