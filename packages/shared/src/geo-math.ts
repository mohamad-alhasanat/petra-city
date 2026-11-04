// Distances and positions on lines, in meters. WGS84 [lng, lat]. Over a district a few dozen kilometers wide, a local
// flat projection around each spot is accurate to well under a meter, which is far below GPS accuracy.
import type { Position } from './geo.ts';

/** Mean Earth radius (IUGG), meters. */
export const EARTH_RADIUS_M = 6371008.8;
const RAD = Math.PI / 180;

/** Great-circle distance between two positions, in meters (haversine). */
export function distanceM(a: Position, b: Position): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Length of a line, in meters. */
export function lineLengthM(coordinates: readonly Position[]): number {
  let total = 0;
  for (let i = 1; i < coordinates.length; i++)
    total += distanceM(coordinates[i - 1] as Position, coordinates[i] as Position);
  return total;
}

/** Meters east and north of an origin (local flat projection). */
function toXY(p: Position, origin: Position): [number, number] {
  return [
    (p[0] - origin[0]) * RAD * EARTH_RADIUS_M * Math.cos(origin[1] * RAD),
    (p[1] - origin[1]) * RAD * EARTH_RADIUS_M,
  ];
}

function fromXY(xy: readonly [number, number], origin: Position): Position {
  return [
    origin[0] + xy[0] / (RAD * EARTH_RADIUS_M * Math.cos(origin[1] * RAD)),
    origin[1] + xy[1] / (RAD * EARTH_RADIUS_M),
  ];
}

/** The position a fraction t (0..1) of the way from a to b. */
export function interpolate(a: Position, b: Position, t: number): Position {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export interface NearestOnSegment {
  /** 0 at a, 1 at b. */
  readonly t: number;
  readonly point: Position;
  readonly distanceM: number;
}

/** The point of segment a–b nearest to p. */
export function nearestOnSegment(p: Position, a: Position, b: Position): NearestOnSegment {
  const [bx, by] = toXY(b, a);
  const [px, py] = toXY(p, a);
  const lengthSq = bx * bx + by * by;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / lengthSq));
  const point = interpolate(a, b, t);
  return { t, point, distanceM: distanceM(p, point) };
}

export interface NearestOnLine extends NearestOnSegment {
  /** The segment (from vertex `index` to `index + 1`). */
  readonly index: number;
  /** Meters from the line's start to the point. */
  readonly alongM: number;
}

/** The point of a line nearest to p. */
export function nearestOnLine(p: Position, coordinates: readonly Position[]): NearestOnLine {
  let best: NearestOnLine | null = null;
  let along = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const a = coordinates[i] as Position;
    const b = coordinates[i + 1] as Position;
    const near = nearestOnSegment(p, a, b);
    const length = distanceM(a, b);
    if (!best || near.distanceM < best.distanceM) best = { ...near, index: i, alongM: along + near.t * length };
    along += length;
  }
  if (!best) {
    const only = coordinates[0] ?? p;
    return { t: 0, point: only, distanceM: distanceM(p, only), index: 0, alongM: 0 };
  }
  return best;
}

/** Where segments a–b and c–d cross, or null. */
export function segmentIntersection(a: Position, b: Position, c: Position, d: Position): Position | null {
  const [bx, by] = toXY(b, a);
  const [cx, cy] = toXY(c, a);
  const [dx, dy] = toXY(d, a);
  const ex = dx - cx;
  const ey = dy - cy;
  const denominator = bx * ey - by * ex;
  if (denominator === 0) return null; // parallel
  const t = (cx * ey - cy * ex) / denominator;
  const u = (cx * by - cy * bx) / denominator;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return fromXY([bx * t, by * t], a);
}

/** The position `alongM` meters from the start of a line (clamped to its ends). */
export function pointAlong(coordinates: readonly Position[], alongM: number): Position {
  let travelled = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const a = coordinates[i] as Position;
    const b = coordinates[i + 1] as Position;
    const length = distanceM(a, b);
    if (travelled + length >= alongM) return interpolate(a, b, length === 0 ? 0 : (alongM - travelled) / length);
    travelled += length;
  }
  return coordinates.at(-1) ?? [0, 0];
}

/** Cuts a line at the given distances from its start (sorted, inside the line) into consecutive pieces. */
export function splitLine(coordinates: readonly Position[], cutsM: readonly number[]): Position[][] {
  const pieces: Position[][] = [];
  let current: Position[] = [coordinates[0] as Position];
  let travelled = 0;
  let cut = 0;
  for (let i = 0; i < coordinates.length - 1; i++) {
    const a = coordinates[i] as Position;
    const b = coordinates[i + 1] as Position;
    const length = distanceM(a, b);
    while (cut < cutsM.length && (cutsM[cut] as number) <= travelled + length) {
      const at = interpolate(a, b, length === 0 ? 0 : ((cutsM[cut] as number) - travelled) / length);
      current.push(at);
      pieces.push(current);
      current = [at];
      cut++;
    }
    current.push(b);
    travelled += length;
  }
  pieces.push(current);
  return pieces;
}
