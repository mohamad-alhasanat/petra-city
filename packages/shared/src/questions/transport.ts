// A transport listing's own questions and its trips (Stage F7; Mohamad, 2026-11-21, Q212–Q219, canvas and plan
// approved the same day). One service per listing, chosen first (Q212): a one-way transfer, a return the same day, by
// the hour or a full day, which visitors book in the app, or "not booked in the app" for rentals, buses sold per seat
// and luggage-only transfers (Q213), which keep today's price, unit and hours. A transfer names its two ends in words,
// any place, never a pin (Q158, Q214), and whether it runs both ways; by the hour or for a day, the area it serves. The
// drive time one way decides how long a booking keeps its vehicle (Q216). Up to 3 vehicles (Q163), each with its
// passengers, bags, free child seats (Q218), air conditioning, wheelchair access, how many of it the driver has and its
// price for the whole vehicle (Q159). Kept in the listing's `details.transport` (model.ts). The words carry no phone
// numbers, links or emails (Q89), the driver's nor the visitor's.
//
// The new Driver (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339, design approved 2026-12-24) is the service
// `routes`: private rides for the whole car and/or seats on shared departures, on the driver's routes, each with its
// fixed prices in whole JOD, the time it takes and two points the driver sets in words and as exact pins, anywhere in
// Jordan; one vehicle with its passengers and luggage space, and its features. It replaces the four trips above (Q317 A).
import { z } from 'zod';
import { MAX_PRICE_FILS, START_TIME_PATTERN, VERSION_ID_PATTERN, VERSION_NAME_MAX } from '../booking.ts';
import { contactInText } from '../contact.ts';
import { inJordan } from '../jordan-check.ts';
import type { FieldProblem } from '../content.ts';
import {
  BOOKED_SERVICES,
  DECIDE_HOURS_MAX,
  DECIDE_HOURS_MIN,
  DECIDE_HOURS_STEP,
  FLIGHT_PATTERN,
  MAX_CAR_BAGS,
  MAX_CAR_PASSENGERS,
  MAX_CHILD_SEATS,
  MAX_DAY_HOURS,
  MAX_DRIVE_MIN,
  MAX_ROUTE_MINUTES,
  MAX_ROUTES,
  MAX_TRIP_HOURS,
  MAX_VEHICLE_BAGS,
  MAX_VEHICLE_COUNT,
  MAX_VEHICLE_SEATS,
  MAX_VEHICLES,
  MIN_ROUTE_MINUTES,
  POINT_WORDS_MAX,
  ROUTES_SERVICE,
  TRANSPORT_SERVICES,
  TRIP_DIRECTIONS,
  TRIP_WORDS_MAX,
  TransportAnswersSchema,
} from '../model.ts';
import type {
  BookedService,
  LocalizedText,
  Route,
  RoutePoint,
  TransportAnswers,
  TransportService,
  TripDirection,
  Vehicle,
} from '../model.ts';
import type { PriceLine } from '../versions.ts';

const trimmedOrNull = (value: unknown) => {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(trimmedOrNull, schema.nullable());
const whole = (min: number, max: number) =>
  optional(z.int({ error: 'number_invalid' }).min(min, 'number_invalid').max(max, 'number_invalid'));

// ── What the driver sends ───────────────────────────────────────────────────────────────────────

/** One vehicle as the driver gives it (canvas board 3): a draft may leave numbers out; sending needs them. */
export const VehicleInputSchema = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  name: z.string().trim().max(VERSION_NAME_MAX, 'text_too_long').default(''),
  seats: whole(1, MAX_VEHICLE_SEATS),
  bags: whole(0, MAX_VEHICLE_BAGS),
  child_seats: whole(0, MAX_CHILD_SEATS),
  air_con: z.boolean({ error: 'choice_required' }).default(false),
  wheelchair: z.boolean({ error: 'choice_required' }).default(false),
  count: whole(1, MAX_VEHICLE_COUNT),
  price_fils: whole(0, MAX_PRICE_FILS),
});
export type VehicleInput = z.infer<typeof VehicleInputSchema>;

/**
 * A route's meeting point or drop-off point as the driver sets it (Stage H, Q327): their words and the exact pin, both
 * needed (the point screen saves neither without the other). Anywhere in Jordan (routesProblems checks it).
 */
export const RoutePointInputSchema = z.strictObject({
  words: z.string().trim().min(1, 'text_required').max(POINT_WORDS_MAX, 'text_too_long'),
  lng: z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid'),
  lat: z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid'),
});
export type RoutePointInput = z.infer<typeof RoutePointInputSchema>;

/** One of the new Driver's routes as Provider Mode sends it (Stage H, design board 2): a draft may leave things out. */
export const RouteInputSchema = z.strictObject({
  id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  from: optional(z.string().max(POINT_WORDS_MAX, 'text_too_long')),
  to: optional(z.string().max(POINT_WORDS_MAX, 'text_too_long')),
  car_fils: whole(0, MAX_PRICE_FILS),
  seat_fils: whole(0, MAX_PRICE_FILS),
  minutes: whole(MIN_ROUTE_MINUTES, MAX_ROUTE_MINUTES),
  meeting: RoutePointInputSchema.nullable().default(null),
  dropoff: RoutePointInputSchema.nullable().default(null),
});
export type RouteInput = z.infer<typeof RouteInputSchema>;

