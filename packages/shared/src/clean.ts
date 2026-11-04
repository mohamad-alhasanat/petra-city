// "Clean trail" (task 1.5a): finds GPS jumps and repeated points in a field recording. Nothing is ever added or moved:
// the editor only removes points, after seeing them, and can still drag or delete points by hand.
import type { Position } from './geo.ts';
import { distanceM } from './geo-math.ts';

export interface TrackPoint {
  readonly lng: number;
  readonly lat: number;
  /** Milliseconds since 1970, when the recording has times. */
  readonly time: number | null;
}

export interface CleanSettings {
  /** Faster than this between two kept points is a GPS jump (m/s). The editor can change it. */
  readonly maxSpeedMs: number;
  /** Without times: a point farther than this from the previous kept point is a jump (m). */
  readonly maxGapM: number;
  /** A point closer than this to the previous kept point repeats it (m). */
  readonly minSpacingM: number;
}

/** Starting values (settings of the tool, not facts about any trail). */
export const CLEAN_DEFAULTS: CleanSettings = { maxSpeedMs: 3, maxGapM: 100, minSpacingM: 1 };

export interface CleanResult {
  /** Indexes of points that jump. */
  readonly jumps: readonly number[];
  /** Indexes of points that repeat the previous one. */
  readonly repeats: readonly number[];
}

const position = (p: TrackPoint): Position => [p.lng, p.lat];

/** Which points to remove. The first point is always kept; each point is compared with the last point kept. */
export function findProblemPoints(
  points: readonly TrackPoint[],
  settings: CleanSettings = CLEAN_DEFAULTS,
): CleanResult {
  const jumps: number[] = [];
  const repeats: number[] = [];
  let last = points[0];
  for (let i = 1; i < points.length; i++) {
    const point = points[i] as TrackPoint;
    if (!last) break;
    const meters = distanceM(position(last), position(point));
    if (meters < settings.minSpacingM) {
      repeats.push(i);
      continue;
    }
    const seconds = last.time !== null && point.time !== null ? (point.time - last.time) / 1000 : null;
    const jump = seconds !== null && seconds > 0 ? meters / seconds > settings.maxSpeedMs : meters > settings.maxGapM;
    if (jump) {
      jumps.push(i);
      continue;
    }
    last = point;
  }
  return { jumps, repeats };
}

/** The points without the given indexes. */
export function withoutPoints<T>(points: readonly T[], remove: Iterable<number>): T[] {
  const drop = new Set(remove);
  return points.filter((_, i) => !drop.has(i));
}
