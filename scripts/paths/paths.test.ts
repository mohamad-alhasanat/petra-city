// The OpenStreetMap paths file the app carries (pnpm paths:build): inside the district, whole, and credited.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { containsPosition } from '../../packages/shared/src/boundary.ts';
import { PETRA_DISTRICT } from '../../packages/shared/src/district.ts';
import { decodeOsmPaths } from '../../packages/shared/src/osm-paths.ts';
import type { OsmPathsFile } from '../../packages/shared/src/osm-paths.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const file = JSON.parse(readFileSync(join(root, 'data', 'paths', 'osm-paths.json'), 'utf8')) as OsmPathsFile;
const network = decodeOsmPaths(file);

describe('data/paths/osm-paths.json', () => {
  it('carries its source, licence and attribution', () => {
    expect(file.source).toBe('OpenStreetMap');
    expect(file.licence).toContain('ODbL');
    expect(file.attribution).toBe('© OpenStreetMap contributors');
    expect(file.confidence).toBe('needs_check');
    expect(file.osm_base).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('has every point inside the district', () => {
    expect(network.nodes.length).toBeGreaterThan(0);
    const outside = network.nodes.filter((n) => !containsPosition(PETRA_DISTRICT, n.location));
    expect(outside).toEqual([]);
  });

  it('has every segment joining two of its points, with a length', () => {
    const ids = new Set(network.nodes.map((n) => n.id));
    expect(network.edges.length).toBe(file.edges.length);
    for (const edge of network.edges) {
      expect(ids.has(edge.from_node_id) && ids.has(edge.to_node_id)).toBe(true);
      expect(edge.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
      expect(edge.length_m).toBeGreaterThan(0);
    }
  });
});
