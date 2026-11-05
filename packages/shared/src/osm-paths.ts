// OpenStreetMap's walking paths for routing (Mohamad, 2026-11-05: "yes, use OpenStreetMap paths"). The paths inside the
// district are built by `pnpm paths:build` into data/paths/osm-paths.json, which the app carries (it is never
// downloaded). Go routes on Mohamad's recorded paths first and on these where no recorded path goes: every such part is
// marked "not checked in the field". Their step counts are unknown and they are never stroller-friendly.
// Licence: ODbL 1.0, "© OpenStreetMap contributors" (docs/DATA_SOURCES.md).
import type { Position } from './geo.ts';
import { lineLengthM, nearestOnLine, splitLine } from './geo-math.ts';
import type { NearestOnLine } from './geo-math.ts';
import type { PackEdge, PackNode } from './pack.ts';

/** What an OpenStreetMap path is: a footpath or track, a stairway, or a street. */
export const OSM_PATH_KINDS = ['path', 'steps', 'street'] as const;
export type OsmPathKind = (typeof OSM_PATH_KINDS)[number];

/** One path between two points of data/paths/osm-paths.json. */
export interface OsmPathsFileEdge {
  /** The points it joins (indexes into `nodes`). */
  readonly a: number;
  readonly b: number;
  /** Index into OSM_PATH_KINDS. */
  readonly k: number;
  /** Ascent and descent from a to b, in metres, from the elevation file (null where it has no heights). */
  readonly u: number | null;
  readonly d: number | null;
  /** The shape between a and b: millionths of a degree, each [lng, lat] the difference from the point before. */
  readonly c: readonly number[];
}

/** data/paths/osm-paths.json, written by scripts/paths/build.ts. */
export interface OsmPathsFile {
  readonly source: string;
  readonly source_url: string;
  readonly licence: string;
  readonly attribution: string;
  /** The OpenStreetMap data's date (Overpass "timestamp_osm_base"). */
  readonly osm_base: string;
  readonly built: string;
  readonly confidence: 'needs_check';
  /** The OpenStreetMap `highway` values kept. */
  readonly highways: readonly string[];
  readonly elevation: string;
  /** Every point as [lng, lat] in millionths of a degree, each the difference from the point before. */
  readonly nodes: readonly number[];
  readonly edges: readonly OsmPathsFileEdge[];
}

/** A segment of the network Go walks on: a recorded one, or one Mohamad did not record. */
export interface WalkEdge extends PackEdge {
  /** Not recorded in the field: an OpenStreetMap path, or a short straight link from a recorded point to one. */
  readonly origin?: 'osm' | 'link';
  readonly osm_kind?: OsmPathKind;
}

export interface WalkNetwork {
  readonly nodes: readonly PackNode[];
  readonly edges: readonly WalkEdge[];
}

const MICRO = 1e6;

function point(id: string, location: Position): PackNode {
  return { id, type: 'junction', name: null, notes: null, location, elevation_m: null, photo_media_id: null };
}

function segment(
  id: string,
  from: string,
  to: string,
  coordinates: Position[],
  fields: Pick<WalkEdge, 'ascent_m' | 'descent_m' | 'origin' | 'osm_kind'>,
): WalkEdge {
  return {
    id,
    from_node_id: from,
    to_node_id: to,
    geometry: { type: 'LineString', coordinates },
    length_m: lineLengthM(coordinates),
    steps_count: null,
    difficulty: null,
    shade: null,
    stroller_ok: null,
    notes: null,
    ...fields,
  };
}

/** The paths in the file as network points ("osm:<n>") and segments. */
export function decodeOsmPaths(file: OsmPathsFile): WalkNetwork {
  const nodes: PackNode[] = [];
  let lng = 0;
  let lat = 0;
  for (let i = 0; i + 1 < file.nodes.length; i += 2) {
    lng += file.nodes[i] as number;
    lat += file.nodes[i + 1] as number;
    nodes.push(point(`osm:${nodes.length}`, [lng / MICRO, lat / MICRO]));
  }
  const edges = file.edges.flatMap((e, i): WalkEdge[] => {
    const from = nodes[e.a];
    const to = nodes[e.b];
    if (!from || !to) return [];
    let x = Math.round(from.location[0] * MICRO);
    let y = Math.round(from.location[1] * MICRO);
    const coordinates: Position[] = [from.location];
    for (let j = 0; j + 1 < e.c.length; j += 2) {
      x += e.c[j] as number;
      y += e.c[j + 1] as number;
      coordinates.push([x / MICRO, y / MICRO]);
    }
    coordinates.push(to.location);
    return [
      segment(`osm:${i}`, from.id, to.id, coordinates, {
        ascent_m: e.u,
        descent_m: e.d,
        origin: 'osm',
        osm_kind: OSM_PATH_KINDS[e.k] ?? 'path',
      }),
    ];
  });
  return { nodes, edges };
}

