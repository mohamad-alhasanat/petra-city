// The new Driver's own boxes as typed (Stage H; Mohamad, 2026-12-21 to 2026-12-24, Q303–Q339, design approved
// 2026-12-24): the rides offered, the routes with their prices, the time each takes and its two points, the car's
// passengers and bags, its features, its working hours in 30-minute steps, and what Check and send lists. Pure, so it is
// tested without a phone.
import {
  MAX_ROUTE_MINUTES,
  MAX_ROUTES,
  MIN_ROUTE_MINUTES,
  PHOTOS_TO_SEND,
  ROUTE_MINUTES_STEP,
  WEEK_DAYS,
  contactInText,
  inJordan,
  newVersionId,
} from '@petra-city/shared';
import type { Position, RouteInput, RoutePointInput, TransportInput, WeekDay } from '@petra-city/shared';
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
