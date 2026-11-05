import { describe, expect, it } from 'vitest';
import { directionsOf } from './directions.ts';
import type { Position } from './geo.ts';
import { distanceM } from './geo-math.ts';
import { LINK_M, decodeOsmPaths, joinNetworks } from './osm-paths.ts';
import type { OsmPathsFile, WalkEdge, WalkNetwork } from './osm-paths.ts';
import type { PackEdge, PackNode } from './pack.ts';
import { GAP_WEIGHT, findRoute, findRouteBetween, findRouteFrom, graphFromPack, snapToNetwork } from './routing.ts';

// About 100 m per 0.001° of longitude here.
const at = (x: number, y: number): Position => [35.44 + x * 0.001, 30.32 + y * 0.001];
const micro = (v: number) => Math.round(v * 1e6);

/** A file in the format pnpm paths:build writes: points as differences, shapes as differences from the first end. */
function fileOf(points: Position[], edges: { a: number; b: number; k?: number; via?: Position[] }[]): OsmPathsFile {
  const nodes: number[] = [];
  let [x, y] = [0, 0];
  for (const [lng, lat] of points) {
    nodes.push(micro(lng) - x, micro(lat) - y);
    [x, y] = [micro(lng), micro(lat)];
  }
  return {
    source: 'OpenStreetMap',
    source_url: 'https://www.openstreetmap.org/copyright',
    licence: 'Open Database License (ODbL) 1.0',
    attribution: '© OpenStreetMap contributors',
    osm_base: '2026-11-05T00:00:00Z',
    built: '2026-11-05',
    confidence: 'needs_check',
    highways: ['path', 'steps'],
    elevation: 'test',
    nodes,
    edges: edges.map(({ a, b, k = 0, via = [] }) => {
      const c: number[] = [];
      let [px, py] = [micro((points[a] as Position)[0]), micro((points[a] as Position)[1])];
      for (const [lng, lat] of via) {
        c.push(micro(lng) - px, micro(lat) - py);
        [px, py] = [micro(lng), micro(lat)];
      }
      return { a, b, k, u: 1, d: 2, c };
    }),
  };
}

const recordedNode = (id: string, location: Position): PackNode => ({
  id,
  type: 'junction',
  name: null,
  notes: null,
  location,
  elevation_m: null,
  photo_media_id: null,
});
const recordedEdge = (id: string, from: PackNode, to: PackNode, extra: Partial<PackEdge> = {}): PackEdge => ({
  id,
  from_node_id: from.id,
  to_node_id: to.id,
  geometry: { type: 'LineString', coordinates: [from.location, to.location] },
  length_m: null,
  ascent_m: 0,
  descent_m: 0,
  steps_count: 0,
  difficulty: null,
  shade: null,
  stroller_ok: true,
  notes: null,
  ...extra,
});