/** A transport listing's answers as Provider Mode sends them (canvas boards 1 and 2), in plain words. */
export const TransportInputSchema = z.strictObject({
  service: optional(z.enum(TRANSPORT_SERVICES, { error: 'choice_required' })),
  from: optional(z.string().max(TRIP_WORDS_MAX, 'text_too_long')),
  to: optional(z.string().max(TRIP_WORDS_MAX, 'text_too_long')),
  both_ways: z.boolean({ error: 'choice_required' }).nullable().default(null),
  area: optional(z.string().max(TRIP_WORDS_MAX, 'text_too_long')),
  drive_min: whole(1, MAX_DRIVE_MIN),
  min_hours: whole(1, MAX_TRIP_HOURS),
  day_hours: whole(1, MAX_DAY_HOURS),
  vehicles: z
    .array(VehicleInputSchema)
    .max(MAX_VEHICLES, 'too_many_vehicles')
    .default([])
    .refine((list) => new Set(list.map((v) => v.id)).size === list.length, 'value_invalid'),
  // The new Driver (Stage H): the rides offered, the routes, the car's passengers and bags, its features (values of the
  // `vehicle_feature` list, checked by the API, Q88). An app made before Stage H sends none of them.
  private_rides: z.boolean({ error: 'choice_required' }).nullable().default(null),
  shared_rides: z.boolean({ error: 'choice_required' }).nullable().default(null),
  routes: z
    .array(RouteInputSchema)
    .max(MAX_ROUTES, 'too_many_routes')
    .default([])
    .refine((list) => new Set(list.map((r) => r.id)).size === list.length, 'value_invalid'),
  passengers: whole(1, MAX_CAR_PASSENGERS),
  large_bags: whole(0, MAX_CAR_BAGS),
  small_bags: whole(0, MAX_CAR_BAGS),
  features: z
    .array(z.string().trim().min(1, 'choice_required').max(64, 'choice_required'))
    .max(40, 'choice_required')
    .default([]),
});
export type TransportInput = z.infer<typeof TransportInputSchema>;

/** Nothing said yet. */
export const NO_TRANSPORT_INPUT: TransportInput = TransportInputSchema.parse({});

const text = (value: string | null | undefined): LocalizedText | null =>
  value === null || value === undefined || value.trim() === '' ? null : { en: value.trim() };
const english = (value: LocalizedText | null | undefined): string | null => value?.en ?? null;

/** Visitors book it in the app (Q213): every service but "not booked in the app". */
export const isBookedService = (service: TransportService | null | undefined): service is BookedService =>
  typeof service === 'string' && (BOOKED_SERVICES as readonly string[]).includes(service);

/** The new Driver's rides on its routes (Stage H). */
export const isRoutesService = (service: TransportService | null | undefined): boolean => service === ROUTES_SERVICE;

/** A transfer between two ends (one-way, or a return the same day), not a driver for hours in an area. */
export const isTransfer = (service: TransportService | null | undefined): boolean =>
  service === 'one_way' || service === 'return';

const vehicleColumns = (v: VehicleInput): Vehicle => ({
  id: v.id,
  name: text(v.name),
  seats: v.seats,
  bags: v.bags,
  child_seats: v.child_seats,
  air_con: v.air_con,
  wheelchair: v.wheelchair,
  count: v.count,
  price_fils: v.price_fils,
});

const pointColumns = (p: RoutePointInput | null): RoutePoint | null =>
  p ? { words: { en: p.words.trim() }, lng: p.lng, lat: p.lat } : null;

const routeColumns = (r: RouteInput): Route => ({
  id: r.id,
  from: text(r.from),
  to: text(r.to),
  car_fils: r.car_fils,
  seat_fils: r.seat_fils,
  minutes: r.minutes,
  meeting: pointColumns(r.meeting),
  dropoff: pointColumns(r.dropoff),
});

/**
 * A transport listing's answers as the listing keeps them; null when nothing at all is said. Only what the service uses
 * is kept: a transfer's ends and drive time, an area's hours, and vehicles for a service visitors book. With no service
 * chosen yet (a draft), everything is kept as typed.
 */
export function transportColumns(input: TransportInput): TransportAnswers | null {
  const service = input.service;
  const draft = service === null;
  const transfer = draft || isTransfer(service);
  const hired = draft || service === 'by_hour' || service === 'full_day';
  // The new Driver's answers (Stage H): kept for its own service, and as typed in a draft.
  const routes = draft || service === ROUTES_SERVICE;
  const answers: TransportAnswers = {
    service,
    from: transfer ? text(input.from) : null,
    to: transfer ? text(input.to) : null,
    // A return the same day always comes back: it has no direction to choose.
    both_ways: service === 'one_way' ? (input.both_ways ?? false) : draft ? input.both_ways : null,
    area: hired ? text(input.area) : null,
    drive_min: transfer ? input.drive_min : null,
    min_hours: draft || service === 'by_hour' ? input.min_hours : null,
    day_hours: draft || service === 'full_day' ? input.day_hours : null,
    vehicles:
      (draft || isBookedService(service)) && input.vehicles.length > 0 ? input.vehicles.map(vehicleColumns) : null,
    private_rides: routes ? (draft ? input.private_rides : input.private_rides === true) : null,
    shared_rides: routes ? (draft ? input.shared_rides : input.shared_rides === true) : null,
    routes: routes && input.routes.length > 0 ? input.routes.map(routeColumns) : null,
    passengers: routes ? input.passengers : null,
    large_bags: routes ? input.large_bags : null,
    small_bags: routes ? input.small_bags : null,
    features: routes && input.features.length > 0 ? [...input.features] : null,
  };
  return Object.values(answers).every((v) => v === null) ? null : answers;
}

