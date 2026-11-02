import type { AreaGeometry, LinearRing, Position } from './geo.ts';
import { isValidPosition } from './geo.ts';

/**
 * Tolerance, in degrees, for treating a point as lying exactly on an edge.
 * About 1 cm at Petra's latitude: anything on the boundary line counts as inside.
 */
const EDGE_EPSILON = 1e-7;

type RingRelation = 'inside' | 'outside' | 'edge';

function isOnSegment(point: Position, a: Position, b: Position): boolean {
  const [px, py] = point;
  const [ax, ay] = a;
  const [bx, by] = b;
  const cross = (px - ax) * (by - ay) - (py - ay) * (bx - ax);
  const length = Math.hypot(bx - ax, by - ay);
  if (length === 0) return Math.hypot(px - ax, py - ay) <= EDGE_EPSILON;
  if (Math.abs(cross) / length > EDGE_EPSILON) return false;
  return (
    px >= Math.min(ax, bx) - EDGE_EPSILON &&
    px <= Math.max(ax, bx) + EDGE_EPSILON &&
    py >= Math.min(ay, by) - EDGE_EPSILON &&
    py <= Math.max(ay, by) + EDGE_EPSILON
  );
}

/** Ray casting, with an explicit check for points on an edge. Ring orientation does not matter. */
function relationToRing(point: Position, ring: LinearRing): RingRelation {
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a === undefined || b === undefined) continue;
    if (isOnSegment(point, a, b)) return 'edge';
    const [ax, ay] = a;
    const [bx, by] = b;
    const crosses = ay > py !== by > py && px < ((bx - ax) * (py - ay)) / (by - ay) + ax;
    if (crosses) inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

function polygonContains(rings: readonly LinearRing[], point: Position): boolean {
  const [outer, ...holes] = rings;
  if (outer === undefined || relationToRing(point, outer) === 'outside') return false;
  // A point strictly inside a hole is outside the area; a point on a hole's edge is on the boundary, so inside.
  return holes.every((hole) => relationToRing(point, hole) !== 'inside');
}

/**
 * True when the position lies inside the area or on its boundary line.
 * Invalid positions are never inside.
 */
export function containsPosition(area: AreaGeometry, position: Position): boolean {
  if (!isValidPosition(position)) return false;
  const polygons = area.type === 'Polygon' ? [area.coordinates] : area.coordinates;
  return polygons.some((rings) => polygonContains(rings, position));
}

/** The positions that are outside the area (or invalid), in their original order. */
export function positionsOutside(area: AreaGeometry, positions: readonly Position[]): Position[] {
  return positions.filter((position) => !containsPosition(area, position));
}

/** True when every position is inside the area. An empty list is trivially inside. */
export function containsAllPositions(area: AreaGeometry, positions: readonly Position[]): boolean {
  return positionsOutside(area, positions).length === 0;
}

/** [minLng, minLat, maxLng, maxLat] of every ring in the area. */
export function boundingBox(area: AreaGeometry): [number, number, number, number] {
  const polygons = area.type === 'Polygon' ? [area.coordinates] : area.coordinates;
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const rings of polygons) {
    for (const ring of rings) {
      for (const [lng, lat] of ring) {
        minLng = Math.min(minLng, lng);
        minLat = Math.min(minLat, lat);
        maxLng = Math.max(maxLng, lng);
        maxLat = Math.max(maxLat, lat);
      }
    }
  }
  return [minLng, minLat, maxLng, maxLat];
}
