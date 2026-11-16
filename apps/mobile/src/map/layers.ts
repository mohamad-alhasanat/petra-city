// What the district map shows (task 2.8; pins and filters, Mohamad 2026-11-06), from the content on the phone only:
// pins for places, experiences and events, services, trail viewpoints and safe high ground (on trails, and marked on the
// dashboard's Safe points page, Q139), and the trails. The six
// filter pills choose the pins by category (src/content/categories.ts); the Layers button switches trails and safe
// points. Plain data, so it is tested without a phone.
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { PETRA_DISTRICT, TOUR_GUIDE_KIND, containsPosition, isValidPosition } from '@petra-city/shared';
import type { PackEdge, PackNode, Position } from '@petra-city/shared';
import { categoryOf, mapFilterOf } from '../content/categories';
import type { Category, MapFilter } from '../content/categories';
import type { ContentRecord } from '../content/db';
import { en } from '../content/text';
import { placeGlyph, serviceGlyph } from './pins';
import type { PinGlyph } from './pins';

/** What the Layers button switches on and off (safe points stay unless switched off: Q22). */
export const MAP_OVERLAYS = ['trails', 'safe'] as const;
export type MapOverlay = (typeof MAP_OVERLAYS)[number];

/** How a pin is drawn: a sand pin, a smaller grey one for services, or an ember one for safe high ground. */
export type PinLook = 'place' | 'service' | 'safe';

export interface MapPoint {
  /** Unique on the map. */
  readonly key: string;
  /** The page it opens; null for points of the path network; a safe point (Q139) opens no page. */
  readonly kind: 'places' | 'amenities' | 'activities' | 'events' | 'safe_points' | null;
  readonly id: string;
  readonly title: string;
  /** Points of the path network: their type (viewpoint or safe_high_ground); '' otherwise. */
  readonly type: string;
  readonly category: Category | null;
  /** The pill that shows it; null: shown only when no pill is chosen (villages), or by the Layers button (safe). */
  readonly filter: MapFilter | null;
  readonly glyph: PinGlyph;
  readonly look: PinLook;
  /** A trail viewpoint: the trail it is on, which its card opens. */
  readonly trailId: string | null;
}

export interface MapLine {
  readonly key: string;
  readonly kind: 'trails';
  readonly id: string;
  readonly title: string;
  readonly closed: boolean;
}

export type MapPoints = FeatureCollection<Point, MapPoint>;
export type MapLines = FeatureCollection<LineString, MapLine>;

/** A position inside the district, or null (the content pack already refuses the rest; the map checks again). */
function inside(position: unknown): Position | null {
  return isValidPosition(position) && containsPosition(PETRA_DISTRICT, position) ? position : null;
}

function point(position: Position, properties: MapPoint): Feature<Point, MapPoint> {
  return { type: 'Feature', id: properties.key, geometry: { type: 'Point', coordinates: [...position] }, properties };
}

/** The first trail that passes each point of the path network. */
function trailOfNode(trails: readonly ContentRecord[], edges: readonly PackEdge[]): Map<string, string> {
  const byId = new Map(edges.map((e) => [e.id, e]));
  const result = new Map<string, string>();
  for (const trail of trails) {
    for (const segment of (trail.segments as { edge_id: string }[] | undefined) ?? []) {
      const edge = byId.get(segment.edge_id);
      if (!edge) continue;
      if (!result.has(edge.from_node_id)) result.set(edge.from_node_id, trail.id);
      if (!result.has(edge.to_node_id)) result.set(edge.to_node_id, trail.id);
    }
  }
  return result;
}

