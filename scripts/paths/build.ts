// pnpm paths:build — OpenStreetMap's walking paths in Petra District, for routing where no recorded path goes
// (Mohamad, 2026-11-05: "yes, use OpenStreetMap paths"; packages/shared/src/osm-paths.ts).
// Downloads the footpaths, tracks, stairways and streets of the district's area from Overpass, keeps the parts inside the
// district boundary, joins them where they share an OpenStreetMap point, cuts long ones so a network point is never far
// (places are routed to the nearest point), adds ascent and descent from the elevation file (data/elevation), and
// writes data/paths/osm-paths.json with its provenance (ODbL 1.0, "© OpenStreetMap contributors").
// The app carries the file: it is never downloaded from our hosting.
// `--input <file>` builds from a saved Overpass response instead of downloading.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boundingBox, containsPosition } from '../../packages/shared/src/boundary.ts';
import { PETRA_DISTRICT } from '../../packages/shared/src/district.ts';
import { elevationGrid, lineClimb } from '../../packages/shared/src/elevation.ts';
import type { ElevationHeader } from '../../packages/shared/src/elevation.ts';
import type { Position } from '../../packages/shared/src/geo.ts';
import { lineLengthM, splitLine } from '../../packages/shared/src/geo-math.ts';
import { OSM_PATH_KINDS } from '../../packages/shared/src/osm-paths.ts';
import type { OsmPathKind, OsmPathsFile, OsmPathsFileEdge } from '../../packages/shared/src/osm-paths.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outFile = join(root, 'data', 'paths', 'osm-paths.json');
const USER_AGENT = 'PetraCity/0.1 (walking paths import for the Petra City app)';
// The main server first; the others when it is at capacity (memory: overpass-endpoint).
const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

/** Ways a visitor can walk: paths and stairways, and the streets of the towns (from the hotels to the gate). */
const KIND_OF: Readonly<Record<string, OsmPathKind>> = {
  footway: 'path',
  path: 'path',
  pedestrian: 'path',
  track: 'path',
  bridleway: 'path',
  cycleway: 'path',
  steps: 'steps',
  living_street: 'street',
  residential: 'street',
  service: 'street',
  unclassified: 'street',
  road: 'street',
  tertiary: 'street',
  secondary: 'street',
  primary: 'street',
  trunk: 'street',
};
const HIGHWAYS = Object.keys(KIND_OF);
/** Longer paths are cut into parts of at most this length. */
const MAX_EDGE_M = 80;

interface OverpassWay {
  readonly type: 'way';
  readonly id: number;
  readonly nodes: readonly number[];
  readonly geometry: readonly ({ lat: number; lon: number } | null)[];
  readonly tags: Readonly<Record<string, string>>;
}
interface OverpassResponse {
  readonly osm3s: { readonly timestamp_osm_base: string };
  readonly elements: readonly OverpassWay[];
}

async function download(): Promise<OverpassResponse> {
  const [west, south, east, north] = boundingBox(PETRA_DISTRICT);
  const query = `[out:json][timeout:120];way["highway"~"^(${HIGHWAYS.join('|')})$"](${[south, west, north, east]
    .map((v) => v.toFixed(5))
    .join(',')});out geom;`;
  for (let round = 0; round < 3; round++) {
    for (const url of ENDPOINTS) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'User-Agent': USER_AGENT, 'content-type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(150_000),
        });
        const text = await response.text();
        if (response.ok && text.startsWith('{')) {
          console.log(`Downloaded from ${new URL(url).host}.`);
          return JSON.parse(text) as OverpassResponse;
        }
        console.log(`${new URL(url).host}: ${response.status}; trying the next server.`);
      } catch (error) {
        console.log(`${new URL(url).host}: ${(error as Error).message}; trying the next server.`);
      }
      await new Promise((resolve) => setTimeout(resolve, 15_000 * (round + 1)));
    }
  }
  throw new Error('No Overpass server answered. Try again later.');
}

/** A walkable way: not an area, and not closed to people on foot. */
function walkable(tags: Readonly<Record<string, string>>): boolean {
  if (tags.area === 'yes' || tags.foot === 'no') return false;
  const footOk = ['yes', 'designated', 'permissive', 'destination'].includes(tags.foot ?? '');
  return footOk || !['private', 'no'].includes(tags.access ?? '');
}

const inputAt = process.argv.indexOf('--input');
const data: OverpassResponse =
  inputAt > 0
    ? (JSON.parse(readFileSync(process.argv[inputAt + 1] as string, 'utf8')) as OverpassResponse)
    : await download();

const headerFile = join(root, 'data', 'elevation', 'elevation.json');
const header = JSON.parse(readFileSync(headerFile, 'utf8')) as ElevationHeader;
const grid = elevationGrid(header, readFileSync(join(root, 'data', 'elevation', header.file)));

const micro = (v: number) => Math.round(v * 1e6);
const at = (p: { lat: number; lon: number }): Position => [micro(p.lon) / 1e6, micro(p.lat) / 1e6];

// 1. The parts of each way inside the district, with their OpenStreetMap point ids.
interface Piece {
  readonly kind: OsmPathKind;
  readonly ids: number[];
  readonly coords: Position[];
}
const pieces: Piece[] = [];
for (const way of [...data.elements].sort((a, b) => a.id - b.id)) {
  const kind = KIND_OF[way.tags.highway ?? ''];
  if (way.type !== 'way' || !kind || !walkable(way.tags)) continue;
  let current: Piece = { kind, ids: [], coords: [] };
  way.nodes.forEach((id, i) => {
    const g = way.geometry[i];
    const position = g ? at(g) : null;
    if (position && containsPosition(PETRA_DISTRICT, position)) {
      current.ids.push(id);
      current.coords.push(position);
      return;
    }
    if (current.ids.length >= 2) pieces.push(current);
    current = { kind, ids: [], coords: [] };
  });
  if (current.ids.length >= 2) pieces.push(current);
}

