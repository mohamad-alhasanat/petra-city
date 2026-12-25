// Seats on a driver's shared departures, as the visitor books them (Stage H3; Mohamad, 2026-12-21 to 2026-12-24,
// Q306, Q312, Q323, Q325, Q334, Q338; his notes of 2026-12-23 on luggage; design approved 2026-12-24, All designs →
// Transportation, board 17, Seats): which departures a route has (from the content pack, offline), each one's seat
// icons, the bags the party's seats may bring while the departure has bags left, and whether it runs. The API checks the
// same rules again (shared seatProblems). Pure, so it is tested without a phone.
import { departureOpen } from '@petra-city/shared';
import type { DepartureView, PackDeparture } from '@petra-city/shared';
import type { ContentRecord } from '../content/db';

/** A route's departures in the content pack that take seats now, soonest first (design board 16: "No departures"). */
export function packDeparturesOf(record: ContentRecord | null | undefined, routeId: string, at: Date): PackDeparture[] {
  const all = (record?.departures ?? []) as readonly PackDeparture[];
  return all
    .filter((d) => d.route_id === routeId && departureOpen(d, at))
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
}

/** Seats still free on a departure. */
export const freeSeats = (d: Pick<DepartureView, 'seats' | 'booked'>): number =>
  Math.max(0, d.seats - Math.min(d.booked, d.seats));

/** Each seat as the design draws it: booked by others, the party's own (highlighted), or free. */
export type SeatIcon = 'booked' | 'mine' | 'free';

export function seatIcons(d: Pick<DepartureView, 'seats' | 'booked'>, mine: number): SeatIcon[] {
  const booked = Math.min(d.booked, d.seats);
  const yours = Math.max(0, Math.min(mine, d.seats - booked));
  return Array.from({ length: d.seats }, (_, i) => (i < booked ? 'booked' : i < booked + yours ? 'mine' : 'free'));
}

/** The most bags these seats may bring: each seat's allowance, while the departure has bags left (Q325 A). */
export function seatBagCaps(
  d: Pick<DepartureView, 'allowance' | 'large_left' | 'small_left'>,
  seats: number,
): { readonly large: number; readonly small: number } {
  return {
    large: Math.min(d.allowance.large * seats, d.large_left),
    small: Math.min(d.allowance.small * seats, d.small_left),
  };
}

/**
 * Why a party can't bring more of one kind of bag (design board 17): the departure has run out of that space, or the
 * seats' allowance is reached (then an extra seat for luggage brings more, while seats are free).
 */
export type BagCap =
  | { readonly kind: 'none_left' }
  | { readonly kind: 'only_left'; readonly left: number }
  | { readonly kind: 'allowance'; readonly cap: number; readonly extraSeat: boolean };

export function bagCapReason(
  d: Pick<DepartureView, 'seats' | 'booked' | 'allowance' | 'large_left' | 'small_left'>,
  size: 'large' | 'small',
  seats: number,
): BagCap {
  const per = size === 'large' ? d.allowance.large : d.allowance.small;
  const left = size === 'large' ? d.large_left : d.small_left;
  if (left < per * seats) return left === 0 ? { kind: 'none_left' } : { kind: 'only_left', left };
  return { kind: 'allowance', cap: per * seats, extraSeat: seats < freeSeats(d) };
}

/** Whether a departure runs already, runs with the party's seats, or needs more passengers by its deadline. */
export type SeatRule =
  | { readonly kind: 'runs'; readonly min: number }
  | { readonly kind: 'reaches'; readonly min: number }
  | { readonly kind: 'needs'; readonly min: number; readonly count: number; readonly deadline: string };

export function seatRule(
  d: Pick<DepartureView, 'status' | 'booked' | 'min_passengers' | 'decides_at'>,
  mine: number,
): SeatRule {
  const min = d.min_passengers;
  if (d.status === 'runs' || d.booked >= min) return { kind: 'runs', min };
  if (d.booked + mine >= min) return { kind: 'reaches', min };
  return { kind: 'needs', min, count: d.booked + mine, deadline: d.decides_at };
}

/** The party's seats kept within a departure: at least one passenger, and the seats for luggage on what is left. */
export function fitSeats(
  d: Pick<DepartureView, 'seats' | 'booked'>,
  passengers: number,
  luggageSeats: number,
): { readonly passengers: number; readonly luggageSeats: number } {
  const free = freeSeats(d);
  const p = Math.max(1, Math.min(passengers, Math.max(1, free)));
  return { passengers: p, luggageSeats: Math.max(0, Math.min(luggageSeats, free - p)) };
}