/** A listing's kept answers as the driver's form shows them. */
export function transportInputOf(answers: TransportAnswers | null | undefined): TransportInput {
  if (!answers) return { ...NO_TRANSPORT_INPUT, vehicles: [] };
  return {
    service: answers.service,
    from: english(answers.from),
    to: english(answers.to),
    both_ways: answers.both_ways,
    area: english(answers.area),
    drive_min: answers.drive_min,
    min_hours: answers.min_hours,
    day_hours: answers.day_hours,
    vehicles: (answers.vehicles ?? []).map((v) => ({
      id: v.id,
      name: english(v.name) ?? '',
      seats: v.seats,
      bags: v.bags,
      child_seats: v.child_seats,
      air_con: v.air_con,
      wheelchair: v.wheelchair,
      count: v.count,
      price_fils: v.price_fils,
    })),
    private_rides: answers.private_rides ?? null,
    shared_rides: answers.shared_rides ?? null,
    routes: (answers.routes ?? []).map((r) => ({
      id: r.id,
      from: english(r.from),
      to: english(r.to),
      car_fils: r.car_fils,
      seat_fils: r.seat_fils,
      minutes: r.minutes,
      meeting: pointInputOf(r.meeting),
      dropoff: pointInputOf(r.dropoff),
    })),
    passengers: answers.passengers ?? null,
    large_bags: answers.large_bags ?? null,
    small_bags: answers.small_bags ?? null,
    features: [...(answers.features ?? [])],
  };
}

const pointInputOf = (p: RoutePoint | null): RoutePointInput | null =>
  p ? { words: p.words.en, lng: p.lng, lat: p.lat } : null;

/** A record's transport answers, read safely (an older or a damaged copy reads as none). */
export function transportOf(record: Readonly<Record<string, unknown>> | null | undefined): TransportAnswers | null {
  const details = record?.details as { transport?: unknown } | null | undefined;
  const parsed = TransportAnswersSchema.safeParse(details?.transport);
  return parsed.success ? parsed.data : null;
}

/** The record's service, for its review rule, its page and its Book button: none said reads as null. */
export const transportServiceOf = (record: Readonly<Record<string, unknown>> | null | undefined) =>
  transportOf(record)?.service ?? null;

// ── What sending and publishing need ────────────────────────────────────────────────────────────

/**
 * What stops a transport listing's answers from being sent or published, beyond their shape: what its service needs
 * (a transfer's two ends and drive time; an area and its fewest hours or its day's hours; at least one vehicle with every
 * number), and (`contact`: a provider's words, Q89) a phone number, link or email in the words. `at` is the answers'
 * path in the form ("transport" in Provider Mode, "details.transport" in the dashboard), so each problem names its box.
 */
export function transportProblems(
  answers: TransportAnswers | null | undefined,
  at: string,
  { contact = true }: { contact?: boolean } = {},
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const service = answers?.service ?? null;
  if (!answers || service === null) return [{ field: `${at}.service`, message: 'choice_required' }];
  if (contact) {
    for (const key of ['from', 'to', 'area'] as const) {
      if (contactInText(answers[key]?.en)) problems.push({ field: `${at}.${key}`, message: 'contact_in_text' });
    }
  }
  if (service === 'not_booked') return problems;
  if (service === ROUTES_SERVICE) return [...problems, ...routesProblems(answers, at, { contact })];
  if (isTransfer(service)) {
    if (!answers.from) problems.push({ field: `${at}.from`, message: 'text_required' });
    if (!answers.to) problems.push({ field: `${at}.to`, message: 'text_required' });
    if (answers.drive_min === null) problems.push({ field: `${at}.drive_min`, message: 'number_required' });
  } else {
    if (!answers.area) problems.push({ field: `${at}.area`, message: 'text_required' });
    if (service === 'by_hour' && answers.min_hours === null) {
      problems.push({ field: `${at}.min_hours`, message: 'number_required' });
    }
    if (service === 'full_day' && answers.day_hours === null) {
      problems.push({ field: `${at}.day_hours`, message: 'number_required' });
    }
  }
  const vehicles = answers.vehicles ?? [];
  if (vehicles.length === 0) problems.push({ field: `${at}.vehicles`, message: 'vehicle_needed' });
  vehicles.forEach((v, i) => {
    const field = (key: string) => `${at}.vehicles.${i}.${key}`;
    if (!v.name) problems.push({ field: field('name'), message: 'text_required' });
    else if (contact && contactInText(v.name.en)) problems.push({ field: field('name'), message: 'contact_in_text' });
    for (const key of ['seats', 'bags', 'child_seats', 'count'] as const) {
      if (v[key] === null) problems.push({ field: field(key), message: 'number_required' });
    }
    if (v.price_fils === null) problems.push({ field: field('price_fils'), message: 'price_missing' });
    // A child seat is a seat.
    if (v.seats !== null && v.child_seats !== null && v.child_seats > v.seats) {
      problems.push({ field: field('child_seats'), message: 'number_too_big' });
    }
  });
  return problems;
}

/** The same words, whatever the letter case and spacing ("Petra " is "petra"). */
const sameWords = (text: string): string => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** A route's price as sent (Q310): whole JOD, more than nothing. */
const wholeJod = (fils: number): boolean => fils > 0 && fils % 1000 === 0;

