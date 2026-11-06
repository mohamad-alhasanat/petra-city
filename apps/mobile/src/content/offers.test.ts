import { describe, expect, it } from 'vitest';
import type { ContentRecord } from './db';
import { offersFrom, offersOn } from './offers';

// Test values only: none of these are facts about Petra.
const place: ContentRecord = { id: 'p1', name: { en: 'A restaurant' }, category: 'food' };
const experience: ContentRecord = { id: 'a1', title: { en: 'An experience' }, kind: 'cooking' };
const offer = (id: string, fields: Record<string, unknown>): ContentRecord => ({
  id,
  title: { en: `Deal ${id}` },
  place_id: null,
  activity_id: null,
  starts_on: null,
  ...fields,
});
const midday25Nov = new Date('2026-11-25T09:00:00Z');

describe('offers in the app (Q75)', () => {
  it('are the ones on today whose provider is in the app, ending soonest first', () => {
    const offers = [
      offer('o1', { place_id: 'p1', ends_on: '2026-12-31' }),
      offer('o2', { activity_id: 'a1', ends_on: '2026-11-30' }),
      offer('o3', { place_id: 'p1', ends_on: '2026-11-24' }),
      offer('o4', { place_id: 'p1', starts_on: '2026-11-26', ends_on: '2026-12-31' }),
      offer('o5', { place_id: 'gone', ends_on: '2026-12-31' }),
    ];
    const on = offersOn(offers, [place], [experience], midday25Nov);
    expect(on.map((o) => [o.offer.id, o.kind, o.provider.id])).toEqual([
      ['o2', 'activities', 'a1'],
      ['o1', 'places', 'p1'],
    ]);
    expect(offersFrom(offers, 'places', 'p1', midday25Nov).map((o) => o.id)).toEqual(['o1']);
    expect(offersFrom(offers, 'activities', 'a1', midday25Nov).map((o) => o.id)).toEqual(['o2']);
  });
});
