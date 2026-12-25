// The new Driver's own boxes as typed (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339, design approved
// 2026-12-24): the rides offered, the routes with their prices, the time each takes and its two points, the car's
// passengers and bags, its features, its working hours in 30-minute steps, and what Check and send lists. Pure, so it is
// tested without a phone.
import {
  MAX_ROUTE_MINUTES,
  MAX_ROUTES,
  MIN_ROUTE_MINUTES,
  PHOTOS_TO_SEND,
  RIDE_KEEPS_ROUTES,
  ROUTE_MINUTES_STEP,
  WEEK_DAYS,
  addDays,
  contactInText,
  decidesAtOf,
  inJordan,
  newVersionId,
  startsAtOf,
} from '@petra-city/shared';
import type { DepartureView, Position, RouteInput, RoutePointInput, TransportInput, WeekDay } from '@petra-city/shared';
import type { DayDraft, WeekDraft } from '../content/week';

/** A route's meeting point (A) or drop-off point (B) as the driver set it (Q327): their words and the exact pin. */
export interface PointDraft {
  readonly words: string;
  readonly position: Position;
}

/** One route as typed (design board 2): its two places, its prices in whole JOD, the time it takes, its points. */
export interface RouteDraft {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly car: string;
  readonly seat: string;
  readonly minutes: number;
  readonly meeting: PointDraft | null;
  readonly dropoff: PointDraft | null;
}

/** The rides offered (Q306, Q314), the routes, and the car (Q307, Q325, Q339). Null numbers are not said yet. */
export interface RidesDraft {
  readonly privateRides: boolean;
  readonly sharedRides: boolean;
  readonly routes: readonly RouteDraft[];
  readonly passengers: number | null;
  readonly largeBags: number | null;
  readonly smallBags: number | null;
  readonly features: readonly string[];
}

export const NO_RIDES_DRAFT: RidesDraft = {
  privateRides: false,
  sharedRides: false,
  routes: [],
  passengers: null,
  largeBags: null,
  smallBags: null,
  features: [],
};

/** A new route's time, as the design's stepper starts: 2 hours. */
export const NEW_ROUTE_MINUTES = 120;

export const newRoute = (): RouteDraft => ({
  id: newVersionId(),
  from: '',
  to: '',
  car: '',
  seat: '',
  minutes: NEW_ROUTE_MINUTES,
  meeting: null,
  dropoff: null,
});

/** A price typed in whole JOD ("100"), in fils; null when empty or not a whole number above nothing (Q310). */
export function wholeJodFils(text: string): number | null {
  const value = text.trim();
  return /^\d{1,5}$/.test(value) && Number(value) > 0 ? Number(value) * 1000 : null;
}

/** Fils as the whole JOD the driver typed. */
export const jodText = (fils: number | null | undefined): string =>
  fils === null || fils === undefined ? '' : String(Math.round(fils / 1000));

/** The time a route takes, one 30-minute step longer or shorter, within 30 minutes and 12 hours. */
export const stepMinutes = (minutes: number, by: 1 | -1): number =>
  Math.min(MAX_ROUTE_MINUTES, Math.max(MIN_ROUTE_MINUTES, minutes + by * ROUTE_MINUTES_STEP));

const sameWords = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** "Queen Alia Airport → Petra". */
export const routeLabel = (r: Pick<RouteDraft, 'from' | 'to'>): string => `${r.from.trim()} → ${r.to.trim()}`;

/** Why the route form can't be saved yet (design board 2's messages, in its order); null when it can. */
export type RouteProblem =
  'ends' | 'same_place' | 'twice' | 'contact' | 'car_price' | 'seat_price' | 'meeting' | 'dropoff' | 'full';

export function routeProblem(
  route: RouteDraft,
  routes: readonly RouteDraft[],
  rides: Pick<RidesDraft, 'privateRides' | 'sharedRides'>,
): RouteProblem | null {
  const editing = routes.some((r) => r.id === route.id);
  if (!editing && routes.length >= MAX_ROUTES) return 'full';
  if (route.from.trim() === '' || route.to.trim() === '') return 'ends';
  if (sameWords(route.from) === sameWords(route.to)) return 'same_place';
  const twice = routes.some(
    (r) => r.id !== route.id && sameWords(r.from) === sameWords(route.from) && sameWords(r.to) === sameWords(route.to),
  );
  if (twice) return 'twice';
  if (contactInText(route.from) || contactInText(route.to)) return 'contact';
  if (rides.privateRides && wholeJodFils(route.car) === null) return 'car_price';
  if (rides.sharedRides && wholeJodFils(route.seat) === null) return 'seat_price';
  if (!route.meeting) return 'meeting';
  if (!route.dropoff) return 'dropoff';
  return null;
}