/**
 * What the new Driver's answers still need (Stage H, design board 9, Check and send): private rides, shared rides or
 * both (Q306, Q314); at least one route (Q319), each with its From and To (two places, the route once), the prices its
 * rides use in whole JOD (Q309, Q310), the time it takes (Q322) and both points, in words and as pins in Jordan (Q303,
 * Q327, Q328); and the car's passengers and bags (Q325). With `contact` (a provider's words, Q89), no phone number,
 * link or email in the route's words or its points'.
 */
export function routesProblems(answers: TransportAnswers, at: string, { contact = true } = {}): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const privateRides = answers.private_rides === true;
  const sharedRides = answers.shared_rides === true;
  if (!privateRides && !sharedRides) problems.push({ field: `${at}.private_rides`, message: 'rides_needed' });
  const routes = answers.routes ?? [];
  if (routes.length === 0) problems.push({ field: `${at}.routes`, message: 'route_needed' });
  const seen = new Set<string>();
  routes.forEach((r, i) => {
    const field = (key: string) => `${at}.routes.${i}.${key}`;
    const from = r.from?.en.trim() ?? '';
    const to = r.to?.en.trim() ?? '';
    for (const [key, words] of [
      ['from', from],
      ['to', to],
    ] as const) {
      if (words === '') problems.push({ field: field(key), message: 'text_required' });
      else if (contact && contactInText(words)) problems.push({ field: field(key), message: 'contact_in_text' });
    }
    if (from !== '' && to !== '') {
      const key = `${sameWords(from)}\u0000${sameWords(to)}`;
      if (sameWords(from) === sameWords(to)) problems.push({ field: field('to'), message: 'same_place' });
      else if (seen.has(key)) problems.push({ field: field('to'), message: 'route_twice' });
      seen.add(key);
    }
    for (const [key, offered] of [
      ['car_fils', privateRides],
      ['seat_fils', sharedRides],
    ] as const) {
      const price = r[key];
      if (!offered) continue;
      if (price === null) problems.push({ field: field(key), message: 'price_missing' });
      else if (!wholeJod(price)) problems.push({ field: field(key), message: 'whole_jod' });
    }
    if (r.minutes === null) problems.push({ field: field('minutes'), message: 'number_required' });
    for (const key of ['meeting', 'dropoff'] as const) {
      const point = r[key];
      if (!point || point.words.en.trim() === '') problems.push({ field: field(key), message: 'point_needed' });
      else if (!inJordan([point.lng, point.lat])) problems.push({ field: field(key), message: 'outside_jordan' });
      else if (contact && contactInText(point.words.en)) {
        problems.push({ field: field(key), message: 'contact_in_text' });
      }
    }
  });
  for (const key of ['passengers', 'large_bags', 'small_bags'] as const) {
    if (answers[key] === null || answers[key] === undefined) {
      problems.push({ field: `${at}.${key}`, message: 'number_required' });
    }
  }
  return problems;
}

/** A route's both points, as the driver set them: ready to show and to book. */
export const routePointsSet = (r: Route): boolean => r.meeting !== null && r.dropoff !== null;

/** The new Driver's listing as visitors can book it (Stage H2): its answers need nothing more (routesProblems). */
export const routesReady = (answers: TransportAnswers | null | undefined): answers is TransportAnswers =>
  !!answers &&
  answers.service === ROUTES_SERVICE &&
  routesProblems(answers, 'transport', { contact: false }).length === 0;

// ── The new Driver's rides, booked by visitors (Stage H2, design board 16) ──────────────────────────

/** Each ride keeps the car for twice its route's time: the trip and the way back (Mohamad, 2026-12-22). */
export const RIDE_KEEPS_ROUTES = 2;

/** A route visitors can book for the whole car: private rides offered, its whole-car price, its time and both points. */
export const carRouteReady = (answers: TransportAnswers, r: Route): boolean =>
  answers.private_rides === true && r.car_fils !== null && r.minutes !== null && routePointsSet(r);

/** The routes visitors can book for the whole car, in the driver's order. */
export const carRoutesOf = (answers: TransportAnswers | null | undefined): Route[] =>
  answers && answers.service === ROUTES_SERVICE ? (answers.routes ?? []).filter((r) => carRouteReady(answers, r)) : [];

/** A route visitors can book seats on (Stage H3): shared rides offered, its seat price, its time and both points. */
export const seatRouteReady = (answers: TransportAnswers, r: Route): boolean =>
  answers.shared_rides === true && r.seat_fils !== null && r.minutes !== null && routePointsSet(r);

/** The routes the driver can add shared departures to, and visitors book seats on, in the driver's order. */
export const seatRoutesOf = (answers: TransportAnswers | null | undefined): Route[] =>
  answers && answers.service === ROUTES_SERVICE ? (answers.routes ?? []).filter((r) => seatRouteReady(answers, r)) : [];

/**
 * The new Driver's listing as visitors can book it now: ready (routesReady), with a route for the whole car or a route
 * for seats on shared departures (Stage H3; a seat also needs a departure, which the booking checks).
 */
export const ridesBookable = (answers: TransportAnswers | null | undefined): answers is TransportAnswers =>
  routesReady(answers) && (carRoutesOf(answers).length > 0 || seatRoutesOf(answers).length > 0);

/** How long a ride on this route keeps the car, in minutes. */
export const rideKeptMinutes = (r: Route): number => RIDE_KEEPS_ROUTES * (r.minutes ?? 0);