describe('OpenStreetMap paths', () => {
  it('decodes the paths file into network points and segments, with their shapes', () => {
    const osm = decodeOsmPaths(fileOf([at(0, 0), at(2, 0)], [{ a: 0, b: 1, k: 1, via: [at(1, 0.5)] }]));
    expect(osm.nodes.map((n) => n.id)).toEqual(['osm:0', 'osm:1']);
    const [edge] = osm.edges as [WalkEdge];
    const six = (points: readonly Position[]) => points.map(([x, y]) => [x.toFixed(6), y.toFixed(6)]);
    expect(six(edge.geometry.coordinates)).toEqual(six([at(0, 0), at(1, 0.5), at(2, 0)]));
    expect(edge).toMatchObject({ origin: 'osm', osm_kind: 'steps', ascent_m: 1, descent_m: 2, steps_count: null });
    expect(edge.stroller_ok).toBeNull();
    expect(edge.length_m).toBeGreaterThan(200);
  });

  it('joins a recorded point to the nearest path within LINK_M, cutting the path there', () => {
    const osm = decodeOsmPaths(fileOf([at(0, 0), at(2, 0)], [{ a: 0, b: 1 }]));
    const near = recordedNode('R1', at(1, 0.1)); // about 11 m from the middle of the path
    const end = recordedNode('R2', at(2, 0.1)); // about 11 m from its end
    const far = recordedNode('R3', at(1, 1)); // about 110 m away: not joined
    const other = recordedNode('R4', at(1, 2));
    const joined = joinNetworks(
      {
        nodes: [near, end, far, other],
        edges: [recordedEdge('E1', near, other), recordedEdge('E2', end, far)],
      },
      osm,
    );
    const links = joined.edges.filter((e) => e.origin === 'link');
    expect(links.map((l) => [l.from_node_id, l.to_node_id])).toEqual([
      ['R1', 'link:0'],
      ['R2', 'osm:1'],
    ]);
    expect(joined.edges.map((e) => e.id)).toEqual(expect.arrayContaining(['osm:0/1', 'osm:0/2']));
    expect(joined.edges.map((e) => e.id)).not.toContain('osm:0');
    // The cut path's climb is shared by length.
    const parts = joined.edges.filter((e) => e.id.startsWith('osm:0/'));
    expect(parts.reduce((sum, e) => sum + (e.ascent_m ?? 0), 0)).toBeCloseTo(1, 1);
    expect(Math.max(...links.map((l) => l.length_m ?? 0))).toBeLessThanOrEqual(LINK_M);
  });

  // Recorded A–B–C (a long way round, 3 segments); OpenStreetMap has a straight path from near A to near C, a little
  // shorter, and a separate path to a place the recorded paths do not reach.
  const A = recordedNode('A', at(0, 0));
  const B = recordedNode('B', at(1, 0.6));
  const C = recordedNode('C', at(2, 0));
  const recorded = { nodes: [A, B, C], edges: [recordedEdge('AB', A, B), recordedEdge('BC', B, C)] };
  const osm = decodeOsmPaths(
    fileOf(
      [at(0, 0.05), at(2, 0.05), at(4, 0.05)],
      [
        { a: 0, b: 1 },
        { a: 1, b: 2, k: 1 },
      ],
    ),
  );
  const joined: WalkNetwork = joinNetworks(recorded, osm);
  const graph = graphFromPack(joined);
  const linkTo = (id: string) => joined.edges.find((e) => e.origin === 'link' && e.from_node_id === id)?.to_node_id;

  it('prefers the recorded paths where both go, unless OpenStreetMap is much shorter', () => {
    // Recorded A–B–C is about 233 m; the OpenStreetMap way about 210 m (×1.2 = 252): recorded wins.
    const route = findRoute(graph, 'A', 'C', 'shortest');
    expect(route?.segments.map((s) => s.edge_id)).toEqual(['AB', 'BC']);
    expect(route?.uncheckedM).toBe(0);
  });

  it('uses OpenStreetMap paths where no recorded path goes, and says how much is not checked', () => {
    const route = findRoute(graph, 'C', 'osm:2', 'shortest');
    expect(route).not.toBeNull();
    expect(route?.uncheckedM).toBeCloseTo(route?.lengthM ?? 0, 5);
    // The stairway mapped in OpenStreetMap may have steps.
    expect(route?.segmentsWithoutSteps).toBe(1);
    expect(linkTo('C')).toBeDefined();
  });

  it('never uses OpenStreetMap paths for a stroller', () => {
    expect(findRoute(graph, 'C', 'osm:2', 'stroller')).toBeNull();
    expect(findRoute(graph, 'A', 'C', 'stroller')?.uncheckedM).toBe(0);
  });

  it('says where the route goes onto paths not checked in the field, and back, and announces a mapped stairway once', () => {
    const route = findRoute(graph, 'B', 'osm:2', 'shortest');
    const steps = directionsOf({ segments: route?.segments ?? [], edges: joined.edges, nodes: joined.nodes });
    const kinds = steps.map((s) => s.kind);
    expect(kinds.filter((k) => k === 'unchecked')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'stairs')).toHaveLength(1);
    expect(kinds.indexOf('unchecked')).toBeLessThan(kinds.indexOf('stairs'));
    const back = findRoute(graph, 'osm:2', 'B', 'shortest');
    const backKinds = directionsOf({ segments: back?.segments ?? [], edges: joined.edges, nodes: joined.nodes }).map(
      (s) => s.kind,
    );
    expect(backKinds[1]).toBe('unchecked');
    expect(backKinds).toContain('checked');
  });

  it('from where the visitor stands on an OpenStreetMap path, the part walked first is not checked either', () => {
    const snap = snapToNetwork(graph, at(3, 0.06), 30);
    expect(snap?.edge.unchecked).toBe(true);
    const route = findRouteFrom(graph, snap as NonNullable<typeof snap>, 'C', 'shortest');
    expect(route?.lead?.unchecked).toBe(true);
    expect(route?.uncheckedM).toBeGreaterThan(90);
  });
});

describe('routes to and from places', () => {
  // A side path passes right by the place but joins the main path far away; the main path passes a little farther.
  //
  //   S ─────────── M1 ── M2 (main path)        P: the place, 10 m from X and 40 m from M2
  //   │                    P
  //   └── … 1 km … ── X (side path end)
  const node = (id: string, location: Position) => ({ id, location });
  const nodes = [
    node('S', at(0, 0)),
    node('M1', at(1, 0)),
    node('M2', at(2, 0)),
    node('F', at(0, -10)),
    node('X', at(2, -0.5)),
  ];
  const loc = (id: string) => (nodes.find((n) => n.id === id) as { location: Position }).location;
  const seg = (id: string, from: string, to: string) => ({
    id,
    from_node_id: from,
    to_node_id: to,
    geometry: { type: 'LineString' as const, coordinates: [loc(from), loc(to)] },
    length_m: null,
    ascent_m: null,
    descent_m: null,
    steps_count: 0,
    difficulty: null,
    shade: null,
    stroller_ok: null,
    notes: null,
  });
  const graph = graphFromPack({
    nodes: nodes.map((n) => recordedNode(n.id, n.location)),
    edges: [seg('SM1', 'S', 'M1'), seg('M1M2', 'M1', 'M2'), seg('SF', 'S', 'F'), seg('FX', 'F', 'X')],
  });
  const place = at(2, -0.4);

  it('ends at the path point giving the best whole route, not simply the nearest one', () => {
    const ends = [
      { node: 'X', gapM: distanceM(place, loc('X')) },
      { node: 'M2', gapM: distanceM(place, loc('M2')) },
    ];
    expect(ends[0]?.gapM).toBeLessThan(ends[1]?.gapM ?? 0);
    const route = findRouteBetween(graph, [{ node: 'S', gapM: 0 }], ends, 'shortest');
    expect(route?.to).toBe('M2');
    expect(route?.endGapM).toBeCloseTo(ends[1]?.gapM ?? 0, 5);
    expect(route?.costM).toBeCloseTo((route?.lengthM ?? 0) + (route?.endGapM ?? 0) * GAP_WEIGHT, 5);
  });

  it('starts from whichever point near the start place is best', () => {
    const route = findRouteBetween(
      graph,
      [
        { node: 'F', gapM: 5 },
        { node: 'M1', gapM: 30 },
      ],
      [{ node: 'M2', gapM: 0 }],
      'shortest',
    );
    expect(route?.from).toBe('M1');
    expect(route?.startGapM).toBe(30);
    expect(route?.segments.map((s) => s.edge_id)).toEqual(['M1M2']);
  });
});