/** What a saved route still lacks for the rides offered, for its card ("Add the seat price: tap Edit."). */
export function routeMissing(
  route: RouteDraft,
  rides: Pick<RidesDraft, 'privateRides' | 'sharedRides'>,
): ('car' | 'seat' | 'meeting' | 'dropoff')[] {
  const missing: ('car' | 'seat' | 'meeting' | 'dropoff')[] = [];
  if (rides.privateRides && wholeJodFils(route.car) === null) missing.push('car');
  if (rides.sharedRides && wholeJodFils(route.seat) === null) missing.push('seat');
  if (!route.meeting) missing.push('meeting');
  if (!route.dropoff) missing.push('dropoff');
  return missing;
}

/** The routes list with one route written (added at the end when new) or removed (`route` null). */
export function withRoute(routes: readonly RouteDraft[], id: string, route: RouteDraft | null): RouteDraft[] {
  const at = routes.findIndex((r) => r.id === id);
  if (!route) return routes.filter((r) => r.id !== id);
  if (at < 0) return [...routes, route];
  return routes.map((r, i) => (i === at ? route : r));
}

/** A route as it is added or saved: its words and prices without spaces around them. */
export const cleanRoute = (r: RouteDraft): RouteDraft => ({
  ...r,
  from: r.from.trim(),
  to: r.to.trim(),
  car: r.car.trim(),
  seat: r.seat.trim(),
});

/** Something typed in the route form that is not in the list yet: a new route, or a change to a saved one. */
export const routeTyped = (r: RouteDraft, saved: RouteDraft | undefined): boolean =>
  saved
    ? JSON.stringify(saved) !== JSON.stringify(r)
    : r.from.trim() !== '' ||
      r.to.trim() !== '' ||
      r.car.trim() !== '' ||
      r.seat.trim() !== '' ||
      !!r.meeting ||
      !!r.dropoff;

/**
 * What Next does with the route in the form (Mohamad, 2026-12-25, Q341: his two points were saved, but the route was
 * still in the form and Next stopped). Nothing typed: it goes on. A complete route: it is added, or its change saved, as
 * "Add the route" does, and it goes on. Otherwise it stays, with what is missing.
 */
export type RouteOnNext =
  | { readonly kind: 'none' }
  | { readonly kind: 'add'; readonly routes: RouteDraft[] }
  | { readonly kind: 'problem'; readonly problem: RouteProblem };

export function routeOnNext(edit: RouteDraft, rides: RidesDraft): RouteOnNext {
  const saved = rides.routes.find((r) => r.id === edit.id);
  if (!routeTyped(edit, saved)) return { kind: 'none' };
  const problem = routeProblem(edit, rides.routes, rides);
  if (problem) return { kind: 'problem', problem };
  return { kind: 'add', routes: withRoute(rides.routes, edit.id, cleanRoute(edit)) };
}

/** Why a point can't be saved (the point screen): its words, its pin, and the pin in Jordan (Q303). */
export type PointProblem = 'words' | 'contact' | 'pin' | 'outside';

export function pointProblem(words: string, pin: Position | null): PointProblem | null {
  if (words.trim() === '') return 'words';
  if (contactInText(words)) return 'contact';
  if (!pin) return 'pin';
  if (!inJordan(pin)) return 'outside';
  return null;
}

const pointInput = (p: PointDraft | null): RoutePointInput | null =>
  p ? { words: p.words.trim(), lng: p.position[0], lat: p.position[1] } : null;

const pointDraft = (p: RoutePointInput | null): PointDraft | null =>
  p ? { words: p.words, position: [p.lng, p.lat] } : null;

/** The routes as the API takes them: prices only for the rides offered, in fils. */
export function routesInput(rides: RidesDraft): RouteInput[] {
  return rides.routes.map((r) => ({
    id: r.id,
    from: r.from.trim() || null,
    to: r.to.trim() || null,
    car_fils: wholeJodFils(r.car),
    seat_fils: wholeJodFils(r.seat),
    minutes: r.minutes,
    meeting: pointInput(r.meeting),
    dropoff: pointInput(r.dropoff),
  }));
}

/** A saved route as its boxes. */
export const routeDraftOf = (r: RouteInput): RouteDraft => ({
  id: r.id,
  from: r.from ?? '',
  to: r.to ?? '',
  car: jodText(r.car_fils),
  seat: jodText(r.seat_fils),
  minutes: r.minutes ?? NEW_ROUTE_MINUTES,
  meeting: pointDraft(r.meeting),
  dropoff: pointDraft(r.dropoff),
});