/**
 * What a visitor's ride sends with a booking (Stage H2, design board 16): who comes (everyone, babies too, Q334 A) and
 * their luggage by size (Q325). The route is the booking's `version_id`. A seat on a shared departure (Stage H3) names
 * its departure (`departure_id`) and may add seats for luggage: paid seats with their own bag allowance, which count
 * toward the departure's fewest passengers (Mohamad's note, 2026-12-23). No child seats and no flight (Q333 C).
 */
export const RideRequestSchema = z.strictObject({
  passengers: z
    .int({ error: 'number_invalid' })
    .min(1, 'number_too_small')
    .max(MAX_CAR_PASSENGERS, 'too_many_passengers'),
  large_bags: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_CAR_BAGS, 'too_many_bags').default(0),
  small_bags: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_CAR_BAGS, 'too_many_bags').default(0),
  luggage_seats: z
    .int({ error: 'number_invalid' })
    .min(0, 'number_invalid')
    .max(MAX_CAR_PASSENGERS, 'too_many_passengers')
    .default(0),
});
export type RideRequest = z.infer<typeof RideRequestSchema>;

/** What a ride asks of the car that it cannot give: more passengers, large suitcases or small bags than it takes. */
export function rideProblems(answers: TransportAnswers, ride: RideRequest): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const most = (n: number | null | undefined): number => n ?? 0;
  if (ride.passengers > most(answers.passengers)) {
    problems.push({ field: 'ride.passengers', message: 'too_many_passengers' });
  }
  if (ride.large_bags > most(answers.large_bags)) problems.push({ field: 'ride.large_bags', message: 'too_many_bags' });
  if (ride.small_bags > most(answers.small_bags)) problems.push({ field: 'ride.small_bags', message: 'too_many_bags' });
  return problems;
}

/** A ride's price for the whole car: its route's price, all included (design board 16). */
export function rideQuote(r: Route): { readonly lines: readonly PriceLine[]; readonly total_fils: number } | null {
  if (r.car_fils === null) return null;
  return {
    lines: [{ kind: 'vehicle', count: 1, price_fils: r.car_fils, amount_fils: r.car_fils }],
    total_fils: r.car_fils,
  };
}

// ── Seats on shared departures (Stage H3; design boards 8, 15 and 16) ─────────────────────────────────

/**
 * What each seat on a shared departure may bring (Q325 A, Mohamad's note of 2026-12-23): the car's large suitcases and
 * small bags, each ÷ its seats, rounded up (4 large and 2 small with 6 seats: 1 large + 1 small a seat). Bags go first
 * come, first served, so a departure can run out of bag space before its seats.
 */
export function seatAllowance(answers: TransportAnswers): { readonly large: number; readonly small: number } {
  const seats = answers.passengers ?? 0;
  if (seats <= 0) return { large: 0, small: 0 };
  return { large: Math.ceil((answers.large_bags ?? 0) / seats), small: Math.ceil((answers.small_bags ?? 0) / seats) };
}

/** Seats on a shared departure: the route's seat price for each, all included; the same whoever else books. */
export function seatQuote(
  r: Route,
  seats: number,
): { readonly lines: readonly PriceLine[]; readonly total_fils: number } | null {
  if (r.seat_fils === null || seats < 1) return null;
  const total = r.seat_fils * seats;
  return { lines: [{ kind: 'seat', count: seats, price_fils: r.seat_fils, amount_fils: total }], total_fils: total };
}

/**
 * A departure's seats and bags as booked now (Stage H3): the car's seats (its passengers, Q334 A) and bags, those held
 * by its bookings (being paid for, confirmed or checked in), and those paid.
 */
export interface DepartureLoad {
  readonly seats: number;
  readonly large_bags: number;
  readonly small_bags: number;
  readonly booked: number;
  readonly paid: number;
  readonly large_booked: number;
  readonly small_booked: number;
}

/** Seats still free on a departure. */
export const seatsLeft = (load: DepartureLoad): number => Math.max(0, load.seats - load.booked);
/** Large suitcases and small bags still free on a departure (first come, first served). */
export const bagsLeft = (load: DepartureLoad): { readonly large: number; readonly small: number } => ({
  large: Math.max(0, load.large_bags - load.large_booked),
  small: Math.max(0, load.small_bags - load.small_booked),
});

/**
 * The most bags these seats may bring on this departure: each seat's allowance, while the departure has bags left
 * (design board 15: "Only 1 large suitcase left on this departure").
 */
export function seatBagsCap(
  answers: TransportAnswers,
  load: DepartureLoad,
  seats: number,
): { readonly large: number; readonly small: number } {
  const per = seatAllowance(answers);
  const left = bagsLeft(load);
  return { large: Math.min(per.large * seats, left.large), small: Math.min(per.small * seats, left.small) };
}

/**
 * What seats on a departure ask that it cannot give (Stage H3): more seats than are left (the passengers and the seats
 * for luggage, Q334 A), or more bags than those seats may bring while it has bags left (Q325 A).
 */
export function seatProblems(answers: TransportAnswers, load: DepartureLoad, ride: RideRequest): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const seats = ride.passengers + ride.luggage_seats;
  if (seats > seatsLeft(load)) {
    problems.push({ field: ride.luggage_seats > 0 ? 'ride.luggage_seats' : 'ride.passengers', message: 'seats_left' });
    return problems;
  }
  const cap = seatBagsCap(answers, load, seats);
  if (ride.large_bags > cap.large) problems.push({ field: 'ride.large_bags', message: 'too_many_bags' });
  if (ride.small_bags > cap.small) problems.push({ field: 'ride.small_bags', message: 'too_many_bags' });
  return problems;
}