/** How far a recorded point may be from an OpenStreetMap path and still be joined to it (to be tuned in the field). */
export const LINK_M = 25;
/** Closer than this to a path's end, the link goes to that end instead of cutting the path. */
const END_M = 3;

type Box = readonly [number, number, number, number];

function boxOf(coordinates: readonly Position[]): Box {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const [x, y] of coordinates) {
    w = Math.min(w, x);
    e = Math.max(e, x);
    s = Math.min(s, y);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}

const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * The recorded network and the OpenStreetMap paths as one: each recorded point within `linkM` of a path gets a short
 * straight link to the nearest point on it (the path is cut there). A link's climb is not counted (at most `linkM`,
 * like the part walked to the path from where the visitor stands). When a path is cut, its ascent and descent are
 * shared between the two parts by length.
 */
export function joinNetworks(
  recorded: { readonly nodes: readonly PackNode[]; readonly edges: readonly PackEdge[] },
  osm: WalkNetwork,
  linkM = LINK_M,
): WalkNetwork {
  if (osm.edges.length === 0) return recorded;
  const used = new Set(recorded.edges.flatMap((e) => [e.from_node_id, e.to_node_id]));
  const locations = new Map(osm.nodes.map((n) => [n.id, n.location]));
  const pieces = new Map<string, { edge: WalkEdge; box: Box }>(
    osm.edges.map((edge) => [edge.id, { edge, box: boxOf(edge.geometry.coordinates) }]),
  );
  const cuts: PackNode[] = [];
  const links: WalkEdge[] = [];
  for (const node of recorded.nodes) {
    if (!used.has(node.id)) continue;
    const [lng, lat] = node.location;
    const padLat = linkM / 111_000;
    const padLng = padLat / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
    let best: { edge: WalkEdge; near: NearestOnLine } | null = null;
    for (const { edge, box } of pieces.values()) {
      if (lng < box[0] - padLng || lng > box[2] + padLng || lat < box[1] - padLat || lat > box[3] + padLat) continue;
      const near = nearestOnLine(node.location, edge.geometry.coordinates);
      if (near.distanceM <= linkM && (!best || near.distanceM < best.near.distanceM)) best = { edge, near };
    }
    if (!best) continue;
    const { edge, near } = best;
    const total = edge.length_m ?? lineLengthM(edge.geometry.coordinates);
    let target: string;
    if (near.alongM <= END_M) target = edge.from_node_id;
    else if (total - near.alongM <= END_M) target = edge.to_node_id;
    else {
      const [first = [], second = []] = splitLine(edge.geometry.coordinates, [near.alongM]);
      const cut = point(`link:${cuts.length}`, near.point);
      cuts.push(cut);
      locations.set(cut.id, cut.location);
      first[first.length - 1] = cut.location;
      second[0] = cut.location;
      const share = total > 0 ? near.alongM / total : 0.5;
      const part = (value: number | null, of: number) => (value === null ? null : round1(value * of));
      pieces.delete(edge.id);
      for (const piece of [
        segment(`${edge.id}/1`, edge.from_node_id, cut.id, first, {
          ascent_m: part(edge.ascent_m, share),
          descent_m: part(edge.descent_m, share),
          origin: edge.origin,
          osm_kind: edge.osm_kind,
        }),
        segment(`${edge.id}/2`, cut.id, edge.to_node_id, second, {
          ascent_m: part(edge.ascent_m, 1 - share),
          descent_m: part(edge.descent_m, 1 - share),
          origin: edge.origin,
          osm_kind: edge.osm_kind,
        }),
      ]) {
        pieces.set(piece.id, { edge: piece, box: boxOf(piece.geometry.coordinates) });
      }
      target = cut.id;
    }
    const to = locations.get(target) as Position;
    links.push(
      segment(`link:${links.length}`, node.id, target, [node.location, to], {
        ascent_m: 0,
        descent_m: 0,
        origin: 'link',
      }),
    );
  }
  return {
    nodes: [...recorded.nodes, ...osm.nodes, ...cuts],
    edges: [...recorded.edges, ...[...pieces.values()].map((p) => p.edge), ...links],
  };
}
