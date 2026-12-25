import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PLACE_ICONS, placeColours, withRidePlaces } from '../../packages/shared/src/map-places.ts';

// The places around a ride's points (Q342 A, packages/shared/src/map-places.ts) on the app's real map styles
// (pnpm map:app) and pin glyphs (pnpm map:pins), which the dashboard's points map uses too.

interface Layer {
  readonly id: string;
  readonly filter?: unknown;
  readonly layout?: Record<string, unknown>;
  readonly paint?: Record<string, unknown>;
}

const file = (path: string) => new URL(`../../${path}`, import.meta.url);
const styleOf = (name: string) =>
  JSON.parse(readFileSync(file(`apps/mobile/src/map/${name}.json`), 'utf8')) as { layers: Layer[] };

describe('the places on the ride maps', () => {
  it('change only the places layer of the district map and the map of Jordan, in both themes', () => {
    for (const name of ['style-jordan-dark', 'style-jordan-light', 'style-dark', 'style-light']) {
      const theme = name.endsWith('light') ? 'light' : 'dark';
      const base = styleOf(name);
      const ride = withRidePlaces(base, theme);
      expect(ride.layers, name).toHaveLength(base.layers.length);
      ride.layers.forEach((layer, i) => {
        if (layer.id !== 'pois') expect(layer).toBe(base.layers[i]);
      });
      const pois = ride.layers.find((l) => l.id === 'pois');
      const before = base.layers.find((l) => l.id === 'pois');
      expect(pois, name).toBeDefined();
      expect(pois?.layout?.['text-field']).toEqual(before?.layout?.['text-field']);
      expect(pois?.layout?.['text-font']).toEqual(before?.layout?.['text-font']);
      expect(pois?.layout?.['icon-image']).toBeDefined();
      // Grey names and icons, with the base map's own halo for names (Q56).
      expect(pois?.paint?.['text-color']).toBe(placeColours(theme).text);
      expect(pois?.paint?.['icon-color']).toBe(placeColours(theme).icon);
      expect(pois?.paint?.['text-halo-color'], name).toBe(before?.paint?.['text-halo-color']);
    }
  });

  it('use only the map’s pin glyphs, which the app and the dashboard both have', () => {
    const generated = readFileSync(file('apps/mobile/src/map/pins.generated.ts'), 'utf8');
    const glyphs = /export type PinGlyph =([^;]+);/.exec(generated)?.[1] ?? '';
    for (const icon of PLACE_ICONS) {
      expect(glyphs, icon).toContain(`'${icon}'`);
      expect(existsSync(file(`apps/mobile/assets/map-pins/${icon.replace(/_/g, '-')}@2x.png`)), icon).toBe(true);
    }
  });
});
