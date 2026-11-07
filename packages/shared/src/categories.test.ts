import { describe, expect, it } from 'vitest';
import { APP_CATEGORIES, CATEGORY_PARTS, MAP_ONLY_PLACES, categoryOf, inPart } from './categories.ts';
import { ACTIVITY_KINDS, AMENITY_TYPES, PLACE_CATEGORIES } from './model.ts';

describe('the app categories', () => {
  it('put every kind of place in exactly one category, or on the map only', () => {
    for (const category of PLACE_CATEGORIES) {
      const record = { category };
      const homes = APP_CATEGORIES.filter((c) => CATEGORY_PARTS[c].some((part) => inPart(part, 'places', record)));
      const mapOnly = (MAP_ONLY_PLACES as readonly string[]).includes(category);
      expect(homes.length + (mapOnly ? 1 : 0), category).toBe(1);
    }
  });

  it('put every type of service in exactly one category', () => {
    for (const type of AMENITY_TYPES) {
      const homes = APP_CATEGORIES.filter((c) => CATEGORY_PARTS[c].some((part) => inPart(part, 'amenities', { type })));
      expect(homes, type).toHaveLength(1);
    }
  });

  it('put every kind of experience in exactly one category (Q82: guided tours are Tour Guides)', () => {
    for (const kind of ACTIVITY_KINDS) {
      const homes = APP_CATEGORIES.filter((c) =>
        CATEGORY_PARTS[c].some((part) => inPart(part, 'activities', { kind })),
      );
      expect(homes, kind).toHaveLength(1);
    }
    expect(categoryOf('activities', { kind: 'guided_tour' })).toBe('tour_guides');
  });

  it('sort records as the app shows them (Q68, Q69, Q74)', () => {
    expect(categoryOf('places', { category: 'landmark' })).toBe('archaeological_sites');
    expect(categoryOf('places', { category: 'food' })).toBe('restaurants');
    expect(categoryOf('places', { category: 'nature_viewpoint' })).toBe('viewpoints');
    expect(categoryOf('places', { category: 'visitor_center' })).toBe('services');
    expect(categoryOf('places', { category: 'village' })).toBeNull();
    expect(categoryOf('activities', { kind: 'cooking' })).toBe('things_to_do');
    expect(categoryOf('events', {})).toBe('things_to_do');
    expect(categoryOf('amenities', { type: 'transport' })).toBe('transportation');
    expect(categoryOf('amenities', { type: 'atm' })).toBe('services');
    expect(categoryOf('trails', {})).toBeNull();
  });
});
