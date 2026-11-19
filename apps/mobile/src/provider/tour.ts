// A tour's stops and trail in Provider Mode (Stage F3; canvas screens 2 and 3): a stop is written on its own screen
// and handed back to the tour's step, as is the trail chosen from Petra City's trails. Pure helpers for the list of
// stops, so they are tested without a phone.
import type { TourInput } from '@petra-city/shared';

export type StopDraft = TourInput['stops'][number];

/** A stop screen's result: the stop at `index` written (added at the end when new), or removed (`stop` null). */
interface StopResult {
  readonly index: number;
  readonly stop: StopDraft | null;
}

let stopResult: StopResult | null = null;
let trailResult: { readonly id: string | null } | null = null;

export function saveStop(index: number, stop: StopDraft | null) {
  stopResult = { index, stop };
}

/** The stop written or removed since the last call, once. */
export function takeStopResult(): StopResult | null {
  const result = stopResult;
  stopResult = null;
  return result;
}

export function pickTrail(id: string | null) {
  trailResult = { id };
}

/** The trail chosen (or "Not chosen") since the last call, once. */
export function takePickedTrail(): { readonly id: string | null } | null {
  const result = trailResult;
  trailResult = null;
  return result;
}

/** The stops with one written (a new one added at the end) or removed. */
export function withStop(stops: readonly StopDraft[], index: number, stop: StopDraft | null): StopDraft[] {
  if (stop === null) return stops.filter((_, i) => i !== index);
  if (index >= stops.length) return [...stops, stop];
  return stops.map((s, i) => (i === index ? stop : s));
}

/** The stops with one moved up (-1) or down (1); unchanged at either end. */
export function movedStop(stops: readonly StopDraft[], index: number, by: -1 | 1): StopDraft[] {
  const to = index + by;
  if (to < 0 || to >= stops.length || index < 0 || index >= stops.length) return [...stops];
  const next = [...stops];
  const [stop] = next.splice(index, 1);
  if (stop) next.splice(to, 0, stop);
  return next;
}

/** A spot kept to 6 decimals (about 10 cm), as the dashboard keeps them: the map's centre carries tiny errors. */
export const roundSpot = (spot: readonly [number, number]): [number, number] => [
  Math.round(spot[0] * 1e6) / 1e6,
  Math.round(spot[1] * 1e6) / 1e6,
];

/** Whole minutes typed for a stop, or null when none; NaN marks words that are not a whole number. */
export function stopMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}
