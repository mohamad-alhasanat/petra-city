import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { containsPosition } from '../../packages/shared/src/boundary.ts';
import { PETRA_DISTRICT } from '../../packages/shared/src/district.ts';

describe('the shared district boundary', () => {
  it('is exactly the approved line in data/boundary (run scripts/boundary/write-shared.ts when it changes)', () => {
    const file = JSON.parse(
      readFileSync(new URL('../../data/boundary/petra-district.geojson', import.meta.url), 'utf8'),
    ) as { features: { geometry: unknown }[] };
    expect(PETRA_DISTRICT).toEqual(file.features[0]?.geometry);
  });

  it('is usable for inside/outside checks', () => {
    const ring = PETRA_DISTRICT.type === 'Polygon' ? PETRA_DISTRICT.coordinates[0] : [];
    const corner = ring?.[0];
    expect(corner && containsPosition(PETRA_DISTRICT, corner)).toBe(true); // a point on the line counts as inside
    expect(containsPosition(PETRA_DISTRICT, [0, 0])).toBe(false);
  });
});
