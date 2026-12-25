// The new Driver's shared departures (Stage H3; Mohamad, 2026-12-21 to 2026-12-24, Q306, Q312, Q314, Q323, Q324,
// Q332; design approved 2026-12-24, All designs → Transportation, boards 8, 10, 15 and 16), as the database holds
// them: when they keep the car, the seats and bags their bookings hold, how they are shown, and what saving the
// listing may not change while they are coming (the plan's failure cases). The routes are in
// providers/departures.ts (the driver's) and routes.ts (visitors' seats, and each deadline, checked every minute).
import type { Knex } from 'knex';
import { HOLDS_PLACES, seatAllowance, seatRouteReady, transportOf } from '@petra-city/shared';
import type {
  DepartureLoad,
  DepartureView,
  FieldProblem,
  KeptWindow,
  PackDeparture,
  PackDepartures,
  TransportAnswers,
  TransportDeparture,
} from '@petra-city/shared';
import { fromRow, parseJson } from '../content/rows.ts';
import { fromDbTime, toDbTime } from '../time.ts';

type Row = Record<string, unknown>;

/** Departures that keep the car: open for seats, or running. A cancelled one frees it. */
export const KEEPS_CAR = ['scheduled', 'runs'] as const;
/** A booking's seats that are paid: a departure runs with these (a seat for luggage counts, 2026-12-23). */
const PAID_STATUSES = ['waiting', 'confirmed', 'checked_in'];

export const readDeparture = (row: Row): TransportDeparture => fromRow<TransportDeparture>('transport_departures', row);

/**
 * The windows in which a listing's departures keep its one car (twice the route's time, Q324), overlapping [from, to),
 * whether or not anyone has booked them; `except` leaves one out.
 */
export async function departureWindows(
  db: Knex,
  listingId: string,
  from: Date,
  to: Date,
  except: string | null = null,
): Promise<KeptWindow[]> {
  const query = db('transport_departures')
    .where({ listing_id: listingId })
    .whereIn('status', [...KEEPS_CAR])
    .andWhere('starts_at', '<', toDbTime(to))
    .andWhere('ends_at', '>', toDbTime(from));
  if (except) query.whereNot({ id: except });
  const rows = (await query.select('starts_at', 'ends_at')) as { starts_at: unknown; ends_at: unknown }[];
  return rows.map((r) => ({
    start: Date.parse(fromDbTime(String(r.starts_at))),
    end: Date.parse(fromDbTime(String(r.ends_at))),
  }));
}

/** The seats and bags a departure's bookings hold (being paid for, confirmed or checked in), and its seats paid. */
export interface HeldSeats {
  readonly booked: number;
  readonly paid: number;
  readonly large: number;
  readonly small: number;
}
export const NO_SEATS_HELD: HeldSeats = { booked: 0, paid: 0, large: 0, small: 0 };

/** Each departure's held seats and bags, by id (none held: missing). */
export async function heldSeats(db: Knex, ids: readonly string[]): Promise<Map<string, HeldSeats>> {
  const held = new Map<string, HeldSeats>();
  if (ids.length === 0) return held;
  const rows = (await db('bookings')
    .whereIn('departure_id', [...ids])
    .whereIn('status', HOLDS_PLACES)
    .select('departure_id', 'status', 'places_used', 'trip')) as Row[];
  for (const r of rows) {
    const id = String(r.departure_id);
    const ride = (parseJson(r.trip) as { ride?: { large_bags?: number; small_bags?: number } } | null)?.ride;
    const seats = Number(r.places_used ?? 0);
    const before = held.get(id) ?? NO_SEATS_HELD;
    held.set(id, {
      booked: before.booked + seats,
      paid: before.paid + (PAID_STATUSES.includes(String(r.status)) ? seats : 0),
      large: before.large + (ride?.large_bags ?? 0),
      small: before.small + (ride?.small_bags ?? 0),
    });
  }
  return held;
}

/** A departure's load: the car's seats (its passengers, Q334 A) and bags, with those its bookings hold. */
export const loadOf = (answers: TransportAnswers, held: HeldSeats): DepartureLoad => ({
  seats: answers.passengers ?? 0,
  large_bags: answers.large_bags ?? 0,
  small_bags: answers.small_bags ?? 0,
  booked: held.booked,
  paid: held.paid,
  large_booked: held.large,
  small_booked: held.small,
});

/** A departure as the driver and visitors see it, with the seats and bags left now. */
export function departureView(d: TransportDeparture, answers: TransportAnswers, held: HeldSeats): DepartureView {
  const load = loadOf(answers, held);
  return {
    id: d.id,
    route_id: d.route_id,
    day: d.day,
    start_time: d.start_time,
    starts_at: d.starts_at,
    ends_at: d.ends_at,
    min_passengers: d.min_passengers,
    decide_hours: d.decide_hours,
    decides_at: d.decides_at,
    status: d.status,
    cancelled_by: d.cancelled_by,
    seats: load.seats,
    booked: load.booked,
    paid: load.paid,
    large_booked: load.large_booked,
    small_booked: load.small_booked,
    large_left: Math.max(0, load.large_bags - load.large_booked),
    small_left: Math.max(0, load.small_bags - load.small_booked),
    allowance: seatAllowance(answers),
  };
}

