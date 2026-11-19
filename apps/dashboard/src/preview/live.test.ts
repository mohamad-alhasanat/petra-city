import { describe, expect, it } from 'vitest';
import { formFromRecord } from '../screens/content/fields.ts';
import { liveRecord } from './live.ts';

describe('the live preview (Stage F2, Q180)', () => {
  it('shows what is typed, leaving out what is only half typed', () => {
    const values = {
      ...formFromRecord('activities', null),
      title: 'Test experience',
      start_times: '10:00, 19.00',
      max_guests: '6x',
      places: '12',
      price_fils: '12.5',
      lng: '35.4444',
      lat: '30.3285',
    };
    const record = liveRecord('activities', values, null, null);
    expect(record).toMatchObject({
      title: { en: 'Test experience' },
      start_times: ['10:00'],
      max_guests: null,
      places: 12,
      price_fils: 12500,
      location: [35.4444, 30.3285],
    });
    expect(record).not.toHaveProperty('lng');
  });

  it("keeps the saved version's photos under the typing", () => {
    const values = { ...formFromRecord('places', null), name: 'Test restaurant', category: 'food' };
    const record = liveRecord('places', values, null, { gallery: ['m1', 'm2'], name: { en: 'Old name' } });
    expect(record).toMatchObject({ gallery: ['m1', 'm2'], name: { en: 'Test restaurant' }, location: null });
  });
});