/** A departure runs once its paid seats reach its fewest passengers (a seat for luggage counts, Mohamad 2026-12-23). */
export const departureRuns = (minPassengers: number, paid: number): boolean => paid >= minPassengers;

/** The moment a departure's fewest passengers must have booked by: its hours before it leaves (Q312 A, Q323 A). */
export const decidesAtOf = (startsAt: Date, decideHours: number): Date =>
  new Date(startsAt.getTime() - decideHours * 60 * 60 * 1000);

/**
 * Seats can be booked on a departure now: until its deadline while it waits for its fewest passengers, and once it
 * runs up to when it leaves (Q338). After its deadline, one that does not run yet takes no new seats: it is being
 * decided (its seats still being paid for may make it run) or it is cancelled.
 */
export const departureOpen = (
  d: { readonly status: string; readonly starts_at: string; readonly decides_at: string },
  at: Date,
): boolean =>
  Date.parse(d.starts_at) > at.getTime() &&
  (d.status === 'runs' || (d.status === 'scheduled' && Date.parse(d.decides_at) > at.getTime()));

/**
 * A new shared departure as Provider Mode sends it (Stage H3, design board 8): one of the listing's routes, the day and
 * the time it leaves (Petra), its fewest passengers and its deadline in hours before it leaves.
 */
export const DepartureRequestSchema = z.strictObject({
  route_id: z.string().regex(VERSION_ID_PATTERN, 'value_invalid'),
  day: z.iso.date({ error: 'date_invalid' }),
  start_time: z.string().regex(START_TIME_PATTERN, 'time_invalid'),
  min_passengers: z
    .int({ error: 'number_invalid' })
    .min(1, 'number_too_small')
    .max(MAX_CAR_PASSENGERS, 'too_many_passengers'),
  decide_hours: z
    .int({ error: 'number_invalid' })
    .min(DECIDE_HOURS_MIN, 'number_too_small')
    .max(DECIDE_HOURS_MAX, 'number_too_big')
    .refine((h) => h % DECIDE_HOURS_STEP === 0, 'number_invalid'),
});
export type DepartureRequest = z.infer<typeof DepartureRequestSchema>;

/**
 * What stops a new departure, beyond its shape (design board 8): its route takes seats (seatRouteReady), its fewest
 * passengers fit the car, and its deadline has not passed yet (a departure whose deadline is past would be decided at
 * once). The day, its working hours and the car being free are the API's checks.
 */
export function departureProblems(answers: TransportAnswers, request: DepartureRequest, deadline: Date, at: Date) {
  const problems: FieldProblem[] = [];
  const route = (answers.routes ?? []).find((r) => r.id === request.route_id) ?? null;
  if (!route || !seatRouteReady(answers, route)) problems.push({ field: 'route_id', message: 'route_no_seats' });
  if (request.min_passengers > (answers.passengers ?? 0)) {
    problems.push({ field: 'min_passengers', message: 'number_too_big' });
  }
  if (deadline.getTime() <= at.getTime()) problems.push({ field: 'decide_hours', message: 'deadline_passed' });
  return problems;
}

/** A vehicle visitors can book: its name and every number. */
export const vehicleReady = (v: Vehicle): boolean =>
  v.name !== null &&
  v.seats !== null &&
  v.bags !== null &&
  v.child_seats !== null &&
  v.count !== null &&
  v.price_fils !== null;

/** A transport listing visitors can book: a service booked in the app, with all it needs (transportProblems). */
export const transportBookable = (answers: TransportAnswers | null | undefined): answers is TransportAnswers =>
  !!answers &&
  isBookedService(answers.service) &&
  transportProblems(answers, 'transport', { contact: false }).length === 0;

/**
 * The listing's price on cards, in the price filter and in the Petra City order (as Q201: "From" its cheapest
 * vehicle), with its unit: per hour for a driver by the hour, per vehicle ("trip") otherwise. Null for a listing not
 * booked in the app, which keeps its own price and unit, and for one without a priced vehicle yet.
 */
export function transportPrice(
  answers: TransportAnswers | null | undefined,
): { readonly price_fils: number; readonly price_unit: 'hour' | 'trip' | 'person' } | null {
  // The new Driver (Stage H): its cheapest whole car when it offers private rides, else its cheapest seat.
  if (answers?.service === ROUTES_SERVICE) {
    const lowest = (key: 'car_fils' | 'seat_fils'): number | null => {
      const prices = (answers.routes ?? []).map((r) => r[key]).filter((p): p is number => p !== null && p > 0);
      return prices.length > 0 ? Math.min(...prices) : null;
    };
    const car = answers.private_rides === true ? lowest('car_fils') : null;
    if (car !== null) return { price_fils: car, price_unit: 'trip' };
    const seat = answers.shared_rides === true ? lowest('seat_fils') : null;
    return seat !== null ? { price_fils: seat, price_unit: 'person' } : null;
  }
  if (!answers || !isBookedService(answers.service)) return null;
  const prices = (answers.vehicles ?? []).map((v) => v.price_fils).filter((p): p is number => p !== null);
  if (prices.length === 0) return null;
  return { price_fils: Math.min(...prices), price_unit: answers.service === 'by_hour' ? 'hour' : 'trip' };
}

