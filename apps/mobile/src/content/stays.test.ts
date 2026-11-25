import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { distanceLine, distanceWords, starsText, stayDistance, stayOriginOf, stayPrices } from './stays';

// Test records only: none of these are facts about Petra.
const t = ((key: string, values?: Record<string, unknown>) => `${key} ${JSON.stringify(values ?? {})}`) as TFunction;

const room = (id: string, price: number | null) => ({
  id,
  name: { en: id },
  count: 1,
  whole_place: false,
  bedrooms: null,
  beds: null,
  sleeps: 2,
  max_adults: 2,
  size_m2: null,
  features: null,
  breakfast: null,
  extra_beds: 0,
  extra_bed_fils: null,
  cribs: false,
  photos: null,
  price_fils: price,
});
const stay = (rooms: unknown[]) => ({
  details: {
    stay: {
      check_in_from: '14:00',
      check_in_until: null,
      check_out_until: '11:00',
      facilities: null,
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
});

describe('a place to stay on the phone (Stage F8)', () => {
  it('is priced per night by its ready room types, else by its own price', () => {
    expect(stayPrices(stay([room('roomone', 45000), room('roomtwo', null), room('roomthree', 70000)]))).toEqual([
      { unit: 'night', fils: 45000 },
      { unit: 'night', fils: 70000 },
    ]);
    expect(stayPrices(stay([room('roomone', null)]))).toBeNull();
    expect(stayPrices({ price_fils: 30000, price_unit: 'night' })).toBeNull();
  });

  it('is measured from the pin Petra City chose, in a straight line (Q228)', () => {
    const origin = stayOriginOf([{ id: 'stay_distance', name: { en: 'Test Centre' }, lng: 35.44, lat: 30.32 }]);
    expect(origin).toEqual({ name: 'Test Centre', position: [35.44, 30.32] });
    expect(stayOriginOf([])).toBeNull();
    expect(stayOriginOf([{ id: 'stay_distance', name: { en: 'x' } }])).toBeNull();
    const metres = stayDistance({ location: [35.45, 30.32] }, origin);
    expect(metres).toBeGreaterThan(900);
    expect(metres).toBeLessThan(1000);
    expect(stayDistance({ location: null }, origin)).toBeNull();
    expect(stayDistance({ location: [35.45, 30.32] }, null)).toBeNull();
    expect(distanceWords(612, t)).toBe('pages.stay.metres {"amount":"600"}');
    expect(distanceWords(1234, t)).toBe('pages.stay.kilometres {"amount":"1.2"}');
    expect(distanceLine(612, origin!, t, true)).toContain('pages.stay.distanceFrom');
  });

  it('shows stars for the built-in ratings only (Q164)', () => {
    expect(starsText('stars_3')).toBe('★★★');
    expect(starsText('not_rated')).toBeNull();
    expect(starsText('my_own_class')).toBeNull();
    expect(starsText(null)).toBeNull();
  });
});