/** The departures' views, with their seats held read in one query. */
export async function departureViews(
  db: Knex,
  departures: readonly TransportDeparture[],
  answers: TransportAnswers,
): Promise<DepartureView[]> {
  const held = await heldSeats(
    db,
    departures.map((d) => d.id),
  );
  return departures.map((d) => departureView(d, answers, held.get(d.id) ?? NO_SEATS_HELD));
}

/** A listing's car as visitors book it: its published copy's answers, else (not live yet) its saved ones. */
export function carAnswersOf(row: Row): TransportAnswers | null {
  const published = row.published_data ? (parseJson(row.published_data) as Row) : null;
  return transportOf(published ?? { details: parseJson(row.details) });
}

/** A listing's departures that have not left yet and still keep the car, soonest first. */
export async function comingDepartures(db: Knex, listingId: string, at: Date): Promise<TransportDeparture[]> {
  const rows = (await db('transport_departures')
    .where({ listing_id: listingId })
    .whereIn('status', [...KEEPS_CAR])
    .andWhere('starts_at', '>', toDbTime(at))
    .orderBy('starts_at')
    .select('*')) as Row[];
  return rows.map(readDeparture);
}

/**
 * What a listing's saved answers may not change while departures are coming (the plan's failure cases): shared rides
 * stay offered, each departure's route stays one visitors book seats on, and the car takes at least the seats and the
 * bags its fullest departure holds. Each problem is at the answers' field (`transport` from the app, `details.transport`
 * from the dashboard); the driver cancels those departures first.
 */
export async function departureSaveProblems(
  db: Knex,
  listingId: string,
  answers: TransportAnswers | null,
  at: Date,
  field: string,
): Promise<FieldProblem[]> {
  const coming = await comingDepartures(db, listingId, at);
  if (coming.length === 0) return [];
  const problems: FieldProblem[] = [];
  if (!answers || answers.shared_rides !== true) {
    return [{ field: `${field}.shared_rides`, message: 'departures_coming' }];
  }
  const routes = new Map((answers.routes ?? []).map((r) => [r.id, r]));
  const takesSeats = (id: string) => {
    const route = routes.get(id);
    return route !== undefined && seatRouteReady(answers, route);
  };
  if (coming.some((d) => !takesSeats(d.route_id))) {
    problems.push({ field: `${field}.routes`, message: 'route_has_departures' });
  }
  const held = [
    ...(
      await heldSeats(
        db,
        coming.map((d) => d.id),
      )
    ).values(),
  ];
  const most = (pick: (h: HeldSeats) => number) => Math.max(0, ...held.map(pick));
  if ((answers.passengers ?? 0) < most((h) => h.booked)) {
    problems.push({ field: `${field}.passengers`, message: 'seats_booked' });
  }
  if ((answers.large_bags ?? 0) < most((h) => h.large)) {
    problems.push({ field: `${field}.large_bags`, message: 'bags_booked' });
  }
  if ((answers.small_bags ?? 0) < most((h) => h.small)) {
    problems.push({ field: `${field}.small_bags`, message: 'bags_booked' });
  }
  return problems;
}

/**
 * The content pack's departures (Stage H3): each live listing's departures that have not left yet and are open for
 * seats or running, soonest first. Their seats and bags left are read live when booking.
 */
export async function packDepartures(db: Knex, at: Date): Promise<PackDepartures[]> {
  const rows = (await db('transport_departures')
    .join('amenities', 'amenities.id', 'transport_departures.listing_id')
    .whereNotNull('amenities.published_data')
    .whereIn('transport_departures.status', [...KEEPS_CAR])
    .andWhere('transport_departures.starts_at', '>', toDbTime(at))
    .orderBy([
      { column: 'transport_departures.listing_id' },
      { column: 'transport_departures.starts_at' },
      { column: 'transport_departures.id' },
    ])
    .select('transport_departures.*')) as Row[];
  const byListing = new Map<string, PackDeparture[]>();
  for (const row of rows) {
    const d = readDeparture(row);
    const list = byListing.get(d.listing_id) ?? [];
    list.push({
      id: d.id,
      route_id: d.route_id,
      day: d.day,
      start_time: d.start_time,
      starts_at: d.starts_at,
      ends_at: d.ends_at,
      min_passengers: d.min_passengers,
      decide_hours: d.decide_hours,
      decides_at: d.decides_at,
      status: d.status === 'runs' ? 'runs' : 'scheduled',
    });
    byListing.set(d.listing_id, list);
  }
  return [...byListing].map(([id, departures]) => ({ id, listing_id: id, departures }));
}