/**
 * A drive time as visitors see it ("about 3 h"; canvas approved 2026-11-21): to the nearest 5 minutes under an hour,
 * else to the nearest half hour. The driver's own minutes still decide how long a booking keeps the vehicle.
 */
export function aboutDriveMinutes(minutes: number): number {
  if (minutes < 60) return Math.max(5, Math.round(minutes / 5) * 5);
  return Math.round(minutes / 30) * 30;
}

/** The most passengers one of its vehicles takes: what the Passengers filter and the booking screen check. */
export const mostSeats = (answers: TransportAnswers | null | undefined): number =>
  answers?.service === ROUTES_SERVICE
    ? (answers.passengers ?? 0)
    : Math.max(0, ...(answers?.vehicles ?? []).map((v) => v.seats ?? 0));

/** The trip's two ends in the direction booked (out: From → To; back: To → From), or the area and nothing. */
export function tripEnds(
  answers: TransportAnswers,
  direction: TripDirection,
): { readonly from: string | null; readonly to: string | null } {
  if (!isTransfer(answers.service)) return { from: english(answers.area), to: null };
  const from = english(answers.from);
  const to = english(answers.to);
  return direction === 'back' ? { from: to, to: from } : { from, to };
}

// ── A trip as visitors book it ──────────────────────────────────────────────────────────────────

const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/**
 * How long a booking keeps its vehicle from its pickup, in minutes (Q216; canvas approved 2026-11-21): a one-way trip
 * twice the drive time, there and back; a return the same day from the pickup until the drive back ends; by the hour
 * the hours booked; a full day its hours. Null when it cannot be told: a missing answer, a missing time back or hours,
 * or a time back before the visitor can have arrived.
 */
export function keptMinutes(
  answers: TransportAnswers,
  start: string,
  trip: { readonly hours?: number | null; readonly back_time?: string | null },
): number | null {
  switch (answers.service) {
    case 'one_way':
      return answers.drive_min === null ? null : 2 * answers.drive_min;
    case 'return': {
      if (answers.drive_min === null || !trip.back_time) return null;
      const back = minutesOf(trip.back_time) - minutesOf(start);
      return back < answers.drive_min ? null : back + answers.drive_min;
    }
    case 'by_hour':
      return trip.hours ? trip.hours * 60 : null;
    case 'full_day':
      return answers.day_hours === null ? null : answers.day_hours * 60;
    default:
      return null;
  }
}

/** The earliest pickup time back for a return the same day: once the visitor has arrived (pickup + drive time). */
export const earliestBack = (answers: TransportAnswers, start: string): number | null =>
  answers.service === 'return' && answers.drive_min !== null ? minutesOf(start) + answers.drive_min : null;

/** The hours a driver by the hour can be booked for (Q217): from their fewest to 12. */
export const hoursRange = (answers: TransportAnswers): { readonly min: number; readonly max: number } => ({
  min: Math.min(answers.min_hours ?? 1, MAX_TRIP_HOURS),
  max: MAX_TRIP_HOURS,
});

/** What a trip with this vehicle costs (Q159, Q217): the whole vehicle, or its hours × the price per hour. */
export function tripQuote(
  answers: TransportAnswers,
  vehicle: Vehicle,
  hours: number | null,
): { readonly lines: readonly PriceLine[]; readonly total_fils: number } | null {
  const price = vehicle.price_fils;
  if (price === null || !isBookedService(answers.service)) return null;
  if (answers.service === 'by_hour') {
    if (!hours || hours < 1) return null;
    const amount = price * hours;
    return {
      lines: [{ kind: 'hours', count: hours * 60, price_fils: price, amount_fils: amount }],
      total_fils: amount,
    };
  }
  return { lines: [{ kind: 'vehicle', count: 1, price_fils: price, amount_fils: price }], total_fils: price };
}

/** A booking keeping a vehicle: from its pickup until the vehicle is free again, in milliseconds since 1970. */
export interface KeptWindow {
  readonly start: number;
  readonly end: number;
}

/** The most windows overlapping at any one moment of [start, end): how many vehicles they need at the busiest. */
export function busiestWithin(windows: readonly KeptWindow[], start: number, end: number): number {
  const events = windows
    .filter((w) => w.start < end && w.end > start)
    .flatMap((w) => [
      { at: Math.max(w.start, start), step: 1 },
      { at: Math.min(w.end, end), step: -1 },
    ])
    // A vehicle back at the moment another trip starts is free for it: ends first.
    .sort((a, b) => a.at - b.at || a.step - b.step);
  let busy = 0;
  let most = 0;
  for (const event of events) {
    busy += event.step;
    most = Math.max(most, busy);
  }
  return most;
}

/**
 * Whether one more booking can have a vehicle for [start, end): the bookings keeping one at the busiest moment of that
 * window, and this one, are no more than the driver has (exact for any number of the same vehicle).
 */
export const vehicleFree = (count: number, windows: readonly KeptWindow[], start: number, end: number): boolean =>
  busiestWithin(windows, start, end) + 1 <= count;

/** A flight number as kept and shown: capitals, one space at most. */
export const normalFlight = (value: string): string => value.trim().toUpperCase().replace(/\s+/g, ' ');

