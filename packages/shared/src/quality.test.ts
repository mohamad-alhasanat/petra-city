import { describe, expect, it } from 'vitest';
import { listingQuality } from './quality.ts';
import { NO_TRANSPORT_INPUT } from './questions/transport.ts';
import type { TransportInput } from './questions/transport.ts';

const text = (n: number) => 'x'.repeat(n);
const week = { periods: [{ label: null, from: null, to: null, days: {} }], note: null } as never;

const base = {
  description: text(300),
  price_fils: 25000,
  price_unit: 'person',
  price_info: null,
  hours: week,
};

describe('listingQuality', () => {
  it('is Excellent with 5 photos, 300 characters, a price and the hours', () => {
    expect(listingQuality('experience', base, 5)).toEqual({ level: 'excellent', next: null, tips: [] });
  });

  it('is Good with 3 photos, 120 characters and a price, with tips to Excellent', () => {
    const quality = listingQuality('experience', { ...base, description: text(150), hours: null }, 3);
    expect(quality.level).toBe('good');
    expect(quality.next).toBe('excellent');
    expect(quality.tips).toEqual([{ kind: 'photos', count: 2 }, { kind: 'characters', count: 150 }, { kind: 'hours' }]);
  });

  it('needs work below Good, with tips to Good only', () => {
    const quality = listingQuality('experience', { ...base, description: text(40), price_fils: null, hours: null }, 1);
    expect(quality.level).toBe('needs_work');
    expect(quality.next).toBe('good');
    expect(quality.tips).toEqual([{ kind: 'photos', count: 2 }, { kind: 'characters', count: 80 }, { kind: 'price' }]);
  });

  it('counts a price only with its unit', () => {
    expect(listingQuality('experience', { ...base, price_unit: null }, 5).level).toBe('needs_work');
  });

  it("takes a restaurant's price range in words, and needs its hours for Excellent", () => {
    const restaurant = { ...base, price_fils: null, price_unit: null, price_info: 'Mains 5 to 12 JOD' };
    expect(listingQuality('restaurant', restaurant, 5).level).toBe('excellent');
    expect(listingQuality('restaurant', { ...restaurant, hours: null }, 5).tips).toEqual([{ kind: 'hours' }]);
    expect(listingQuality('restaurant', { ...restaurant, price_info: '  ' }, 5).tips).toEqual([
      { kind: 'price_range' },
    ]);
  });

  it('does not ask a place to stay, a tour guide or a driver for hours', () => {
    for (const category of ['accommodation', 'tour_guide', 'transport'] as const) {
      expect(listingQuality(category, { ...base, hours: null }, 5).level).toBe('excellent');
    }
  });

  // Stage H (H1 try-out, 2026-12-24): a driver's listing is priced by its routes, before the API sets its price.
  it("takes a driver's route prices as its price", () => {
    const point = { words: 'Test point', lng: 35.44, lat: 30.33 };
    const rides: TransportInput = {
      ...NO_TRANSPORT_INPUT,
      service: 'routes',
      private_rides: true,
      routes: [
        {
          id: 'route01',
          from: 'Test A',
          to: 'Test B',
          car_fils: 25000,
          seat_fils: null,
          minutes: 60,
          meeting: point,
          dropoff: point,
        },
      ],
    };
    const driver = { ...base, price_fils: null, price_unit: null, hours: null, transport: rides };
    expect(listingQuality('transport', driver, 5).level).toBe('excellent');
    const unpriced = { ...rides, routes: rides.routes.map((r) => ({ ...r, car_fils: null })) };
    expect(listingQuality('transport', { ...driver, transport: unpriced }, 5).tips).toEqual([{ kind: 'price' }]);
  });
});