export function mapPoints(input: {
  places: readonly ContentRecord[];
  services: readonly ContentRecord[];
  activities?: readonly ContentRecord[];
  events?: readonly ContentRecord[];
  nodes: readonly PackNode[];
  trails?: readonly ContentRecord[];
  edges?: readonly PackEdge[];
  /** Safe points marked on the dashboard's Safe points page (Q139). */
  safePoints?: readonly ContentRecord[];
}): MapPoints {
  const features: Feature<Point, MapPoint>[] = [];
  const placeAt = new Map(input.places.map((p) => [p.id, inside(p.location)]));

  for (const place of input.places) {
    const position = inside(place.location);
    if (!position) continue;
    const category = categoryOf('places', place);
    features.push(
      point(position, {
        key: `places:${place.id}`,
        kind: 'places',
        id: place.id,
        title: en(place.name),
        type: '',
        category,
        filter: mapFilterOf(category),
        glyph: placeGlyph(place.category),
        look: category === 'services' ? 'service' : 'place',
        trailId: null,
      }),
    );
  }
  // Experiences and events: where they are, or at the place they are linked to.
  for (const [kind, records] of [
    ['activities', input.activities ?? []],
    ['events', input.events ?? []],
  ] as const) {
    for (const record of records) {
      const position = inside(record.location) ?? placeAt.get(String(record.place_id)) ?? null;
      if (!position) continue;
      // A tour guide's tour (Q82) has its own pill and pin.
      const guided = kind === 'activities' && record.kind === TOUR_GUIDE_KIND;
      features.push(
        point(position, {
          key: `${kind}:${record.id}`,
          kind,
          id: record.id,
          title: en(record.title),
          type: '',
          category: guided ? 'tour_guides' : 'things_to_do',
          filter: guided ? 'tour_guides' : 'things_to_do',
          glyph: kind === 'events' ? 'event' : guided ? 'guide' : 'experience',
          look: 'place',
          trailId: null,
        }),
      );
    }
  }
  for (const service of input.services) {
    const position = inside(service.location);
    if (!position) continue;
    const category = categoryOf('amenities', service);
    features.push(
      point(position, {
        key: `amenities:${service.id}`,
        kind: 'amenities',
        id: service.id,
        title: en(service.name),
        type: '',
        category,
        filter: mapFilterOf(category),
        glyph: serviceGlyph(service.type),
        look: 'service',
        trailId: null,
      }),
    );
  }
  // From the path network: viewpoints (Q68, under the Viewpoints pill) and safe high ground (the Layers button).
  const trailOf = trailOfNode(input.trails ?? [], input.edges ?? []);
  for (const node of input.nodes) {
    if (node.type !== 'safe_high_ground' && node.type !== 'viewpoint') continue;
    const position = inside(node.location);
    if (!position) continue;
    const viewpoint = node.type === 'viewpoint';
    features.push(
      point(position, {
        key: `nodes:${node.id}`,
        kind: null,
        id: node.id,
        title: en(node.name),
        type: node.type,
        category: viewpoint ? 'viewpoints' : null,
        filter: viewpoint ? 'viewpoints' : null,
        glyph: viewpoint ? 'viewpoint' : 'safe',
        look: viewpoint ? 'place' : 'safe',
        trailId: viewpoint ? (trailOf.get(node.id) ?? null) : null,
      }),
    );
  }
  // Safe points marked on the dashboard's Safe points page (Q139): with the trails' ones, under the Layers button.
  for (const safe of input.safePoints ?? []) {
    const position = inside(safe.location);
    if (!position) continue;
    features.push(
      point(position, {
        key: `safe_points:${safe.id}`,
        kind: 'safe_points',
        id: safe.id,
        title: en(safe.name),
        type: 'safe_high_ground',
        category: null,
        filter: null,
        glyph: 'safe',
        look: 'safe',
        trailId: null,
      }),
    );
  }
  return { type: 'FeatureCollection', features };
}

/**
 * The pins to show: with no pill chosen, all of them; with a pill, only its own. Safe points follow the Layers button
 * whatever the pill.
 */
export function shownPoints(points: MapPoints, filter: MapFilter | null, overlays: ReadonlySet<MapOverlay>): MapPoints {
  return {
    ...points,
    features: points.features.filter(({ properties: p }) =>
      p.look === 'safe' ? overlays.has('safe') : filter === null || p.filter === filter,
    ),
  };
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
          key: `trails:${trail.id}`,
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
