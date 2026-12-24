// A route's meeting or drop-off point, set on its own screen (app/provider/point.tsx, Stage H, design board 2): what
// the screen opens with, and the point handed back to the routes step, as the pin screen does (src/account/pin.ts).
import type { Position } from '@petra-city/shared';
import type { PointDraft } from './rides';

/** A route's start (A, where the car waits) or its end (B, where visitors leave the car). */
export type PointEnd = 'meeting' | 'dropoff';

export interface PointOpening {
  /** The route being written (its id). */
  readonly route: string;
  readonly end: PointEnd;
  /** The point so far, or null for a new one. */
  readonly point: PointDraft | null;
  /** "Queen Alia Airport → Petra", or empty while the route's ends are not typed. */
  readonly label: string;
  /** The listing is in the app: a moved point is for new bookings only (his 1A, 2026-12-24). */
  readonly live: boolean;
  /** The route's other point's pin, if it has one: the map opens around it while this point has none. */
  readonly near: Position | null;
}

let opening: PointOpening | null = null;
let result: { readonly route: string; readonly end: PointEnd; readonly point: PointDraft } | null = null;

/** Before opening the point screen. */
export function openPoint(value: PointOpening) {
  opening = value;
  result = null;
}

/** What the point screen shows; null when it was opened some other way. */
export const pointOpening = (): PointOpening | null => opening;

/** "Save this point". */
export function givePoint(route: string, end: PointEnd, point: PointDraft) {
  result = { route, end, point };
}

/** The point saved for this route since the last call, once; null when none was. */
export function takePointResult(route: string): { readonly end: PointEnd; readonly point: PointDraft } | null {
  if (!result || result.route !== route) return null;
  const { end, point } = result;
  result = null;
  return { end, point };
}