/** A saved listing's rides, routes and car as their boxes. */
export function ridesDraftOf(input: TransportInput | null | undefined): RidesDraft {
  if (!input) return NO_RIDES_DRAFT;
  return {
    privateRides: input.private_rides === true,
    sharedRides: input.shared_rides === true,
    routes: input.routes.map(routeDraftOf),
    passengers: input.passengers,
    largeBags: input.large_bags,
    smallBags: input.small_bags,
    features: [...input.features],
  };
}

/** A stepper's next value: from "not said", plus gives one and minus the least; then one step at a time. */
export function stepCount(value: number | null, by: 1 | -1, min: number, max: number): number {
  if (value === null) return by > 0 ? Math.max(min, 1) : min;
  return Math.min(max, Math.max(min, value + by));
}

/**
 * The bags each seat may bring on a shared ride (Q325, Mohamad's note of 2026-12-23): the car's bags ÷ its seats,
 * rounded up, while the departure has bags left.
 */
export function bagAllowance(rides: Pick<RidesDraft, 'passengers' | 'largeBags' | 'smallBags'>): {
  large: number;
  small: number;
} {
  const seats = rides.passengers ?? 0;
  if (seats === 0) return { large: 0, small: 0 };
  return { large: Math.ceil((rides.largeBags ?? 0) / seats), small: Math.ceil((rides.smallBags ?? 0) / seats) };
}

// ── Working hours (design board 8): each day on or off, from–to in 30-minute steps ──────────────────────────────

