import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { themes } from './design-tokens.ts';
import { PLACE_ICONS, PLACE_ICON_KINDS, PLACE_NAME_ONLY_KINDS, placeColours, withRidePlaces } from './map-places.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

interface Layer {
  readonly id: string;
  readonly filter?: unknown;
  readonly layout?: Record<string, unknown>;
  readonly paint?: Record<string, unknown>;
}

/** The app's map of Jordan in a theme, as `pnpm map:app` wrote it. */
const jordanStyle = (theme: 'dark' | 'light') =>
  JSON.parse(readFileSync(`${root}apps/mobile/src/map/style-jordan-${theme}.json`, 'utf8')) as { layers: Layer[] };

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

  it('change only the map’s places layer, to every named place with its icon, a zoom level earlier', () => {
    const base = jordanStyle('dark');
    const ride = withRidePlaces(base, 'dark');
    expect(ride.layers).toHaveLength(base.layers.length);
    ride.layers.forEach((layer, i) => {
      if (layer.id !== 'pois') expect(layer).toBe(base.layers[i]);
    });
    const pois = ride.layers.find((l) => l.id === 'pois') as Layer;
    const before = base.layers.find((l) => l.id === 'pois') as Layer;
    expect(pois.filter).toEqual([
      'all',
      ['any', ['has', 'name'], ['has', 'name:en'], ['has', 'pgf:name']],
      ['>=', ['zoom'], ['-', ['get', 'min_zoom'], 1]],
    ]);
    // The names are written and placed as on every map.
    expect(pois.layout?.['text-field']).toEqual(before.layout?.['text-field']);
    expect(pois.layout?.['text-font']).toEqual(before.layout?.['text-font']);
    const icon = pois.layout?.['icon-image'];
    expect(matchOf(icon, 'hotel')).toBe('accommodation');
    expect(matchOf(icon, 'guest_house')).toBe('accommodation');
    expect(matchOf(icon, 'ruins')).toBe('landmark');
    expect(matchOf(icon, 'bus_station')).toBe('transport');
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
    for (const theme of ['dark', 'light'] as const) {
      const pois = withRidePlaces(jordanStyle(theme), theme).layers.find((l) => l.id === 'pois') as Layer;
      const colours = placeColours(theme);
      expect(colours.text).toBe(themes[theme].textBody);
      expect(colours.icon).toBe(themes[theme].textMuted);
      expect(pois.paint?.['text-color']).toBe(colours.text);
      expect(pois.paint?.['icon-color']).toBe(colours.icon);
      // The base map's own halo for names (Q56).
      const before = jordanStyle(theme).layers.find((l) => l.id === 'pois') as Layer;
      expect(pois.paint?.['text-halo-color']).toBe(before.paint?.['text-halo-color']);
    }
  });

  it('use only the map’s pin glyphs, which the app and the dashboard both have', () => {
    const generated = readFileSync(`${root}apps/mobile/src/map/pins.generated.ts`, 'utf8');
    const glyphs = /export type PinGlyph =([^;]+);/.exec(generated)?.[1] ?? '';
    for (const icon of PLACE_ICONS) {
      expect(glyphs, icon).toContain(`'${icon}'`);
      expect(existsSync(`${root}apps/mobile/assets/map-pins/${icon.replace(/_/g, '-')}@2x.png`), icon).toBe(true);
    }
  });
});
