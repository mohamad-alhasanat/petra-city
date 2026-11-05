// Following a route (task 3.3): where the visitor is along it, whether they have left it, and when they have arrived.
// The distances below are starting values, to be tuned in the Gate 3 field test (docs/PHASES.md).
import type { Position } from './geo.ts';
import { distanceM, interpolate, lineLengthM, nearestOnSegment } from './geo-math.ts';
import type { Instruction } from './directions.ts';

/** Within this distance of the route (or within the fix's own accuracy), the visitor is shown on it. */
export const SNAP_M = 25;
/** Farther than this from the route, beyond the fix's accuracy, for OFF_ROUTE_FIXES fixes in a row: off the route. */
export const OFF_ROUTE_M = 40;
export const OFF_ROUTE_FIXES = 3;
/** This close to the end of the route: arrived. */
export const ARRIVE_M = 20;
/** A match is searched this far back and ahead of the last one first, so a route that passes near itself does not jump. */
const BACK_M = 60;
const AHEAD_M = 250;

export interface Fix {
  readonly position: Position;
  /** The fix's accuracy radius in metres, when the phone gives one. */
  readonly accuracyM: number | null;
}

export interface Match {
  /** Metres along the route. */
  readonly alongM: number;
  /** The nearest point on the route. */
  readonly point: Position;
  /** From the fix to that point. */
  readonly offM: number;
}

/** The point of the route nearest to a position, preferring the stretch around the last match when there is one. */
export function matchOnRoute(line: readonly Position[], position: Position, lastAlongM: number | null = null): Match {
  const search = (from: number, to: number): Match | null => {
    let best: Match | null = null;
    let along = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i] as Position;
      const b = line[i + 1] as Position;
      const length = distanceM(a, b);
      if (along + length >= from && along <= to) {
        const near = nearestOnSegment(position, a, b);
        if (!best || near.distanceM < best.offM)
          best = { alongM: along + near.t * length, point: near.point, offM: near.distanceM };
      }
      along += length;
    }
    return best;
  };
  const only = line[0] ?? position;
  const global = search(0, Number.POSITIVE_INFINITY) ?? { alongM: 0, point: only, offM: distanceM(position, only) };
  if (lastAlongM === null) return global;
  const local = search(lastAlongM - BACK_M, lastAlongM + AHEAD_M);
  // The local match wins unless it is clearly worse (the visitor really is somewhere else on the route).
  return local && local.offM <= global.offM + SNAP_M ? local : global;
}

export interface FollowState {
  readonly status: 'on_route' | 'off_route' | 'arrived';
  readonly alongM: number | null;
  /** Where to show the visitor: on the route when close enough, else where the phone says. */
  readonly shown: Position | null;
  readonly offM: number | null;
  /** Fixes in a row far from the route. */
  readonly farFixes: number;
}

export const START_FOLLOWING: FollowState = { status: 'on_route', alongM: null, shown: null, offM: null, farFixes: 0 };

/** The next state after a position fix. Arrival is final; leaving the route needs several far fixes in a row. */
export function follow(state: FollowState, line: readonly Position[], fix: Fix): FollowState {
  if (state.status === 'arrived' || line.length < 2) return state;
  const match = matchOnRoute(line, fix.position, state.alongM);
  const tolerance = Math.max(SNAP_M, fix.accuracyM ?? 0);
  const close = match.offM <= tolerance;
  const far = match.offM > Math.max(OFF_ROUTE_M, fix.accuracyM ?? 0);
  const farFixes = far ? state.farFixes + 1 : 0;
  const total = lineLengthM(line);
  if (close && total - match.alongM <= ARRIVE_M) {
    return { status: 'arrived', alongM: total, shown: line.at(-1) as Position, offM: match.offM, farFixes: 0 };
  }
  return {
    status: farFixes >= OFF_ROUTE_FIXES ? 'off_route' : 'on_route',
    // While far away, progress is not moved: the visitor is not on the route.
    alongM: far ? state.alongM : match.alongM,
    shown: close ? match.point : fix.position,
    offM: match.offM,
    farFixes,
  };
}

/** The next instruction ahead of the visitor, and how far it is. */
export function nextInstruction(
  steps: readonly Instruction[],
  alongM: number,
): { readonly step: Instruction; readonly inM: number } | null {
  const step = steps.find((s) => s.kind !== 'start' && s.atM > alongM + 3);
  return step ? { step, inM: step.atM - alongM } : null;
}

/** A position part of the way along a line (for tests and the simulated walk). */
export function positionAlong(line: readonly Position[], m: number): Position {
  let travelled = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i] as Position;
    const b = line[i + 1] as Position;
    const length = distanceM(a, b);
    if (travelled + length >= m) return interpolate(a, b, length === 0 ? 0 : (m - travelled) / length);
    travelled += length;
  }
  return line.at(-1) ?? [0, 0];
}