/** The days as the design lists them: the week starts on Sunday. */
export const WORK_DAYS: readonly WeekDay[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** A day's first hours when it is turned on, as the design starts: 07:00 to 21:00. */
export const WORK_FROM = 7 * 60;
export const WORK_TO = 21 * 60;
/** The last time a day can end: 23:30 (a time is written 00:00 to 23:59). */
const LAST_TIME = 23 * 60 + 30;

export const minutesOfTime = (time: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
export const timeOfMinutes = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** A new driver's week (the design's start): every day 07:00 to 21:00 but Friday. */
export function driverWeek(): WeekDraft {
  return Object.fromEntries(
    WEEK_DAYS.map((day) => [day, { open: day !== 'fri', from: timeOfMinutes(WORK_FROM), to: timeOfMinutes(WORK_TO) }]),
  ) as Record<WeekDay, DayDraft>;
}

/** A day turned on or off; on, it keeps its times, or takes 07:00 to 21:00. */
export function withDayOn(week: WeekDraft, day: WeekDay, open: boolean): WeekDraft {
  const d = week[day];
  const times = minutesOfTime(d.from) !== null && minutesOfTime(d.to) !== null;
  const next: DayDraft =
    open && !times ? { open, from: timeOfMinutes(WORK_FROM), to: timeOfMinutes(WORK_TO) } : { ...d, open };
  return { ...week, [day]: next };
}

/** A day's start or end, one 30-minute step earlier or later; the start stays at least 30 minutes before the end. */
export function withDayTime(week: WeekDraft, day: WeekDay, end: 'from' | 'to', by: 1 | -1): WeekDraft {
  const d = week[day];
  const from = minutesOfTime(d.from) ?? WORK_FROM;
  const to = minutesOfTime(d.to) ?? WORK_TO;
  const step = 30 * by;
  const next =
    end === 'from'
      ? { from: Math.min(to - 30, Math.max(0, from + step)), to }
      : { from, to: Math.min(LAST_TIME, Math.max(from + 30, to + step)) };
  return { ...week, [day]: { open: d.open, from: timeOfMinutes(next.from), to: timeOfMinutes(next.to) } };
}

/** How many days a week the driver works. */
export const workingDays = (week: WeekDraft): number => WEEK_DAYS.filter((day) => week[day].open).length;

// ── Check and send (design board 9) ──────────────────────────────────────────────────────────────────────────────

/** The steps of the new Driver's Add a listing, from 1 (the design's 8, then Check and send). */
export const RIDES_STEPS = [
  'rides',
  'routes',
  'vehicle',
  'features',
  'capacity',
  'languages',
  'about',
  'workhours',
  'check',
] as const;
export type RidesStep = (typeof RIDES_STEPS)[number];

export interface RidesCheck {
  /** Its line's key in provider.rides.check, with its values. */
  readonly key: string;
  readonly values: Readonly<Record<string, string | number>>;
  readonly ok: boolean;
  /** Orange ones stop the sending. */
  readonly blocking: boolean;
  readonly step: RidesStep;
  /** A line that opens another screen instead of a step: the provider's phone for visitors (C4.1, Q263). */
  readonly opens?: 'visitor_phone';
}

/** The lines of Check and send, in the design's order: each says what is there, or what is missing. */
export function ridesChecks(input: {
  readonly rides: RidesDraft;
  readonly name: string;
  readonly photos: number;
  readonly features: number;
  readonly included: number;
  readonly notIncluded: number;
  readonly languages: number;
  readonly description: string;
  readonly days: number;
  /** The shared departures coming (Stage H3): none is a reminder, not a stop (design board 9). */
  readonly departures: number;
  /** The provider has a phone for visitors: the API refuses to send a booked listing without it (C4.1, Q263). */
  readonly visitorPhone: boolean;
}): RidesCheck[] {
  const { rides } = input;
  const offered = rides.privateRides || rides.sharedRides;
  const which = rides.privateRides && rides.sharedRides ? 'both' : rides.privateRides ? 'private' : 'shared';
  const lacking = rides.routes.filter((r) => routeMissing(r, rides).length > 0).length;
  const description = input.description.trim();
  const words = description === '' ? 'empty' : contactInText(description) ? 'contact' : 'ok';
  const bags = (rides.largeBags ?? 0) + (rides.smallBags ?? 0);
  const carSaid = rides.passengers !== null && rides.largeBags !== null && rides.smallBags !== null;
  return [
    { key: offered ? `rides_${which}` : 'rides_none', values: {}, ok: offered, blocking: true, step: 'rides' },
    {
      key: rides.routes.length === 0 ? 'routes_none' : lacking > 0 ? 'routes_lacking' : 'routes_ok',
      values: { count: lacking > 0 ? lacking : rides.routes.length },
      ok: rides.routes.length > 0 && lacking === 0,
      blocking: true,
      step: 'routes',
    },
    {
      key: input.name.trim() === '' ? 'vehicle_none' : 'vehicle_ok',
      values: { vehicle: input.name.trim() },
      ok: input.name.trim() !== '',
      blocking: true,
      step: 'vehicle',
    },
    {
      key: input.photos >= PHOTOS_TO_SEND ? 'photos_ok' : 'photos_few',
      values: { count: input.photos, needed: PHOTOS_TO_SEND },
      ok: input.photos >= PHOTOS_TO_SEND,
      blocking: true,
      step: 'vehicle',
    },
    {
      key: 'features',
      values: { features: input.features, included: input.included, notIncluded: input.notIncluded },
      ok: true,
      blocking: false,
      step: 'features',
    },
    {
      key: carSaid ? 'capacity_ok' : 'capacity_none',
      values: {
        passengers: rides.passengers ?? 0,
        bags,
        large: rides.largeBags ?? 0,
        small: rides.smallBags ?? 0,
      },
      ok: carSaid,
      blocking: true,
      step: 'capacity',
    },
    {
      key: input.languages > 0 ? 'languages_ok' : 'languages_none',
      values: { count: input.languages },
      ok: input.languages > 0,
      blocking: true,
      step: 'languages',
    },
    {
      key: `description_${words}`,
      values: { count: description.length },
      ok: words === 'ok',
      blocking: true,
      step: 'about',
    },
    {
      key: input.days > 0 ? 'hours_ok' : 'hours_none',
      values: { count: input.days },
      ok: input.days > 0,
      blocking: true,
      step: 'workhours',
    },
    // Shared rides need departures before visitors can book seats (design board 9): a reminder, not a stop.
    ...(rides.sharedRides
      ? [
          {
            key: input.departures > 0 ? 'departures_ok' : 'departures_none',
            values: { count: input.departures },
            ok: input.departures > 0,
            blocking: false,
            step: 'workhours',
          } satisfies RidesCheck,
        ]
      : []),
    // Only while it is missing (H1 try-out, 2026-12-24: every line was ticked, then the send was refused for it).
    ...(input.visitorPhone
      ? []
      : [
          {
            key: 'phone_none',
            values: {},
            ok: false,
            blocking: true,
            step: 'check',
            opens: 'visitor_phone',
          } satisfies RidesCheck,
        ]),
  ];
}

// ── Shared departures (design board 8; Stage H3, Q312, Q314, Q323, Q324, Q332, Q340 B) ──────────────────────────────

/** The routes visitors book seats on: shared rides offered, with a seat price, its time and both points. */
export const seatRouteDrafts = (rides: RidesDraft): RouteDraft[] =>
  rides.sharedRides
    ? rides.routes.filter((r) => wholeJodFils(r.seat) !== null && r.meeting !== null && r.dropoff !== null)
    : [];

/** A new departure as typed: its route, its day, the time it leaves (minutes), its fewest passengers, its deadline. */
export interface DepartureDraft {
  readonly routeId: string | null;
  readonly day: string;
  readonly time: number;
  readonly min: number;
  /** Decided this many hours before it leaves (6 to 72, every 6). */
  readonly decide: number;
}

const weekDayOfDay = (day: string): WeekDay => WORK_DAYS[new Date(`${day}T12:00:00Z`).getUTCDay()] ?? 'sun';

/** A day's working hours in minutes, or null when the driver does not work that day (design board 8). */
export function workHoursOn(week: WeekDraft, day: string): { readonly from: number; readonly to: number } | null {
  const d = week[weekDayOfDay(day)];
  const from = minutesOfTime(d.from);
  const to = minutesOfTime(d.to);
  return d.open && from !== null && to !== null && to > from ? { from, to } : null;
}

/** The time a departure leaves, one 30-minute step earlier or later, within the day (00:00 to 23:30). */
export const stepDepartureTime = (minutes: number, by: 1 | -1): number =>
  Math.min(LAST_TIME, Math.max(0, minutes + by * 30));

/** A day's first working time for a new departure, or 09:00 when the driver does not work it. */
export const departureTimeOn = (week: WeekDraft, day: string): number => workHoursOn(week, day)?.from ?? 9 * 60;

/** The next days from tomorrow, the first the driver works: where a new departure starts (null: none in a year). */
export function firstWorkingDay(week: WeekDraft, today: string): string | null {
  for (let i = 1; i <= 366; i++) {
    const day = addDays(today, i);
    if (workHoursOn(week, day)) return day;
  }
  return null;
}

/** A departure that keeps the car: waiting for its passengers or running (a cancelled one no longer does). */
export const keepsCar = (d: Pick<DepartureView, 'status'>): boolean => d.status !== 'cancelled';

/** The departures still to leave that keep the car: Check and send counts them (design board 9). */
export const comingDepartures = (departures: readonly DepartureView[], at: Date): number =>
  departures.filter((d) => keepsCar(d) && Date.parse(d.starts_at) > at.getTime()).length;

/** Why a new departure can't be added, checked on the phone first in the design's words; the API checks again. */
export type DepartureProblem =
  | { readonly kind: 'no_route' }
  | { readonly kind: 'not_working_day' }
  | { readonly kind: 'outside_hours'; readonly from: number; readonly to: number }
  | { readonly kind: 'too_late' }
  | { readonly kind: 'deadline_passed' }
  | { readonly kind: 'car_busy'; readonly with: DepartureView };

export function departureDraftProblem(
  draft: DepartureDraft,
  week: WeekDraft,
  routes: readonly RouteDraft[],
  departures: readonly DepartureView[],
  at: Date,
): DepartureProblem | null {
  const route = routes.find((r) => r.id === draft.routeId);
  if (!route) return { kind: 'no_route' };
  const hours = workHoursOn(week, draft.day);
  if (!hours) return { kind: 'not_working_day' };
  if (draft.time < hours.from || draft.time >= hours.to) return { kind: 'outside_hours', ...hours };
  const startsAt = startsAtOf(draft.day, timeOfMinutes(draft.time));
  if (startsAt.getTime() <= at.getTime()) return { kind: 'too_late' };
  if (decidesAtOf(startsAt, draft.decide).getTime() <= at.getTime()) return { kind: 'deadline_passed' };
  // The one car (Q314, Q324): each departure keeps it for twice its route's time, the trip and the way back.
  const start = startsAt.getTime();
  const end = start + RIDE_KEEPS_ROUTES * route.minutes * 60_000;
  const clash = departures.find((d) => keepsCar(d) && Date.parse(d.starts_at) < end && Date.parse(d.ends_at) > start);
  return clash ? { kind: 'car_busy', with: clash } : null;
}

/** What the car can't go below while departures are coming (the API refuses it too): their seats and bags booked. */
export function bookedOnDepartures(
  departures: readonly DepartureView[],
  at: Date,
): {
  readonly seats: number;
  readonly large: number;
  readonly small: number;
} {
  const coming = departures.filter((d) => keepsCar(d) && Date.parse(d.starts_at) > at.getTime());
  const most = (pick: (d: DepartureView) => number) => Math.max(0, ...coming.map(pick));
  return { seats: most((d) => d.booked), large: most((d) => d.large_booked), small: most((d) => d.small_booked) };
}
