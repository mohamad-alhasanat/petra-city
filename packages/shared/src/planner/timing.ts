// Time in a trip plan (Stage G1; Mohamad, 2026-12-11, Q290–Q299): every stop has a start and an end, in minutes from
// the day's midnight in Petra, and every walk its minutes, from the path's length and climb at the visitor's pace.
import type { Position } from '../geo.ts';
import type { Pace, TripPlannerSettings } from '../settings.ts';

/** "08:30" → 510. */
export const minutesOf = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** 510 → "08:30"; past midnight, the next day's clock (1470 → "00:30"). */
export function clockOf(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** A day's end: nothing is planned past midnight. */
export const MIDNIGHT = 24 * 60;

/** A walk between two points: its length, its climb (null when a segment has no recorded figure) and unchecked metres. */
export interface WalkEstimate {
  readonly length_m: number;
  readonly ascent_m: number | null;
  /** Metres on OpenStreetMap paths not checked in the field (shown as such, as in Go). */
  readonly unchecked_m: number;
}

/** The walk between two points on the path network, or null when no path joins them (the app's A*, Go's code). */
export type WalkFn = (from: Position, to: Position) => WalkEstimate | null;

/** A walk with its minutes, as a plan keeps it between two stops. */
export interface PlanLeg extends WalkEstimate {
  readonly minutes: number;
}

/** Rounded to the nearest 5 minutes (Q290). */
export const round5 = (minutes: number): number => Math.round(minutes / 5) * 5;

/**
 * About how long a walk takes (Q290, Q299): its length at the pace's minutes per km, plus the climb's minutes per 100 m,
 * rounded to the nearest 5 minutes and never under 5 for a real walk. An unknown climb counts as none (the leg shows its
 * climb only when it is known).
 */
export function walkMinutes(walk: WalkEstimate, pace: Pace, settings: TripPlannerSettings): number {
  if (walk.length_m <= 0) return 0;
  const flat = (walk.length_m / 1000) * settings.paces[pace].min_per_km;
  const climb = ((walk.ascent_m ?? 0) / 100) * settings.climb_min;
  return Math.max(5, round5(flat + climb));
}

/** A leg from a walk, with its minutes. */
export const legOf = (walk: WalkEstimate, pace: Pace, settings: TripPlannerSettings): PlanLeg => ({
  length_m: Math.round(walk.length_m),
  ascent_m: walk.ascent_m === null ? null : Math.round(walk.ascent_m),
  unchecked_m: Math.round(walk.unchecked_m),
  minutes: walkMinutes(walk, pace, settings),
});

/** No walk: the same point. */
export const NO_WALK: WalkEstimate = { length_m: 0, ascent_m: 0, unchecked_m: 0 };

/** The same point within a few metres (the stay and its check-in, a restaurant at the place before). */
export const samePoint = (a: Position, b: Position): boolean =>
  Math.abs(a[0] - b[0]) < 1e-5 && Math.abs(a[1] - b[1]) < 1e-5;