// 2. Network points: where ways meet or end.
const uses = new Map<number, number>();
const ends = new Set<number>();
for (const piece of pieces) {
  for (const id of piece.ids) uses.set(id, (uses.get(id) ?? 0) + 1);
  ends.add(piece.ids[0] as number);
  ends.add(piece.ids.at(-1) as number);
}
const isPoint = (id: number) => ends.has(id) || (uses.get(id) ?? 0) >= 2;

// 3. Segments between network points; a loop is cut at its middle; long ones are cut every MAX_EDGE_M or less.
const nodeIndex = new Map<string, number>();
const nodePositions: Position[] = [];
const nodeKey = (key: string, position: Position): number => {
  const known = nodeIndex.get(key);
  if (known !== undefined) return known;
  nodeIndex.set(key, nodePositions.length);
  nodePositions.push(position);
  return nodePositions.length - 1;
};
const edges: OsmPathsFileEdge[] = [];
const dedupe = (coords: Position[]) =>
  coords.filter(
    (p, i) => i === 0 || p[0] !== (coords[i - 1] as Position)[0] || p[1] !== (coords[i - 1] as Position)[1],
  );

function addEdge(kind: OsmPathKind, fromKey: string, toKey: string, coordsIn: Position[]) {
  const coords = dedupe(coordsIn);
  if (coords.length < 2) return;
  const length = lineLengthM(coords);
  const parts = length > MAX_EDGE_M ? Math.ceil(length / MAX_EDGE_M) : 1;
  const cuts = Array.from({ length: parts - 1 }, (_, i) => ((i + 1) * length) / parts);
  const shapes = parts > 1 ? splitLine(coords, cuts) : [coords];
  shapes.forEach((shape, i) => {
    const rounded = dedupe(shape.map(([x, y]) => [micro(x) / 1e6, micro(y) / 1e6] as Position));
    if (rounded.length < 2) return;
    const first = rounded[0] as Position;
    const last = rounded.at(-1) as Position;
    const a = nodeKey(i === 0 ? fromKey : `cut:${first[0]},${first[1]}`, first);
    const b = nodeKey(i === shapes.length - 1 ? toKey : `cut:${last[0]},${last[1]}`, last);
    if (a === b) return;
    const climb = lineClimb(grid, rounded);
    const c: number[] = [];
    let [px, py] = [micro(first[0]), micro(first[1])];
    for (const [x, y] of rounded.slice(1, -1)) {
      c.push(micro(x) - px, micro(y) - py);
      [px, py] = [micro(x), micro(y)];
    }
    edges.push({
      a,
      b,
      k: OSM_PATH_KINDS.indexOf(kind),
      u: climb ? climb.ascentM : null,
      d: climb ? climb.descentM : null,
      c,
    });
  });
}

for (const piece of pieces) {
  let start = 0;
  for (let i = 1; i < piece.ids.length; i++) {
    if (!isPoint(piece.ids[i] as number) && i < piece.ids.length - 1) continue;
    const ids = piece.ids.slice(start, i + 1);
    const coords = piece.coords.slice(start, i + 1);
    if (ids[0] === ids.at(-1)) {
      // A loop back to the same point: cut at its middle vertex.
      const mid = Math.floor(ids.length / 2);
      if (ids.length >= 3) {
        addEdge(piece.kind, `n${ids[0]}`, `n${ids[mid]}`, coords.slice(0, mid + 1));
        addEdge(piece.kind, `n${ids[mid]}`, `n${ids.at(-1)}`, coords.slice(mid));
      }
    } else {
      addEdge(piece.kind, `n${ids[0]}`, `n${ids.at(-1)}`, coords);
    }
    start = i;
  }
}

// 4. The file: points as differences from the point before, in millionths of a degree.
const flat: number[] = [];
let [lx, ly] = [0, 0];
for (const [x, y] of nodePositions) {
  flat.push(micro(x) - lx, micro(y) - ly);
  [lx, ly] = [micro(x), micro(y)];
}
const file: OsmPathsFile = {
  source: 'OpenStreetMap',
  source_url: 'https://www.openstreetmap.org/copyright',
  licence: 'Open Database License (ODbL) 1.0',
  attribution: '© OpenStreetMap contributors',
  osm_base: data.osm3s.timestamp_osm_base,
  built: new Date().toISOString().slice(0, 10),
  confidence: 'needs_check',
  highways: HIGHWAYS,
  elevation: 'Copernicus GLO-30 (data/elevation/elevation.json)',
  nodes: flat,
  edges,
};
mkdirSync(dirname(outFile), { recursive: true });
const { nodes: nodeList, edges: edgeList, ...head } = file;
writeFileSync(
  outFile,
  `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "nodes": ${JSON.stringify(nodeList)},\n  "edges": [\n${edgeList
    .map((e) => `    ${JSON.stringify(e)}`)
    .join(',\n')}\n  ]\n}\n`,
);
const counts = { ways: pieces.length, points: nodePositions.length, segments: edges.length };
const stairs = edges.filter((e) => OSM_PATH_KINDS[e.k] === 'steps').length;
console.log(
  `Wrote data/paths/osm-paths.json: ${counts.points} points, ${counts.segments} segments (${stairs} on stairways) from ${counts.ways} way parts; OpenStreetMap data of ${file.osm_base}.`,
);
