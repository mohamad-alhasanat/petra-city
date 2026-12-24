// A driver's meeting and drop-off points lie in Jordan (Stage H; Mohamad, 2026-12-21/23, Q303, Q327): anywhere in the
// country, never outside it. Jordan's outline (jordan.ts, from OpenStreetMap) is simplified to about 50 m, so a point up
// to 100 m past the line still counts: a meeting point at a border crossing or on the Aqaba shore is never refused.
import { boundingBox, containsPosition } from './boundary.ts';
import type { Position } from './geo.ts';
import { isValidPosition } from './geo.ts';
import { nearestOnLine } from './geo-math.ts';
import { JORDAN } from './jordan.ts';

/** How far past Jordan's simplified line a point may lie and still count as in Jordan, in meters. */
export const JORDAN_EDGE_M = 100;

/** [west, south, east, north] of Jordan: where the street map of Jordan and the point picker can go. */
export const JORDAN_BOUNDS: readonly [number, number, number, number] = boundingBox(JORDAN);

/** About 0.01° (a kilometer) around the outline: anything farther is outside without measuring. */
const MARGIN = 0.01;

/** True when the position is in Jordan, or within JORDAN_EDGE_M of its line. Invalid positions never are. */
export function inJordan(position: Position): boolean {
  if (!isValidPosition(position)) return false;
  const [west, south, east, north] = JORDAN_BOUNDS;
  const [lng, lat] = position;
  if (lng < west - MARGIN || lng > east + MARGIN || lat < south - MARGIN || lat > north + MARGIN) return false;
  if (containsPosition(JORDAN, position)) return true;
  const polygons = JORDAN.type === 'Polygon' ? [JORDAN.coordinates] : JORDAN.coordinates;
  return polygons.some((rings) => rings.some((ring) => nearestOnLine(position, ring).distanceM <= JORDAN_EDGE_M));
}
