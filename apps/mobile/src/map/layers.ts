// What the district map shows (task 2.8, SCOPE.md → Map): landmarks, trails, services, food, accommodation and safe
// points, from the content on the phone only. Plain data, so it is tested without a phone.
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { PETRA_DISTRICT, containsPosition, isValidPosition } from '@petra-city/shared';
import type { PackEdge, PackNode, Position } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';
import { en } from '../content/text';

export const MAP_LAYERS = ['landmarks', 'trails', 'services', 'food', 'accommodation', 'safe'] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

export interface MapPoint {
  readonly layer: Exclude<MapLayer, 'trails'>;
  /** Which page it opens; safe points have none. */
  readonly kind: 'places' | 'amenities' | null;
  readonly id: string;
  readonly title: string;
  /** For safe points: the point's kind, when it has no name. */
  readonly type: string;
}

export interface MapLine {
  readonly layer: 'trails';
  readonly kind: 'trails';
  readonly id: string;
  readonly title: string;
  readonly closed: boolean;
}

export type MapPoints = FeatureCollection<Point, MapPoint>;
export type MapLines = FeatureCollection<LineString, MapLine>;

/** A place's layer: food and places to stay have their own; everything else is a landmark. */
function placeLayer(category: unknown): MapPoint['layer'] {
  return category === 'food' ? 'food' : category === 'accommodation' ? 'accommodation' : 'landmarks';
}

/** Where a record is: the content pack gives it as `location: [lng, lat]` (PackRecord), or null when it has none. */
function at(record: ContentRecord): Position | null {
  const position = record.location;
  // The content pack already refuses anything outside the district; the map checks again (CLAUDE.md → Scope).
  return isValidPosition(position) && containsPosition(PETRA_DISTRICT, position) ? position : null;
}

function point(position: Position, properties: MapPoint): Feature<Point, MapPoint> {
  return {
    type: 'Feature',
    id: `${properties.layer}:${properties.id}`,
    geometry: { type: 'Point', coordinates: [...position] },
    properties,
  };
}

export function mapPoints(input: {
  places: readonly ContentRecord[];
  services: readonly ContentRecord[];
  nodes: readonly PackNode[];
}): MapPoints {
  const features: Feature<Point, MapPoint>[] = [];
  for (const place of input.places) {
    const position = at(place);
    if (position) {
      const layer = placeLayer(place.category);
      features.push(point(position, { layer, kind: 'places', id: place.id, title: en(place.name), type: '' }));
    }
  }
  for (const service of input.services) {
    const position = at(service);
    if (position) {
      const title = en(service.name);
      features.push(point(position, { layer: 'services', kind: 'amenities', id: service.id, title, type: '' }));
    }
  }
  for (const node of input.nodes) {
    if (node.type !== 'safe_high_ground' || !containsPosition(PETRA_DISTRICT, node.location)) continue;
    const title = en(node.name);
    features.push(point(node.location, { layer: 'safe', kind: null, id: node.id, title, type: node.type }));
  }
  return { type: 'FeatureCollection', features };
}

/** Every trail's segments, from the shared path network; segments closed now are marked (drawn dashed in ember). */
export function mapLines(input: {
  trails: readonly ContentRecord[];
  edges: readonly PackEdge[];
  closedEdges: ReadonlySet<string>;
}): MapLines {
  const edges = new Map(input.edges.map((e) => [e.id, e]));
  const features: Feature<LineString, MapLine>[] = [];
  for (const trail of input.trails) {
    const segments = (trail.segments as { edge_id: string }[] | undefined) ?? [];
    for (const segment of segments) {
      const edge = edges.get(segment.edge_id);
      if (!edge) continue;
      features.push({
        type: 'Feature',
        id: `${trail.id}:${edge.id}`,
        geometry: { type: 'LineString', coordinates: edge.geometry.coordinates.map((p) => [...p]) },
        properties: {
          layer: 'trails',
          kind: 'trails',
          id: trail.id,
          title: en(trail.name),
          closed: input.closedEdges.has(edge.id),
        },
      });
    }
  }
  return { type: 'FeatureCollection', features };
}

/** [west, south, east, north] around everything given, or null when there is nothing. */
export function boundsOf(positions: Iterable<readonly number[]>): [number, number, number, number] | null {
  let box: [number, number, number, number] | null = null;
  for (const [lng, lat] of positions) {
    if (lng === undefined || lat === undefined) continue;
    box = box
      ? [Math.min(box[0], lng), Math.min(box[1], lat), Math.max(box[2], lng), Math.max(box[3], lat)]
      : [lng, lat, lng, lat];
  }
  return box;
}

/** All the positions on the map, for fitting the view. */
export function* positionsOf(points: MapPoints, lines: MapLines): Generator<readonly number[]> {
  for (const f of points.features) yield f.geometry.coordinates;
  for (const f of lines.features) yield* f.geometry.coordinates;
}
