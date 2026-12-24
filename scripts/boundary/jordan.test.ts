import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { containsPosition } from '../../packages/shared/src/boundary.ts';
import { JORDAN } from '../../packages/shared/src/jordan.ts';

describe('the shared outline of Jordan (Stage H: drivers’ points)', () => {
  it('is exactly the line in data/boundary (run node scripts/boundary/jordan.ts --shared when it changes)', () => {
    const file = JSON.parse(readFileSync(new URL('../../data/boundary/jordan.geojson', import.meta.url), 'utf8')) as {
      features: { geometry: unknown }[];
    };
    expect(JORDAN).toEqual(file.features[0]?.geometry);
  });

  it('holds Petra District', () => {
    const district = JSON.parse(
      readFileSync(new URL('../../data/boundary/petra-district.geojson', import.meta.url), 'utf8'),
    ) as { features: { geometry: { coordinates: [number, number][][] } }[] };
    const ring = district.features[0]?.geometry.coordinates[0] ?? [];
    expect(ring.length).toBeGreaterThan(0);
    expect(ring.every((p) => containsPosition(JORDAN, p))).toBe(true);
  });
});