/**
 * What a visitor's trip sends with a booking (Stage F7; canvas boards 6 and 7): the direction (a transfer both ways),
 * passengers (everyone, babies too, Q218), bags, the child seats they need, the hours (by the hour, Q217), the pickup
 * time back (a return the same day), where they are picked up and dropped off in their words (Q214), and their flight
 * when they fly (optional, Q219 B).
 */
export const TripRequestSchema = z.strictObject({
  direction: z.enum(TRIP_DIRECTIONS, { error: 'choice_required' }).default('out'),
  passengers: z
    .int({ error: 'number_invalid' })
    .min(1, 'number_too_small')
    .max(MAX_VEHICLE_SEATS, 'too_many_passengers'),
  bags: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(MAX_VEHICLE_BAGS, 'too_many_bags').default(0),
  child_seats: z
    .int({ error: 'number_invalid' })
    .min(0, 'number_invalid')
    .max(MAX_CHILD_SEATS, 'too_many_child_seats')
    .default(0),
  hours: optional(z.int({ error: 'number_invalid' }).min(1, 'number_too_small').max(MAX_TRIP_HOURS, 'number_too_big')),
  back_time: optional(z.string().regex(START_TIME_PATTERN, 'time_invalid')),
  pickup: z.string().trim().min(1, 'text_required').max(TRIP_WORDS_MAX, 'text_too_long'),
  dropoff: optional(z.string().max(TRIP_WORDS_MAX, 'text_too_long')),
  flight: z.preprocess(
    (value) => (typeof value === 'string' ? (value.trim() === '' ? null : normalFlight(value)) : (value ?? null)),
    z.string().regex(FLIGHT_PATTERN, 'flight_invalid').nullable(),
  ),
});
export type TripRequest = z.infer<typeof TripRequestSchema>;

/**
 * What a visitor's trip asks of this listing and vehicle that it cannot give, beyond the day and the time: a direction
 * the listing does not run, more passengers, bags or child seats than the vehicle takes (Q218), child seats for more
 * people than travel, hours outside the driver's range (Q217), no drop-off on a transfer, no time back on a return, or
 * a phone number, link or email in the visitor's words (Q89). Fields are the request's (`trip.…`).
 */
export function tripProblems(answers: TransportAnswers, vehicle: Vehicle, trip: TripRequest): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const at = (key: string) => `trip.${key}`;
  if (trip.direction === 'back' && !(answers.service === 'one_way' && answers.both_ways === true)) {
    problems.push({ field: at('direction'), message: 'value_invalid' });
  }
  if (vehicle.seats !== null && trip.passengers > vehicle.seats) {
    problems.push({ field: at('passengers'), message: 'too_many_passengers' });
  }
  if (vehicle.bags !== null && trip.bags > vehicle.bags) problems.push({ field: at('bags'), message: 'too_many_bags' });
  if (vehicle.child_seats !== null && trip.child_seats > vehicle.child_seats) {
    problems.push({ field: at('child_seats'), message: 'too_many_child_seats' });
  } else if (trip.child_seats > trip.passengers) {
    problems.push({ field: at('child_seats'), message: 'number_too_big' });
  }
  if (answers.service === 'by_hour') {
    const range = hoursRange(answers);
    if (trip.hours === null || trip.hours < range.min || trip.hours > range.max) {
      problems.push({ field: at('hours'), message: 'hours_out_of_range' });
    }
  }
  if (answers.service === 'return' && trip.back_time === null) {
    problems.push({ field: at('back_time'), message: 'time_required' });
  }
  if (isTransfer(answers.service) && trip.dropoff === null) {
    problems.push({ field: at('dropoff'), message: 'text_required' });
  }
  for (const key of ['pickup', 'dropoff'] as const) {
    if (contactInText(trip[key])) problems.push({ field: at(key), message: 'contact_in_text' });
  }
  return problems;
}

// ── The listing quality's part for the category's own questions ─────────────────────────────────

/** The answers the listing quality counts (Stage F7: the plan's 30% part), each answered or not. */
export const TRANSPORT_QUALITY_KEYS = [
  'transport_service',
  'transport_route',
  'transport_time',
  'transport_vehicles',
] as const;
export type TransportQualityKey = (typeof TRANSPORT_QUALITY_KEYS)[number];

export function transportAnswered(answers: TransportAnswers | null, key: TransportQualityKey): boolean {
  if (!answers) return false;
  // The new Driver (Stage H): its rides, a route with both points, every route's time, and the car's passengers and bags.
  if (answers.service === ROUTES_SERVICE) {
    const routes = answers.routes ?? [];
    switch (key) {
      case 'transport_service':
        return answers.private_rides === true || answers.shared_rides === true;
      case 'transport_route':
        return routes.some((r) => r.from !== null && r.to !== null && routePointsSet(r));
      case 'transport_time':
        return routes.length > 0 && routes.every((r) => r.minutes !== null);
      case 'transport_vehicles':
        return (
          (answers.passengers ?? null) !== null &&
          (answers.large_bags ?? null) !== null &&
          (answers.small_bags ?? null) !== null
        );
    }
  }
  switch (key) {
    case 'transport_service':
      return answers.service !== null;
    case 'transport_route':
      return isTransfer(answers.service) ? answers.from !== null && answers.to !== null : answers.area !== null;
    case 'transport_time':
      return answers.service === 'by_hour'
        ? answers.min_hours !== null
        : answers.service === 'full_day'
          ? answers.day_hours !== null
          : answers.drive_min !== null;
    case 'transport_vehicles':
      return (answers.vehicles ?? []).some(vehicleReady);
  }
}
