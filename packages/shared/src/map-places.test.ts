import { describe, expect, it } from 'vitest';
import { themes } from './design-tokens.ts';
import { PLACE_ICON_KINDS, PLACE_NAME_ONLY_KINDS, placeColours, withRidePlaces } from './map-places.ts';

// The checks against the app's real map styles and pin files are in scripts/map/places.test.ts.

interface Layer {
  readonly id: string;
  readonly filter?: unknown;
  readonly layout?: Record<string, unknown>;
  readonly paint?: Record<string, unknown>;
}

/** A map style shaped like ours: a road layer and the base map's places layer (names only, a few kinds). */
const style = (halo: string): { readonly layers: readonly Layer[] } => ({
  layers: [
    { id: 'roads_minor', paint: { 'line-color': '#333333' } },
    {
      id: 'pois',
      filter: ['all', ['in', ['get', 'kind'], ['literal', ['restaurant', 'museum']]], ['>=', ['zoom'], 15]],
      layout: { 'text-field': ['get', 'name:en'], 'text-font': ['noto-sans-regular'], 'text-size': 12 },
      paint: { 'text-color': ['case', true, '#1b1d26', '#1b1d26'], 'text-halo-color': halo, 'text-halo-width': 1 },
    },
  ],
});

/** What a `["match", ["get", "kind"], …]` expression gives a place of this kind. */
function matchOf(expression: unknown, kind: string): unknown {
  const parts = expression as unknown[];
  expect(parts[0]).toBe('match');
  for (let i = 2; i < parts.length - 1; i += 2) {
    const label = parts[i];
    if (Array.isArray(label) ? label.includes(kind) : label === kind) return parts[i + 1];
  }
  return parts[parts.length - 1];
}

describe('the places around a ride’s points (Q342 A, 2026-12-25)', () => {
  it('give every kind one icon or its name only, never two (the map needs each kind once)', () => {
    const kinds = [...Object.values(PLACE_ICON_KINDS).flat(), ...PLACE_NAME_ONLY_KINDS];
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it('change only the places layer, to every named place with its icon, a zoom level earlier', () => {
    const base = style('#1b1d26');
    const ride = withRidePlaces(base, 'dark');
    expect(ride.layers[0]).toBe(base.layers[0]);
    const pois = ride.layers[1] as Layer;
    expect(pois.filter).toEqual([
      'all',
      ['any', ['has', 'name'], ['has', 'name:en'], ['has', 'pgf:name']],
      ['>=', ['zoom'], ['-', ['get', 'min_zoom'], 1]],
    ]);
    // The names are written as on every map.
    expect(pois.layout?.['text-field']).toEqual(['get', 'name:en']);
    expect(pois.layout?.['text-font']).toEqual(['noto-sans-regular']);
    expect(pois.layout?.['text-size']).toBe(12);
    const icon = pois.layout?.['icon-image'];
    expect(matchOf(icon, 'hotel')).toBe('accommodation');
    expect(matchOf(icon, 'guest_house')).toBe('accommodation');
    expect(matchOf(icon, 'ruins')).toBe('landmark');
    expect(matchOf(icon, 'bus_station')).toBe('transport');
    expect(matchOf(icon, 'car_rental')).toBe('car');
    expect(matchOf(icon, 'taxi')).toBe('car');
    expect(matchOf(icon, 'aerodrome')).toBe('airport');
    expect(matchOf(icon, 'pharmacy')).toBe('pharmacy');
    expect(matchOf(icon, 'atm')).toBe('atm');
    expect(matchOf(icon, 'police')).toBe('police');
    expect(matchOf(icon, 'restaurant')).toBe('restaurant');
    expect(matchOf(icon, 'gift')).toBe('shop');
    expect(matchOf(icon, 'place_of_worship')).toBe('other');
    expect(matchOf(icon, 'peak')).toBe('');
    // Places to stay win the room before food, and named nature comes last.
    const order = pois.layout?.['symbol-sort-key'];
    expect(matchOf(order, 'hotel')).toBeLessThan(matchOf(order, 'restaurant') as number);
    expect(matchOf(order, 'restaurant')).toBeLessThan(matchOf(order, 'peak') as number);
  });

  it('are grey, from the theme’s tokens, with the halo of the map’s other names', () => {
    const halos = { dark: '#1b1d26', light: '#f9fafb' } as const;
    for (const theme of ['dark', 'light'] as const) {
      const pois = withRidePlaces(style(halos[theme]), theme).layers[1] as Layer;
      const colours = placeColours(theme);
      expect(colours.text).toBe(themes[theme].textBody);
      expect(colours.icon).toBe(themes[theme].textMuted);
      expect(colours.halo).toBe(halos[theme]);
      expect(pois.paint?.['text-color']).toBe(colours.text);
      expect(pois.paint?.['icon-color']).toBe(colours.icon);
      expect(pois.paint?.['text-halo-color']).toBe(colours.halo);
      expect(pois.paint?.['icon-halo-color']).toBe(colours.halo);
    }
  });
});
