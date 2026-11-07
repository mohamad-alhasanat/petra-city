import { describe, expect, it } from 'vitest';
import { categoryOf, inCategory, mapFilterOf, pickRecommended } from './categories';
import type { ContentRecord } from './db';

// Test records only: none of these are facts about Petra.
const place = (id: string, category: string, recommended = false): ContentRecord => ({ id, category, recommended });
const service = (id: string, type: string, recommended = false): ContentRecord => ({ id, type, recommended });

describe('the app categories', () => {
  it('sort places, experiences, events and services into the categories', () => {
    expect(categoryOf('places', place('a', 'landmark'))).toBe('archaeological_sites');
    expect(categoryOf('places', place('b', 'food'))).toBe('restaurants');
    expect(categoryOf('places', place('c', 'accommodation'))).toBe('accommodation');
    expect(categoryOf('places', place('d', 'nature_viewpoint'))).toBe('viewpoints');
    expect(categoryOf('places', place('e', 'visitor_center'))).toBe('services');
    expect(categoryOf('places', place('f', 'village'))).toBeNull();
    expect(categoryOf('places', place('g', 'other'))).toBeNull();
    expect(categoryOf('activities', { id: 'x', kind: 'cooking' })).toBe('things_to_do');
    expect(categoryOf('activities', { id: 'x2', kind: 'guided_tour' })).toBe('tour_guides');
    expect(categoryOf('events', { id: 'y' })).toBe('things_to_do');
    expect(categoryOf('amenities', service('s1', 'transport'))).toBe('transportation');
    expect(categoryOf('amenities', service('s2', 'toilet'))).toBe('services');
  });

  it('show transport under the Services pill on the map, and offers on no pill', () => {
    expect(mapFilterOf('transportation')).toBe('services');
    expect(mapFilterOf('services')).toBe('services');
    expect(mapFilterOf('viewpoints')).toBe('viewpoints');
    expect(mapFilterOf('offers')).toBeNull();
    expect(mapFilterOf(null)).toBeNull();
  });

  it('list one category across kinds', () => {
    const content = {
      places: [place('p1', 'visitor_center'), place('p2', 'landmark')],
      amenities: [service('s1', 'water'), service('s2', 'transport')],
    };
    expect(inCategory('services', content).map((i) => [i.kind, i.record.id])).toEqual([
      ['places', 'p1'],
      ['amenities', 's1'],
    ]);
    expect(inCategory('offers', content)).toEqual([]);
  });
});

describe('Recommended for You', () => {
  const content = {
    places: [
      place('r2', 'food', true),
      place('r1', 'food', true),
      place('r3', 'food'),
      place('a1', 'landmark', true),
      place('v1', 'village', true),
      place('c1', 'visitor_center', true),
    ],
    amenities: [service('t1', 'transport', true)],
    activities: [{ id: 'x1', recommended: false }],
  };

  it('takes one ticked record per category, in the Home order, and leaves out categories with none', () => {
    const picked = pickRecommended(content, new Date('2026-11-06T09:00:00Z'));
    expect(picked.map((p) => p.category)).toEqual(['archaeological_sites', 'restaurants', 'transportation']);
    // Villages and services are not in the row, even when ticked.
    expect(picked.map((p) => p.record.id)).not.toContain('v1');
    expect(picked.map((p) => p.record.id)).not.toContain('c1');
  });

  it('lets several ticked records of a category take turns, one a day, changing at midnight in Petra', () => {
    const restaurant = (iso: string) =>
      pickRecommended(content, new Date(iso)).find((p) => p.category === 'restaurants')?.record.id;
    const today = restaurant('2026-11-06T09:00:00Z');
    const tomorrow = restaurant('2026-11-07T09:00:00Z');
    expect([today, tomorrow].sort()).toEqual(['r1', 'r2']);
    // 21:30 UTC is already 00:30 the next day in Petra (UTC+3); 20:30 UTC is still 23:30 the same day.
    expect(restaurant('2026-11-06T21:30:00Z')).toBe(tomorrow);
    expect(restaurant('2026-11-06T20:30:00Z')).toBe(today);
  });
});
