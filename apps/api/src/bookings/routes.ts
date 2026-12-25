// Bookings (C2.1, Mohamad 2026-11-10; Q104–Q118) and paying for them (Part 6, Mohamad approved 2026-11-17; Q105 A,
// Q152 A, Q153 A):
//
//   GET  /bookings/open                       whether booking is switched on for this visitor (off for real visitors
//                                             until the real payment company, Q109; on for the named accounts, Q153 A)
//   GET  /bookings/times?listing=&day=        a bookable listing's start times that day, with the places left
//   GET  /stays/availability?check_in=&nights=&rooms=&adults=&ages=&listing=
//                                             places to stay on those dates (Stage F9, Q169): each room type's rooms
//                                             left and price, the rooms suggested for the party and their total
//   POST /plans/check                         a trip plan's bookings checked in one request (Stage G1, no account):
//                                             times and places left, a stay's rooms, prices for the party
//   GET  /bookings/departures?listing=&route= a route's shared departures that take seats now (Stage H3), with the
//                                             seats and bags left, read live
//   POST /account/bookings                    book: a listing, a day, a start time and how many; it waits for its
//                                             payment, its places kept for 15 minutes (Q152 A)
//   POST /account/bookings/:id/pay            the payment page for it (the sandbox's, payments/sandbox.ts); a new page
//                                             each time, until the 15 minutes run out
//   GET  /account/bookings                    the visitor's bookings (not the ones never paid)
//   GET  /account/bookings/:id                one of them, with its payments and receipts
//   POST /account/bookings/:id/cancel         the visitor cancels: paid back by the rules (Q79); one still being paid
//                                             is left, and its places go back at once
//
// The provider's side (confirm, decline, cancel, check-in; C2.2) is in provider.ts, the dashboard's in admin.ts.
//
// A booking is checked against the listing's published rules (C1): the day is from today to a year ahead (Q114) and not
// marked sold out or not operating (B2); the start time is one of its version's (or every 30 minutes in its opening
// hours, Q113) and not later than its "book until"; who's coming (Stage F5, versions.ts: an adult at least, a group no
// bigger than its size, a booking no bigger than its most) fits the places left at that time (Q112): people, or one
// place for a group (Q196). The total, its lines and the cancellation rule are kept as booked. Once paid it is confirmed at once when the listing says
// "Confirm instantly" (Q106); otherwise the provider has 24 hours from the payment, or until the start if sooner, and
// an unanswered booking expires (Q107). Only then are the visitor and the provider told, in Notifications and by email
// (Q98), with the visitor's receipt (Q103). The provider never sees a booking that was not paid.
import { randomInt } from 'node:crypto';
import express from 'express';
import type { Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  BOOKING_CODE_LETTERS,
  BookingRequestSchema,
  PlanCheckRequestSchema,
  StaySearchQuerySchema,
  agesWelcome,
  checkOutOf,
  cribsFor,
  nightsBetween,
  readyRooms,
  stayBookableUntil,
  stayCancellationOf,
  stayEndsAt,
  stayFitProblem,
  stayNights,
  stayOf,
  stayQuote,
  stayStartsAt,
  stayTakesBookings,
  HOLDS_PLACES,
  PAY_HOLD_MIN,
  bookableDay,
  asksAges,
  bookingRulesOf,
  bookingSplit,
  contactsCloseAt,
  cancellationOf,
  childAgesOf,
  freeUntilOf,
  isUlid,
  newId,
  partyProblem,
  payByOf,
  petraDate,
  quoteOf,
  startTimesOn,
  startsAtOf,
  stillBookable,
  TRIP_DIRECTIONS,
  busiestWithin,
  earliestBack,
  hoursRange,
  isBookedService,
  isRoutesService,
  isTransfer,
  keptMinutes,
  mostSeats,
  carRoutesOf,
  departureOpen,
  departureRuns,
  seatProblems,
  seatQuote,
  seatRoutesOf,
  rideKeptMinutes,
  rideProblems,
  rideQuote,
  ridesBookable,
  transportBookable,
  transportOf,
  tripEnds,
  tripProblems,
  tripQuote,
  vehicleFree,
  vehicleReady,
  versionById,
  versionReady,
  versionsOf,
  visitorRefundFor,
  serviceEndOf,
  contactsShown,
} from '@petra-city/shared';
import type {
  BookedParty,
  Booking,
  BookingCancellation,
  BookingRequest,
  BookingRules,
  BookingTime,
  BookingTimesView,
  BookingView,
  BookingsOpenView,
  ContactView,
  DepartureView,
  FieldProblem,
  HoursInput,
  KeptWindow,
  ListingType,
  LocalizedText,
  MyBookingsView,
  NotificationKind,
  Party,
  PayStartView,
  PlanCheckAnswer,
  PlanCheckItem,
  PlanCheckView,
  Payment,
  RideDeparturesView,
  TransportDeparture,
  RoomPick,
  Route,
  StayAnswers,
  StayAvailabilityView,
  StayOffer,
  TransportAnswers,
  TripDirection,
  Vehicle,
  Version,
} from '@petra-city/shared';
import { notify } from '../accounts/notifications.ts';
import { myAccount, requireAccount, signedInAccount } from '../accounts/sessions.ts';
import type { SignedInAccount } from '../accounts/sessions.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow, parseJson, toRow } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer, MailMessage } from '../mail.ts';
import {
  cancelPending,
  paymentViews,
  paymentsOf,
  paymentsOfBooking,
  refundBooking,
  startCharge,
} from '../payments/payments.ts';
import { providerPaused } from '../providers/paused.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import * as emails from './emails.ts';
import type { MailBooking } from './emails.ts';
import {
  KEEPS_CAR,
  NO_SEATS_HELD,
  carAnswersOf,
  departureView,
  departureViews,
  departureWindows,
  heldSeats,
  loadOf,
  readDeparture,
} from './departures.ts';
import { closedPlaces, roomLeft, roomsKept, roomsTaken, stayOffer } from './stays.ts';
import type { StayListing } from './stays.ts';

export interface BookingDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /**
   * Booking is switched on for everyone: on for local development, off on the server until the real payment company
   * (Q102, Q109).
   */
  readonly open: boolean;
  /** The accounts (emails, lower case) that can book and pay in the sandbox while booking is off (Q153 A). */
  readonly testers?: readonly string[];
  /** The content pack: its shared departures file follows each departure decided at its deadline (Stage H3). */
  readonly pack?: PackBuilder | null;
}

/** A listing that can be booked now, with what a booking keeps from its published copy. */
interface Bookable {
  readonly id: string;
  /** Its table: a Things To Do listing or a tour, a transport trip (Stage F7), or a place to stay (Stage F9). */
  readonly type: 'activities' | 'amenities' | 'places';
  readonly name: string;
  readonly rules: BookingRules & { readonly book_until_hours: number };
  readonly hours: HoursInput | null;
  /** Its versions (Stage F5): the first is the listing's own. */
  readonly versions: readonly Version[];
  /** Booking asks adults, children and infants (Q197). */
  readonly agesAsked: boolean;
  readonly cancellation: BookingCancellation;
  readonly meetingPoint: string | null;
  readonly lng: number | null;
  readonly lat: number | null;
  readonly provider: { readonly id: string; readonly accountId: string; readonly name: string; readonly email: string };
  /** A transport trip's service, ends and vehicles (Stage F7, Q212–Q218); null for an activity. */
  readonly transport: TransportAnswers | null;
  /** A place to stay's check-in and check-out, house rules and room types (Stages F8, F9); null for the others. */
  readonly stay: StayAnswers | null;
}

/**
 * A place to stay's booking rules (Stage F9; Q230): no start times, places or meeting point; Confirm instantly, and its
 * last booking for a night (0: until check-in closes; or 6, 24 or 48 hours before check-in).
 */
const stayRulesOf = (pd: Record<string, unknown>): BookingRules & { readonly book_until_hours: number } => ({
  timing: 'start_times',
  start_times: [],
  book_until_hours: typeof pd.book_until_hours === 'number' ? pd.book_until_hours : 0,
  max_guests: null,
  instant_confirm: pd.instant_confirm === true,
  meeting_point: null,
  places: null,
});

type Row = Record<string, unknown>;

const english = (value: unknown): string | null =>
  value && typeof value === 'object' ? ((value as LocalizedText).en ?? null) : typeof value === 'string' ? value : null;

/** A version's start times on a day: its own, in the listing's timing (or every 30 minutes in the opening hours). */
const versionTimes = (listing: Bookable, v: Version, day: string): string[] =>
  startTimesOn({ ...listing.rules, start_times: v.start_times }, listing.hours, v.duration_min, day);

/**
 * The listing as the app shows it (its published copy), when it can be booked: it has its booking rules, a price that
 * gives a total (Q111), and its provider is approved. Things To Do and Tour Guides (Q104), and transport trips with a
 * service booked in the app and a ready vehicle (Stage F7, Q213).
 */
async function bookable(db: Knex, listingId: string, now: Date): Promise<Bookable | null> {
  if (!isUlid(listingId)) return null;
  type Row = { id: string; provider_id: string | null; published_data: unknown };
  const columns = ['id', 'provider_id', 'published_data'];
  const activity = (await db('activities').where({ id: listingId }).first(columns)) as Row | undefined;
  const service = activity
    ? undefined
    : ((await db('amenities').where({ id: listingId, type: 'transport' }).first(columns)) as Row | undefined);
  // A place to stay (Stage F9).
  const place =
    activity || service
      ? undefined
      : ((await db('places').where({ id: listingId, category: 'accommodation' }).first(columns)) as Row | undefined);
  const row = activity ?? service ?? place;
  const type = activity ? 'activities' : service ? 'amenities' : 'places';
  if (!row?.published_data || !row.provider_id) return null;
  const pd = parseJson(row.published_data) as Record<string, unknown>;
  // A place to stay is booked once it has check-in, check-out and a ready room type, with its own booking settings.
  const stay = type === 'places' ? stayOf(pd) : null;
  const rules = type === 'places' ? (stayTakesBookings(stay) ? stayRulesOf(pd) : null) : bookingRulesOf(pd);
  if (!rules || rules.book_until_hours === null) return null;
  const versions = type === 'activities' ? versionsOf(pd) : [];
  const transport = type === 'amenities' ? transportOf(pd) : null;
  if (type === 'activities' && !versions.some(versionReady)) return null;
  // A trip booked the Stage F7 way, or the new Driver's rides on its routes (Stage H2).
  if (type === 'amenities' && !transportBookable(transport) && !ridesBookable(transport)) return null;
  const provider = (await db('providers')
    .join('accounts', 'accounts.id', 'providers.account_id')
    .where('providers.id', row.provider_id)
    .first(
      'providers.id',
      'providers.account_id',
      'providers.status',
      'providers.business_name',
      'providers.profile_published',
      'accounts.email',
    )) as
    | {
        id: string;
        account_id: string;
        status: string;
        business_name: string;
        profile_published: unknown;
        email: string;
      }
    | undefined;
  if (!provider || provider.status !== 'approved') return null;
  // Its listings are out of the app until a licence document is checked (Stage F6, Q173).
  if (await providerPaused(db, provider.id, now)) return null;
  const profile = provider.profile_published
    ? (parseJson(provider.profile_published) as { display_name?: string })
    : null;
  // A trip has no meeting point nor pin: the visitor says where they are picked up (Q214). A place to stay has its pin.
  const activityPin = type === 'activities';
  const pinned = type !== 'amenities';
  return {
    id: row.id,
    type,
    name: english(type === 'activities' ? pd.title : pd.name) ?? '',
    rules: { ...rules, book_until_hours: rules.book_until_hours },
    hours: (pd.hours ?? null) as HoursInput | null,
    versions,
    agesAsked: type === 'activities' && asksAges(versions, childAgesOf(pd)),
    cancellation: type === 'places' ? stayCancellationOf(pd) : cancellationOf(pd),
    meetingPoint: activityPin ? english(rules.meeting_point) : null,
    lng: pinned && typeof pd.lng === 'number' ? pd.lng : null,
    lat: pinned && typeof pd.lat === 'number' ? pd.lat : null,
    provider: {
      id: provider.id,
      accountId: provider.account_id,
      name: profile?.display_name || provider.business_name,
      email: provider.email,
    },
    transport,
    stay,
  };
}

/** The day is marked sold out or not operating in the provider's calendar (B2). */
export async function dayMarked(
  db: Knex,
  listing: { readonly id: string; readonly type: ListingType },
  day: string,
): Promise<boolean> {
  const mark = await db('listing_availability')
    .where({ listing_type: listing.type, listing_id: listing.id, day })
    .first();
  return mark !== undefined;
}

/**
 * The places already taken in a version at that time (or that day, for "any time in opening hours"), by bookings that
 * hold them: being paid (for its 15 minutes), waiting for the provider, confirmed or checked in. A group holds one
 * (Q196); a booking made before F5 holds its guests, in the listing's first version.
 */
async function placesTaken(
  db: Knex,
  listing: Bookable,
  versionId: string | null,
  day: string,
  time: string,
): Promise<number> {
  const query = db('bookings')
    .where({ listing_type: 'activities', listing_id: listing.id, day })
    .whereIn('status', HOLDS_PLACES);
  if (versionId === null) query.whereNull('version_id');
  else query.andWhere({ version_id: versionId });
  if (listing.rules.timing === 'start_times') query.andWhere({ start_time: time });
  const row = (await query.sum({ n: 'places_used' }).first()) as { n: number | string | null } | undefined;
  return Number(row?.n ?? 0);
}

/** A version's start times on a day, with the places left at each; none when it cannot be booked. */
async function timesOf(db: Knex, listing: Bookable, v: Version, day: string, at: Date): Promise<BookingTime[]> {
  if (!versionReady(v) || v.places === null) return [];
  const times: BookingTime[] = [];
  for (const time of versionTimes(listing, v, day)) {
    const left = Math.max(0, v.places - (await placesTaken(db, listing, v.id, day, time)));
    const late = !stillBookable(startsAtOf(day, time), listing.rules.book_until_hours, at);
    times.push({ time, left, closed: late ? 'too_late' : left === 0 ? 'full' : null });
  }
  return times;
}

// ── Transport trips (Stage F7) ──────────────────────────────────────────────────────────────────

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const clockMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/**
 * The windows keeping one of a listing's vehicles (Q216): its bookings that hold it (being paid for, for 15 minutes;
 * waiting for the driver; confirmed; checked in) and overlap [from, to). With no vehicle named, the new Driver's one car
 * (Stage H2): every booking of the listing, whatever its route, and its shared departures, booked or not (Stage H3).
 */
export async function keptWindows(
  db: Knex,
  listingId: string,
  vehicleId: string | null,
  from: Date,
  to: Date,
): Promise<KeptWindow[]> {
  const rows = (await db('bookings')
    .where({
      listing_type: 'amenities',
      listing_id: listingId,
      ...(vehicleId === null ? {} : { version_id: vehicleId }),
    })
    .whereIn('status', HOLDS_PLACES)
    .whereNotNull('ends_at')
    .andWhere('starts_at', '<', toDbTime(to))
    .andWhere('ends_at', '>', toDbTime(from))
    .select('starts_at', 'ends_at')) as { starts_at: unknown; ends_at: unknown }[];
  const kept = rows.map((r) => ({
    start: Date.parse(fromDbTime(String(r.starts_at))),
    end: Date.parse(fromDbTime(String(r.ends_at))),
  }));
  return vehicleId === null ? [...kept, ...(await departureWindows(db, listingId, from, to))] : kept;
}

/** What a trip's times depend on: its direction, its hours (by the hour, Q217), and a return's time out. */
interface TripQuery {
  readonly direction: TripDirection;
  readonly hours: number | null;
  readonly out: string | null;
}

/** The trip query of GET /bookings/times, read safely: anything else reads as the plain trip. */
function tripQueryOf(query: Readonly<Record<string, unknown>>, answers: TransportAnswers): TripQuery {
  const range = hoursRange(answers);
  const hours = Number(query.hours);
  const out = String(query.out ?? '');
  return {
    direction: TRIP_DIRECTIONS.includes(query.direction as TripDirection) ? (query.direction as TripDirection) : 'out',
    hours:
      answers.service === 'by_hour'
        ? Number.isInteger(hours) && hours >= range.min && hours <= range.max
          ? hours
          : range.min
        : null,
    out: answers.service === 'return' && /^([01]\d|2[0-3]):[0-5]\d$/.test(out) ? out : null,
  };
}

/**
 * A vehicle's pickup times on a day (Q215), each with how many of it are free for the whole trip (Q216): the times out
 * (a return's kept at least until its earliest time back), or, given a return's time out, its times back (from the
 * moment the visitor can have arrived, the same day).
 */
async function tripTimesOf(
  db: Knex,
  listing: Bookable,
  vehicle: Vehicle,
  day: string,
  at: Date,
  query: TripQuery,
): Promise<BookingTime[]> {
  const answers = listing.transport;
  if (!answers || !vehicleReady(vehicle) || vehicle.count === null) return [];
  const count = vehicle.count;
  const back = answers.service === 'return' && query.out !== null;
  const dayStart = startsAtOf(day, '00:00').getTime();
  // Every booking of this vehicle that can touch the day's trips: none keeps it longer than a day.
  const windows = await keptWindows(
    db,
    listing.id,
    vehicle.id,
    new Date(dayStart - DAY_MS),
    new Date(dayStart + 2 * DAY_MS),
  );
  const times: BookingTime[] = [];
  for (const time of startTimesOn(listing.rules, listing.hours, null, day)) {
    const pickup = back && query.out !== null ? query.out : time;
    if (back && clockMinutes(time) < (earliestBack(answers, pickup) ?? Number.POSITIVE_INFINITY)) continue;
    const kept = back
      ? keptMinutes(answers, pickup, { back_time: time })
      : answers.service === 'return'
        ? 2 * (answers.drive_min ?? 0)
        : keptMinutes(answers, time, { hours: query.hours });
    if (kept === null) continue;
    const start = startsAtOf(day, pickup).getTime();
    const left = Math.max(0, count - busiestWithin(windows, start, start + kept * MINUTE_MS));
    const late = !stillBookable(new Date(start), listing.rules.book_until_hours, at);
    times.push({ time, left, closed: late ? 'too_late' : left === 0 ? 'full' : null });
  }
  return times;
}

/**
 * A route's pickup times on a day (Stage H2, design board 16): every 30 minutes in the driver's working hours. Each ride
 * keeps the one car for twice the route's time, the trip and the way back, so a time is taken (`full`) while another
 * ride, on any route, keeps the car then. A ride can be booked up to its pickup (Q338).
 */
async function rideTimesOf(db: Knex, listing: Bookable, route: Route, day: string, at: Date): Promise<BookingTime[]> {
  const kept = rideKeptMinutes(route) * MINUTE_MS;
  if (kept <= 0) return [];
  const dayStart = startsAtOf(day, '00:00').getTime();
  // Every booking that can touch the day's rides: none keeps the car longer than a day (12 hours each way at most).
  const windows = await keptWindows(db, listing.id, null, new Date(dayStart - DAY_MS), new Date(dayStart + 2 * DAY_MS));
  const times: BookingTime[] = [];
  for (const time of startTimesOn(listing.rules, listing.hours, null, day)) {
    const start = startsAtOf(day, time).getTime();
    const left = busiestWithin(windows, start, start + kept) > 0 ? 0 : 1;
    const late = !stillBookable(new Date(start), listing.rules.book_until_hours, at);
    times.push({ time, left, closed: late ? 'too_late' : left === 0 ? 'full' : null });
  }
  return times;
}

/** A booking code no booking has yet. */
async function newCode(db: Knex): Promise<string> {
  for (let i = 0; i < 20; i += 1) {
    const code = `PC-${Array.from({ length: 4 }, () => BOOKING_CODE_LETTERS[randomInt(BOOKING_CODE_LETTERS.length)]).join('')}`;
    if (!(await db('bookings').where({ code }).first('id'))) return code;
  }
  throw new Error('No free booking code after 20 tries');
}

/**
 * A booking's version and who's coming, as booked, with the last moment to cancel for free (Stage F5), and a transport
 * booking's trip with when its vehicle is free again (Stage F7).
 */
export const partyView = (b: Booking, departure: DepartureView | null = null): BookedParty => ({
  version_name: b.version_name,
  adults: b.adults,
  children: b.children,
  infants: b.infants,
  lines: b.lines,
  cancellation: b.cancellation,
  free_until: freeUntilOf(b.cancellation, new Date(b.starts_at))?.toISOString() ?? null,
  // Seats on a shared departure (Stage H3): the departure as it stands now.
  trip: b.trip ? { ...b.trip, kept_until: b.ends_at, ...(b.departure_id ? { departure } : {}) } : null,
  stay: b.stay,
});

export const bookingView = (
  b: Booking,
  payments: readonly Payment[] = [],
  contact: ContactView | null = null,
  departure: DepartureView | null = null,
): BookingView => ({
  ...partyView(b, departure),
  id: b.id,
  code: b.code,
  status: b.status,
  listing_id: b.listing_id,
  listing_name: b.listing_name,
  provider_name: b.provider_name,
  day: b.day,
  start_time: b.start_time,
  starts_at: b.starts_at,
  guests: b.guests,
  price_fils: b.price_fils,
  price_unit: b.price_unit,
  total_fils: b.total_fils,
  pay_by: b.status === 'paying' ? payByOf(new Date(b.created_at)).toISOString() : null,
  payments: paymentViews(payments),
  meeting_point: b.meeting_point,
  lng: b.lng,
  lat: b.lat,
  instant: b.instant,
  reply_by: b.reply_by,
  cancelled_by: b.cancelled_by,
  cancel_reason: b.cancel_reason,
  refund: b.refund,
  checked_in_at: b.checked_in_at,
  created_at: b.created_at,
  contacts: { contact, opens_at: b.contacts_open_at, closes_at: b.contacts_close_at },
  no_show: b.no_show_at !== null,
});

export const readBooking = (row: Record<string, unknown>) => fromRow<Booking>('bookings', row);

/**
 * The shared departures of these bookings' seats (Stage H3), by id, each as it stands now: its status, its seats and
 * bags booked and left, read with the listing's car as visitors book it.
 */
export async function departuresOf(db: Knex, bookings: readonly Booking[]): Promise<Map<string, DepartureView>> {
  const ids = [...new Set(bookings.map((b) => b.departure_id).filter((id): id is string => id !== null))];
  const views = new Map<string, DepartureView>();
  if (ids.length === 0) return views;
  const departures = ((await db('transport_departures').whereIn('id', ids).select('*')) as Row[]).map(readDeparture);
  const listings = (await db('amenities')
    .whereIn('id', [...new Set(departures.map((d) => d.listing_id))])
    .select('id', 'details', 'published_data')) as Row[];
  const answers = new Map(listings.map((r) => [String(r.id), carAnswersOf(r)]));
  const held = await heldSeats(db, ids);
  for (const d of departures) {
    const car = answers.get(d.listing_id);
    if (car) views.set(d.id, departureView(d, car, held.get(d.id) ?? NO_SEATS_HELD));
  }
  return views;
}

/** A booking's departure among these, or null (every booking but seats). */
const departureIn = (departures: ReadonlyMap<string, DepartureView>, b: Booking): DepartureView | null =>
  b.departure_id ? (departures.get(b.departure_id) ?? null) : null;

/**
 * The provider's side of bookings' contact details, while they show (C4, Q262–Q264): the name the booking keeps and
 * their phone for visitors. A provider who has not added one yet shows nothing (Q263): the visitor asks Petra City.
 */
async function providerContacts(db: Knex, bookings: readonly Booking[], at: Date): Promise<Map<string, ContactView>> {
  const shown = bookings.filter((b) => b.provider_id !== null && contactsShown(b, at));
  if (shown.length === 0) return new Map();
  const ids = [...new Set(shown.map((b) => b.provider_id as string))];
  const phones = new Map(
    (
      (await db('providers').whereIn('id', ids).select('id', 'visitor_phone')) as {
        id: string;
        visitor_phone: string | null;
      }[]
    ).map((p) => [p.id, p.visitor_phone]),
  );
  const contacts = new Map<string, ContactView>();
  for (const b of shown) {
    const phone = phones.get(b.provider_id as string);
    if (phone) contacts.set(b.id, { name: b.provider_name ?? '', phone });
  }
  return contacts;
}

/**
 * The visitor's phone leaves a booking once its contact details have closed (3 days after the service ends) or can no
 * longer open (it was cancelled, declined, expired or never paid) (C4, Q264; the Privacy Policy). Their account keeps
 * its own copy until they change it.
 */
export async function forgetVisitorPhones(db: Knex, at: Date): Promise<void> {
  await db('bookings')
    .whereNotNull('visitor_phone')
    .andWhere((q) =>
      q
        .where('contacts_close_at', '<=', toDbTime(at))
        .orWhereIn('status', ['cancelled', 'declined', 'expired', 'unpaid']),
    )
    .update({ visitor_phone: null });
}

/** One booking as its visitor sees it, with its payments and, once they open, the provider's contact details. */
const visitorView = async (db: Knex, b: Booking, at: Date): Promise<BookingView> =>
  bookingView(
    b,
    await paymentsOfBooking(db, b.id),
    (await providerContacts(db, [b], at)).get(b.id) ?? null,
    departureIn(await departuresOf(db, [b]), b),
  );

/** Sends an email when there is a mail program; a failure is logged, never shown to the person. */
export async function send(mailer: Mailer | null | undefined, message: MailMessage | null): Promise<void> {
  if (!mailer || !message) return;
  try {
    await mailer(message);
  } catch (error) {
    console.error('Booking email not sent:', error);
  }
}

export const emailOf = async (db: Knex, accountId: string | null): Promise<string | null> => {
  if (!accountId) return null;
  const row = (await db('accounts').where({ id: accountId }).first('email')) as { email: string } | undefined;
  return row?.email ?? null;
};
const providerAccountOf = async (db: Knex, providerId: string | null): Promise<string | null> => {
  if (!providerId) return null;
  const row = (await db('providers').where({ id: providerId }).first('account_id')) as
    { account_id: string } | undefined;
  return row?.account_id ?? null;
};

/** The booking with its price unit's words, as the choice list names it now ("Per Family"), for its emails. */
export async function mailBooking(db: Knex, b: Booking): Promise<MailBooking> {
  // Seats on a shared departure (Stage H3): whether it runs yet, its fewest passengers and its deadline.
  const departure = b.departure_id ? departureIn(await departuresOf(db, [b]), b) : null;
  const withDeparture = departure ? { departure } : {};
  if (!b.price_unit) return { ...b, ...withDeparture };
  const row = (await db('options').where({ list: 'price_unit', value: b.price_unit }).first('label')) as
    { label: unknown } | undefined;
  return { ...b, unit_label: row ? english(parseJson(row.label)) : null, ...withDeparture };
}

/** Leaves a booking notification in an account's inbox, with the provider's reason if any; it opens the booking. */
export const tell = (
  db: Knex,
  accountId: string | null,
  kind: NotificationKind,
  b: Booking,
  at: Date,
  note: string | null = null,
) =>
  accountId
    ? notify(db, accountId, { kind, subject: b.listing_name, note, target_type: 'booking', target_id: b.id }, at)
    : null;

/**
 * A booking was paid (payments/sandbox.ts): now it is one. The visitor and the provider are told, in Notifications and
 * by email (Q98), and the visitor gets the receipt (Q103).
 */
export async function tellBooked(
  db: Knex,
  b: Booking,
  paid: Payment,
  at: Date,
  mailer: Mailer | null | undefined,
): Promise<void> {
  const mail = await mailBooking(db, b);
  const providerAccount = await providerAccountOf(db, b.provider_id);
  const instant = b.status === 'confirmed';
  await tell(db, b.account_id, instant ? 'booking_confirmed' : 'booking_waiting', b, at);
  await tell(db, providerAccount, instant ? 'booking_new' : 'booking_request', b, at);
  const visitorEmail = await emailOf(db, b.account_id);
  if (visitorEmail) {
    await send(mailer, (instant ? emails.visitorConfirmed : emails.visitorWaiting)(visitorEmail, mail, paid));
    await send(mailer, emails.receipt(visitorEmail, mail, paid));
  }
  const providerEmail = await emailOf(db, providerAccount);
  await send(
    mailer,
    providerEmail ? (instant ? emails.providerNew : emails.providerRequest)(providerEmail, mail) : null,
  );
}

/**
 * Pays a booking back in full (Q79) and emails the visitor each refund's receipt (Q103). Nothing when nothing was paid
 * (bookings made before payments).
 */
export async function refundAndTell(db: Knex, b: Booking, at: Date, mailer: Mailer | null | undefined): Promise<void> {
  const refunds = await refundBooking(db, b.id, at);
  await emailRefunds(db, b, refunds, mailer);
}

/** Emails the visitor the receipts of refunds already made (Q103). */
export async function emailRefunds(
  db: Knex,
  b: Booking,
  refunds: readonly Payment[],
  mailer: Mailer | null | undefined,
): Promise<void> {
  if (refunds.length === 0 || !mailer) return;
  const email = await emailOf(db, b.account_id);
  if (!email) return;
  const payments = await paymentsOfBooking(db, b.id);
  const mail = await mailBooking(db, b);
  for (const refund of refunds) {
    const charge = payments.find((p) => p.id === refund.refund_of);
    await send(mailer, emails.refundReceipt(email, mail, refund, charge?.receipt_no ?? null));
  }
}

/**
 * Bookings not paid within their 15 minutes (Q152 A) are not paid: their places go back to others, and the payment
 * page stops working. Nothing was charged, and nobody is told (the visitor sees it in the app).
 */
export async function lapseUnpaid(db: Knex, at: Date): Promise<number> {
  const since = new Date(at.getTime() - PAY_HOLD_MIN * 60 * 1000);
  const due = (await db('bookings')
    .where({ status: 'paying' })
    .andWhere('created_at', '<=', toDbTime(since))
    .select('id')) as { id: string }[];
  let lapsed = 0;
  for (const { id } of due) {
    const changed = await db('bookings')
      .where({ id, status: 'paying' })
      .update({ status: 'unpaid', ended_at: toDbTime(at), updated_at: toDbTime(at) });
    if (changed !== 1) continue;
    lapsed += 1;
    await cancelPending(db, id, at);
  }
  return lapsed;
}

/**
 * Expires the bookings the provider did not answer in time (Q107): cancelled with a full refund; the visitor and the
 * provider are told. Also ends the bookings not paid in time (lapseUnpaid), and decides the shared departures whose
 * deadline has come (settleDepartures, Stage H3; the content pack's departures file follows when `pack` is given).
 * Run before bookings are read, and at most once a minute on other requests. Returns how many bookings expired and
 * departures were decided.
 */
export async function expireBookings(
  db: Knex,
  at: Date,
  mailer?: Mailer | null,
  pack?: PackBuilder | null,
): Promise<number> {
  await lapseUnpaid(db, at);
  await forgetVisitorPhones(db, at);
  const decided = await settleDepartures(db, at, mailer);
  if (decided > 0 && pack) await pack.refreshDepartures();
  const due = (await db('bookings')
    .where({ status: 'waiting' })
    .andWhere('reply_by', '<=', toDbTime(at))
    .select('*')) as Record<string, unknown>[];
  let expired = 0;
  for (const row of due) {
    const before = readBooking(row);
    const changed = await db('bookings')
      .where({ id: before.id, status: 'waiting' })
      .update({ status: 'expired', refund: 'full', ended_at: toDbTime(at), updated_at: toDbTime(at) });
    if (changed !== 1) continue;
    expired += 1;
    const b: Booking = { ...before, status: 'expired', refund: 'full', ended_at: at.toISOString() };
    const mail = await mailBooking(db, b);
    await tell(db, b.account_id, 'booking_expired', b, at);
    const providerAccount = await providerAccountOf(db, b.provider_id);
    await tell(db, providerAccount, 'booking_missed', b, at);
    const visitorEmail = await emailOf(db, b.account_id);
    await send(mailer, visitorEmail ? emails.visitorExpired(visitorEmail, mail) : null);
    const providerEmail = await emailOf(db, providerAccount);
    await send(mailer, providerEmail ? emails.providerMissed(providerEmail, mail) : null);
    await refundAndTell(db, b, at, mailer);
  }
  return expired + decided;
}

// ── Shared departures (Stage H3) ────────────────────────────────────────────────────────────────

const isMysql = (db: Knex): boolean => (db.client as { dialect?: string }).dialect === 'mysql';

/** A departure's seats, and what its cancellation did to them. */
export interface DepartureCancelled {
  /** The paid seats it cancelled, each refunded in full. */
  readonly bookings: readonly Booking[];
  /** Each one's refunds, by booking. */
  readonly refunds: ReadonlyMap<string, readonly Payment[]>;
}

/**
 * Cancels a shared departure inside the caller's transaction (the listing locked): by the driver (Q332 A, with their
 * reason) or at its deadline with too few passengers (Q312 A). Its seats still being paid for are left (nothing was
 * charged; their payment pages close), and every paid seat that has not started is cancelled and refunded in full.
 */
export async function cancelDepartureIn(
  trx: Knex,
  d: TransportDeparture,
  by: 'provider' | 'minimum',
  reason: string | null,
  at: Date,
): Promise<DepartureCancelled> {
  await trx('transport_departures')
    .where({ id: d.id })
    .update({ status: 'cancelled', cancelled_by: by, decided_at: toDbTime(at), updated_at: toDbTime(at) });
  const rows = (await trx('bookings')
    .where({ departure_id: d.id })
    .whereIn('status', ['paying', 'waiting', 'confirmed'])
    .select('*')) as Row[];
  const bookings: Booking[] = [];
  const refunds = new Map<string, readonly Payment[]>();
  for (const row of rows) {
    const before = readBooking(row);
    if (before.status === 'paying') {
      await trx('bookings')
        .where({ id: before.id, status: 'paying' })
        .update({ status: 'unpaid', ended_at: toDbTime(at), updated_at: toDbTime(at) });
      await cancelPending(trx, before.id, at);
      continue;
    }
    const changed = await trx('bookings')
      .where({ id: before.id, status: before.status })
      .update({
        status: 'cancelled',
        cancelled_by: by,
        cancel_reason: reason,
        refund: 'full',
        ended_at: toDbTime(at),
        updated_at: toDbTime(at),
      });
    if (changed !== 1) continue;
    const b: Booking = {
      ...before,
      status: 'cancelled',
      cancelled_by: by,
      cancel_reason: reason,
      refund: 'full',
      ended_at: at.toISOString(),
      updated_at: at.toISOString(),
    };
    bookings.push(b);
    refunds.set(b.id, await refundBooking(trx, b.id, at));
  }
  return { bookings, refunds };
}

/** The listing's name, its driver's account and the route's From and To, for a departure's notifications and emails. */
async function departureListing(db: Knex, d: TransportDeparture) {
  const row = (await db('amenities')
    .where({ id: d.listing_id })
    .first('name', 'provider_id', 'details', 'published_data')) as Row | undefined;
  const answers = row ? carAnswersOf(row) : null;
  const route = (answers?.routes ?? []).find((r) => r.id === d.route_id) ?? null;
  return {
    name: row ? (english(parseJson(row.name)) ?? '') : '',
    providerAccount: await providerAccountOf(db, row ? ((row.provider_id as string | null) ?? null) : null),
    route: { from: route ? english(route.from) : null, to: route ? english(route.to) : null },
  };
}

/** Tells a departure's driver it runs or was cancelled at its deadline: in Notifications (opens the listing) and by email. */
async function tellDriver(
  db: Knex,
  d: TransportDeparture,
  listing: Awaited<ReturnType<typeof departureListing>>,
  runs: boolean,
  booked: number,
  at: Date,
  mailer: Mailer | null | undefined,
): Promise<void> {
  if (!listing.providerAccount) return;
  const mail: emails.MailDeparture = { listing_name: listing.name, ...listing.route, departure: d, booked };
  await notify(
    db,
    listing.providerAccount,
    {
      kind: runs ? 'departure_runs' : 'departure_cancelled',
      subject: listing.name,
      note: emails.departureWords(mail),
      target_type: 'amenities',
      target_id: d.listing_id,
    },
    at,
  );
  const email = await emailOf(db, listing.providerAccount);
  await send(
    mailer,
    email ? (runs ? emails.providerDepartureRuns : emails.providerDepartureCancelled)(email, mail) : null,
  );
}

/**
 * The shared departures whose deadline has come (Q312 A, Q323 A), decided: one whose paid seats reach its fewest
 * passengers runs, and its visitors and its driver are told; one that cannot reach them even with its seats still being
 * paid for is cancelled (cancelDepartureIn: every paid seat refunded in full), and they are told too. One whose seats
 * being paid for could still make it run waits for them (15 minutes at most, Q152 A). The listing is locked as when
 * seats are booked, so none is booked or paid meanwhile. Returns how many were decided.
 */
export async function settleDepartures(db: Knex, at: Date, mailer?: Mailer | null): Promise<number> {
  const due = (
    (await db('transport_departures')
      .where({ status: 'scheduled' })
      .andWhere('decides_at', '<=', toDbTime(at))
      .orderBy('decides_at')
      .select('*')) as Row[]
  ).map(readDeparture);
  let decided = 0;
  for (const d of due) {
    const outcome = await db.transaction(async (trx) => {
      if (isMysql(trx)) await trx('amenities').where({ id: d.listing_id }).forUpdate().first('id');
      if (!(await trx('transport_departures').where({ id: d.id, status: 'scheduled' }).first('id'))) return null;
      const held = (await heldSeats(trx, [d.id])).get(d.id) ?? NO_SEATS_HELD;
      if (departureRuns(d.min_passengers, held.paid)) {
        await trx('transport_departures')
          .where({ id: d.id })
          .update({ status: 'runs', decided_at: toDbTime(at), updated_at: toDbTime(at) });
        const paid = (await trx('bookings')
          .where({ departure_id: d.id })
          .whereIn('status', ['waiting', 'confirmed'])
          .select('*')) as Row[];
        return { runs: true as const, booked: held.paid, bookings: paid.map(readBooking) };
      }
      // Its seats being paid for may still make it run.
      if (held.booked >= d.min_passengers) return null;
      return { runs: false as const, booked: held.paid, ...(await cancelDepartureIn(trx, d, 'minimum', null, at)) };
    });
    if (!outcome) continue;
    decided += 1;
    // Each visitor's notification names the departure, as the driver's does (two seats on one car, H3 try-out).
    const listing = await departureListing(db, d);
    const words = emails.departureWords({ listing_name: listing.name, ...listing.route, departure: d, booked: 0 });
    for (const b of outcome.bookings) {
      await tell(db, b.account_id, outcome.runs ? 'shared_ride_runs' : 'shared_ride_cancelled', b, at, words);
      const email = await emailOf(db, b.account_id);
      const mail = await mailBooking(db, b);
      await send(
        mailer,
        email ? (outcome.runs ? emails.visitorSharedRideRuns : emails.visitorSharedRideCancelled)(email, mail) : null,
      );
      if (!outcome.runs) await emailRefunds(db, b, outcome.refunds.get(b.id) ?? [], mailer);
    }
    await tellDriver(db, d, listing, outcome.runs, outcome.booked, at, mailer);
  }
  return decided;
}

/**
 * Runs the expiry at most once a minute (per API process), on the requests that use the database. `onExpired` runs when
 * bookings expired (the ranking file is written again: they count against their providers, Stage F1) or shared
 * departures were decided (the departures file is written with it, Stage H3).
 */
export function minuteExpiry(db: Knex, now: () => Date, mailer?: Mailer | null, onExpired?: () => Promise<unknown>) {
  let last = 0;
  return async (): Promise<void> => {
    const t = now();
    if (t.getTime() - last < 60 * 1000) return;
    last = t.getTime();
    try {
      const expired = await expireBookings(db, t, mailer);
      if (expired > 0 && onExpired) await onExpired();
    } catch (error) {
      console.error('Bookings not expired:', error);
    }
  };
}

/**
 * The bookings of listings that leave Petra City (deleted, or their provider's approval withdrawn: deleteRecord): the
 * upcoming ones were cancelled and paid back in full there; their visitors get an email here, with the refund's
 * receipt (their notification is already in their inbox).
 */
export async function emailCancelledBookings(db: Knex, ids: readonly string[], mailer?: Mailer | null): Promise<void> {
  if (!mailer || ids.length === 0) return;
  const rows = (await db('bookings')
    .whereIn('id', [...ids])
    .select('*')) as Record<string, unknown>[];
  for (const row of rows) {
    const b = readBooking(row);
    const email = await emailOf(db, b.account_id);
    await send(mailer, email ? emails.visitorCancelledByPetraCity(email, await mailBooking(db, b)) : null);
    // Its one refund: a booking cancelled this way was never paid back before.
    const refunds = (await paymentsOfBooking(db, b.id)).filter((p) => p.kind === 'refund' && p.status === 'done');
    await emailRefunds(db, b, refunds, mailer);
  }
}

/**
 * A visitor deletes their account (C2.1): their upcoming bookings are cancelled as if they cancelled them (paid back by
 * the rule, Q79), and each provider is told; one still being paid is left. The records stay, without the visitor
 * (Privacy Policy).
 */
export async function cancelVisitorBookings(
  db: Knex,
  accountId: string,
  at: Date,
  mailer?: Mailer | null,
): Promise<void> {
  const paying = (await db('bookings').where({ account_id: accountId, status: 'paying' }).select('id')) as {
    id: string;
  }[];
  for (const { id } of paying) await leaveUnpaid(db, id, at);
  const rows = (await db('bookings')
    .where({ account_id: accountId })
    .whereIn('status', ['waiting', 'confirmed'])
    .andWhere('starts_at', '>', toDbTime(at))
    .select('*')) as Record<string, unknown>[];
  for (const row of rows) {
    const before = readBooking(row);
    const refund = visitorRefundFor(before.cancellation, new Date(before.starts_at), at);
    const changed = await db('bookings')
      .where({ id: before.id, status: before.status })
      .update({
        status: 'cancelled',
        cancelled_by: 'visitor',
        refund,
        ended_at: toDbTime(at),
        updated_at: toDbTime(at),
      });
    if (changed !== 1) continue;
    const b: Booking = { ...before, status: 'cancelled', cancelled_by: 'visitor', refund, ended_at: at.toISOString() };
    // Paid back to the card it came from; the receipt has nobody to go to.
    if (refund === 'full') await refundBooking(db, b.id, at);
    const providerAccount = await providerAccountOf(db, b.provider_id);
    await tell(db, providerAccount, 'booking_visitor_cancelled', b, at);
    const providerEmail = await emailOf(db, providerAccount);
    await send(mailer, providerEmail ? emails.providerVisitorCancelled(providerEmail, await mailBooking(db, b)) : null);
  }
}

/**
 * A visitor who deletes their account (Privacy Policy): their transport bookings forget where they were picked up and
 * dropped off and their flight, in their words (Stage F7); the record stays for the accounts, as every booking does.
 */
export async function forgetVisitorTrips(db: Knex, accountId: string): Promise<void> {
  const rows = (await db('bookings').where({ account_id: accountId }).whereNotNull('trip').select('id', 'trip')) as {
    id: string;
    trip: unknown;
  }[];
  for (const row of rows) {
    const trip = parseJson(row.trip) as Record<string, unknown> | null;
    if (!trip) continue;
    await db('bookings')
      .where({ id: row.id })
      .update(toRow('bookings', { trip: { ...trip, pickup: null, dropoff: null, flight: null } }));
  }
}

/** A booking still being paid, left: not paid, its places back at once, its payment page closed. */
async function leaveUnpaid(db: Knex, id: string, at: Date): Promise<boolean> {
  const changed = await db('bookings')
    .where({ id, status: 'paying' })
    .update({ status: 'unpaid', ended_at: toDbTime(at), updated_at: toDbTime(at) });
  if (changed !== 1) return false;
  await cancelPending(db, id, at);
  return true;
}

export function bookingRoutes({
  db,
  now,
  mailer = null,
  open,
  testers = [],
  pack = null,
}: BookingDependencies): Router {
  const router = express.Router();
  const tester = new Set(testers.map((email) => email.toLowerCase()));

  /** Booking is on for everyone, or for this account (Q153 A). */
  const canBook = (signed: SignedInAccount | null): boolean =>
    open || (signed !== null && tester.has(signed.account.email.toLowerCase()));

  router.get('/bookings/open', (_req, res) => {
    // Only the sandbox for now (Q102): every payment is pretend.
    const result: BookingsOpenView = { open: canBook(signedInAccount(res)), sandbox: true };
    res.json(result);
  });

  router.get('/bookings/departures', async (req, res) => {
    if (!canBook(signedInAccount(res))) return sendError(res, 403, 'bookings_closed');
    const listing = await bookable(db, String(req.query.listing ?? ''), now());
    const answers = listing?.transport ?? null;
    if (!listing || !answers || !isRoutesService(answers.service)) return sendError(res, 404, 'not_found');
    const route = seatRoutesOf(answers).find((r) => r.id === String(req.query.route ?? ''));
    if (!route) return sendError(res, 404, 'not_found');
    const at = now();
    // Seats kept for a payment that did not come go back, and departures whose deadline came are decided, first.
    await expireBookings(db, at, mailer, pack);
    const rows = (await db('transport_departures')
      .where({ listing_id: listing.id, route_id: route.id })
      .whereIn('status', [...KEEPS_CAR])
      .andWhere('starts_at', '>', toDbTime(at))
      .orderBy('starts_at')
      .select('*')) as Row[];
    const open: TransportDeparture[] = [];
    for (const d of rows.map(readDeparture)) {
      // One calendar for the whole listing (Q200): a day marked closes its departures too.
      if (departureOpen(d, at) && !(await dayMarked(db, listing, d.day))) open.push(d);
    }
    const result: RideDeparturesView = { route_id: route.id, departures: await departureViews(db, open, answers) };
    res.json(result);
  });

  router.get('/bookings/times', async (req, res) => {
    if (!canBook(signedInAccount(res))) return sendError(res, 403, 'bookings_closed');
    const listingId = String(req.query.listing ?? '');
    const day = String(req.query.day ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'day', message: 'date_invalid' }] });
    }
    const listing = await bookable(db, listingId, now());
    // A place to stay has no start times: its rooms are found by dates (GET /stays/availability).
    if (!listing || listing.stay) return sendError(res, 404, 'not_found');
    const at = now();
    // Places kept for a payment that did not come go back first (Q152 A).
    await lapseUnpaid(db, at);
    // One calendar for the whole listing (Q200): a day marked closes every version.
    const dayClosed = !bookableDay(day, petraDate(at)) || (await dayMarked(db, listing, day));
    // The new Driver (Stage H2): each route's pickup times, with whether the car is free for the whole ride.
    if (listing.transport && isRoutesService(listing.transport.service)) {
      const routes: BookingTimesView['versions'][number][] = [];
      for (const r of carRoutesOf(listing.transport)) {
        routes.push({ id: r.id, times: dayClosed ? [] : await rideTimesOf(db, listing, r, day, at) });
      }
      const result: BookingTimesView = {
        day,
        day_closed: dayClosed,
        times: routes[0]?.times ?? [],
        max_guests: listing.transport.passengers ?? 1,
        versions: routes,
      };
      return res.json(result);
    }
    // A transport trip (Stage F7): each vehicle's pickup times, with how many of it are free for the whole trip.
    if (listing.transport) {
      const query = tripQueryOf(req.query as Record<string, unknown>, listing.transport);
      const vehicles: BookingTimesView['versions'][number][] = [];
      for (const v of listing.transport.vehicles ?? []) {
        vehicles.push({ id: v.id, times: dayClosed ? [] : await tripTimesOf(db, listing, v, day, at, query) });
      }
      const result: BookingTimesView = {
        day,
        day_closed: dayClosed,
        times: vehicles[0]?.times ?? [],
        max_guests: mostSeats(listing.transport),
        versions: vehicles,
      };
      return res.json(result);
    }
    const versions: BookingTimesView['versions'][number][] = [];
    for (const v of listing.versions)
      versions.push({ id: v.id, times: dayClosed ? [] : await timesOf(db, listing, v, day, at) });
    const first = listing.versions[0];
    const result: BookingTimesView = {
      day,
      day_closed: dayClosed,
      // The first version's, as an app made before F5 reads them.
      times: versions[0]?.times ?? [],
      max_guests: first?.max_guests ?? first?.group_size ?? 1,
      versions,
    };
    res.json(result);
  });

  /**
   * Places to stay on the asked dates (Stage F9; Q169, Q230–Q237): every published one, or the one asked for. A stay
   * that does not take bookings yet says so; the others give each room type's rooms left and price, and the rooms
   * suggested for the party with their total, or why they can't take it. Online only: phones without signal show every
   * stay and ask on its page.
   */
  router.get('/stays/availability', async (req, res) => {
    const parsed = StaySearchQuerySchema.safeParse(req.query);
    if (!parsed.success) return sendError(res, 400, 'invalid_request');
    const query = parsed.data;
    const at = now();
    // Rooms kept for a payment that did not come go back first (Q152 A).
    await lapseUnpaid(db, at);
    const rows = (await db('places')
      .where({ category: 'accommodation' })
      .whereNotNull('published_data')
      .whereNotNull('provider_id')
      .modify((q) => {
        if (query.listing) q.where({ id: query.listing });
      })
      .select('id')) as { id: string }[];
    const listings: StayListing[] = [];
    const offers: StayOffer[] = [];
    for (const { id } of rows) {
      const listing = await bookable(db, id, at);
      if (listing?.stay) {
        listings.push({
          id,
          stay: listing.stay,
          bookUntilHours: listing.rules.book_until_hours,
          cancellation: listing.cancellation,
        });
      } else {
        offers.push({
          listing_id: id,
          fits: false,
          reason: 'not_bookable',
          rooms: [],
          mix: null,
          total_fils: null,
          free_until: null,
        });
      }
    }
    const nights = stayNights(query.check_in, query.nights);
    const ids = listings.map((l) => l.id);
    const [taken, kept, closed] = await Promise.all([
      roomsTaken(db, ids, nights),
      roomsKept(db, ids, nights),
      closedPlaces(db, ids, nights),
    ]);
    for (const listing of listings) offers.push(stayOffer(listing, query, at, taken, kept, closed));
    const view: StayAvailabilityView = {
      check_in: query.check_in,
      check_out: checkOutOf(query.check_in, query.nights),
      nights: query.nights,
      stays: offers,
    };
    res.json(view);
  });

  /**
   * "Check times and prices" for a trip plan (Stage G1): every booking of the plan in one request, without an account
   * (Q280), answered with the same rules as booking each: a tour's or Things To Do listing's times that day with the
   * places left and its price for the party; a transfer's vehicle at its pickup times; a stay's rooms and price.
   */
  router.post('/plans/check', async (req, res) => {
    const body = readBody(PlanCheckRequestSchema, req, res);
    if (!body) return;
    const at = now();
    // Places kept for a payment that did not come go back first (Q152 A).
    await lapseUnpaid(db, at);
    const today = petraDate(at);
    const items: PlanCheckAnswer[] = [];
    for (const item of body.items) items.push(await checkPlanItem(item, at, today));
    const view: PlanCheckView = { checked_at: at.toISOString(), items };
    res.json(view);
  });

  /** One booking of a plan, as booking it would find it. */
  async function checkPlanItem(item: PlanCheckItem, at: Date, today: string): Promise<PlanCheckAnswer> {
    const listing = await bookable(db, item.id, at);
    if (item.kind === 'stay') {
      if (!listing?.stay) return { kind: 'gone' };
      const nights = stayNights(item.check_in, item.nights);
      const [taken, kept, closed] = await Promise.all([
        roomsTaken(db, [listing.id], nights),
        roomsKept(db, [listing.id], nights),
        closedPlaces(db, [listing.id], nights),
      ]);
      const stay = {
        id: listing.id,
        stay: listing.stay,
        bookUntilHours: listing.rules.book_until_hours,
        cancellation: listing.cancellation,
      };
      const query = {
        check_in: item.check_in,
        nights: item.nights,
        rooms: item.rooms,
        adults: item.adults,
        ages: item.ages,
      };
      return { kind: 'stay', offer: stayOffer(stay, query, at, taken, kept, closed) };
    }
    if (!listing) return { kind: 'gone' };
    if (!bookableDay(item.day, today) || (await dayMarked(db, listing, item.day))) return { kind: 'closed' };
    if (item.kind === 'transfer') {
      const vehicle = listing.transport?.vehicles?.find((v) => v.id === item.vehicle_id);
      if (!listing.transport || !vehicle || !vehicleReady(vehicle) || (vehicle.seats ?? 0) < item.guests) {
        return { kind: 'gone' };
      }
      const times = await tripTimesOf(db, listing, vehicle, item.day, at, { direction: 'out', hours: null, out: null });
      return {
        kind: 'times',
        times,
        places: 1,
        price_fils: tripQuote(listing.transport, vehicle, null)?.total_fils ?? null,
      };
    }
    if (listing.type !== 'activities') return { kind: 'gone' };
    const version = versionById(listing.versions, item.version_id);
    const party: Party = { adults: item.adults, children: item.children, infants: item.infants };
    if (!version || !versionReady(version) || partyProblem(version, party, listing.agesAsked) !== null) {
      return { kind: 'gone' };
    }
    const quote = quoteOf(version, party, listing.agesAsked);
    if (!quote) return { kind: 'gone' };
    const times = await timesOf(db, listing, version, item.day, at);
    return { kind: 'times', times, places: quote.places, price_fils: quote.total_fils };
  }

  /**
   * Books a place to stay (Stage F9; Q230–Q237): its check-in day and check-out, the room types taken with their extra
   * beds (Q231, Q222), the adults and each child's age (Q232), the expected arrival. Checked again here: the dates (a
   * year ahead, 1 to 30 nights, before its last booking for a night, no night marked closed), each room type's minimum
   * of nights (Q235), the place's age rule, that the party fits the rooms; then, in the transaction that books it, that
   * each room type has the rooms left on every night, so two guests never get the last room.
   */
  async function bookStay(
    res: Response,
    accountId: string,
    phone: string,
    listing: Bookable,
    answers: StayAnswers,
    body: BookingRequest,
    at: Date,
  ) {
    const request = body.stay;
    if (!request) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'stay', message: 'value_invalid' }] });
    }
    const adults = body.adults ?? body.guests ?? 0;
    const ages = request.children_ages;
    const problems: FieldProblem[] = [];
    const nights = nightsBetween(body.day, request.check_out);
    if (nights === null) problems.push({ field: 'stay.check_out', message: 'nights_invalid' });
    if (!bookableDay(body.day, petraDate(at))) problems.push({ field: 'day', message: 'day_unavailable' });
    else if (at.getTime() > stayBookableUntil(body.day, answers, listing.rules.book_until_hours).getTime()) {
      problems.push({ field: 'day', message: 'too_late' });
    }
    if (adults < 1) problems.push({ field: 'adults', message: 'adult_needed' });
    const ready = readyRooms(answers);
    const picks: RoomPick[] = [];
    request.rooms.forEach((r, i) => {
      const room = ready.find((x) => x.id === r.room_id);
      if (!room) problems.push({ field: `stay.rooms.${i}.room_id`, message: 'version_unavailable' });
      else if (nights !== null && room.min_nights !== null && nights < room.min_nights) {
        problems.push({ field: `stay.rooms.${i}.room_id`, message: 'nights_too_few' });
      } else picks.push({ room, count: r.count, extraBeds: r.extra_beds });
    });
    if (!agesWelcome(answers, ages)) problems.push({ field: 'stay.children_ages', message: 'children_not_welcome' });
    const party = { adults, ages };
    if (picks.length === request.rooms.length) {
      const fit = stayFitProblem(picks, party);
      if (fit) problems.push({ field: 'stay.rooms', message: fit });
    }
    const nightList = nights === null ? [] : stayNights(body.day, nights);
    const quote = problems.length === 0 ? stayQuote(picks, nightList) : null;
    if (problems.length > 0 || !quote || nights === null) {
      return sendError(res, 400, 'invalid_request', { fields: problems });
    }
    // One calendar for the whole place (B2, Q200): a night marked sold out or not operating closes every room type.
    if ((await closedPlaces(db, [listing.id], nightList)).size > 0) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'day', message: 'day_unavailable' }] });
    }

    const startsAt = stayStartsAt(body.day, answers);
    const endsAt = stayEndsAt(request.check_out, answers);
    const total = quote.total_fils;
    const rooms = picks.reduce((sum, p) => sum + p.count, 0);
    // Its contact details close 3 days after the stay ends (C4, Q262–Q264).
    const closeAt = contactsCloseAt(endsAt).toISOString();
    const made = await db.transaction(async (trx) => {
      // One booking of a place at a time (its row is locked on MySQL; SQLite writes one at a time already).
      if ((trx.client as { dialect?: string }).dialect === 'mysql') {
        await trx('places').where({ id: listing.id }).forUpdate().first('id');
      }
      const taken = await roomsTaken(trx, [listing.id], nightList);
      const kept = await roomsKept(trx, [listing.id], nightList);
      if (picks.some((p) => p.count > roomLeft(listing.id, p.room, nightList, taken, kept))) return null;
      // It waits for its payment, its rooms kept for 15 minutes (Q152 A); the place hears of it once it is paid.
      const booking: Booking = {
        id: newId(at.getTime()),
        code: await newCode(trx),
        account_id: accountId,
        provider_id: listing.provider.id,
        listing_type: 'places',
        listing_id: listing.id,
        listing_name: listing.name,
        provider_name: listing.provider.name,
        day: body.day,
        start_time: answers.check_in_from ?? '00:00',
        starts_at: startsAt.toISOString(),
        guests: adults + ages.length,
        // A night on average: the lines say each night's price.
        price_fils: Math.round(total / nights),
        price_unit: 'night',
        total_fils: total,
        ...bookingSplit(total),
        meeting_point: null,
        lng: listing.lng,
        lat: listing.lat,
        instant: listing.rules.instant_confirm,
        version_id: null,
        version_name: null,
        adults,
        children: ages.filter((a) => a >= 2).length,
        infants: ages.filter((a) => a < 2).length,
        lines: [...quote.lines],
        places_used: rooms,
        cancellation: listing.cancellation,
        ends_at: endsAt.toISOString(),
        trip: null,
        stay: {
          check_out: request.check_out,
          nights,
          rooms: picks.map((p) => ({
            id: p.room.id,
            name: english(p.room.name) ?? '',
            count: p.count,
            extra_beds: p.extraBeds,
          })),
          children_ages: [...ages],
          cribs: cribsFor(picks, ages),
          arrival: request.arrival,
          check_in_until: answers.check_in_until,
          check_out_until: answers.check_out_until ?? '12:00',
        },
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        payout_id: null,
        visitor_phone: phone,
        contacts_open_at: null,
        contacts_close_at: closeAt,
        no_show_at: null,
        no_show_by: null,
        departure_id: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      // The rooms it takes, night by night (Q230).
      await trx('stay_nights').insert(
        picks.flatMap((p) =>
          nightList.map((night) => ({
            booking_id: booking.id,
            listing_id: listing.id,
            room_id: p.room.id,
            night,
            rooms: p.count,
          })),
        ),
      );
      return booking;
    });
    if (!made) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'stay.rooms', message: 'rooms_taken' }] });
    }
    res.status(201).json(bookingView(made));
  }

  /**
   * Books a transport trip (Stage F7; Q212–Q219): a vehicle (its version), the day and the pickup time, and the trip:
   * its direction, passengers, bags and child seats (Q218), hours (Q217), the time back, where the visitor is picked up
   * and dropped off (Q214) and their flight (Q219 B). The vehicle is kept for the trip's length (Q216), checked again in
   * the transaction that books it, so two visitors never get the same vehicle at the same time.
   */
  async function bookTrip(
    res: Response,
    accountId: string,
    phone: string,
    listing: Bookable,
    answers: TransportAnswers,
    body: BookingRequest,
    at: Date,
  ) {
    const trip = body.trip;
    if (!trip || body.ride) {
      const field = trip ? 'ride' : 'trip';
      return sendError(res, 400, 'invalid_request', { fields: [{ field, message: 'value_invalid' }] });
    }
    const vehicle = (answers.vehicles ?? []).find((v) => v.id === body.version_id) ?? null;
    const count = vehicle?.count ?? null;
    const price = vehicle?.price_fils ?? null;
    if (!vehicle || !vehicleReady(vehicle) || count === null || price === null || !isBookedService(answers.service)) {
      return sendError(res, 400, 'invalid_request', {
        fields: [{ field: 'version_id', message: 'version_unavailable' }],
      });
    }
    const service = answers.service;
    const problems: FieldProblem[] = [];
    const times = startTimesOn(listing.rules, listing.hours, null, body.day);
    if (!bookableDay(body.day, petraDate(at)) || (await dayMarked(db, listing, body.day))) {
      problems.push({ field: 'day', message: 'day_unavailable' });
    } else if (!times.includes(body.start_time)) {
      problems.push({ field: 'start_time', message: 'time_unavailable' });
    } else if (!stillBookable(startsAtOf(body.day, body.start_time), listing.rules.book_until_hours, at)) {
      problems.push({ field: 'start_time', message: 'too_late' });
    }
    problems.push(...tripProblems(answers, vehicle, trip));
    // A return's time back: one of its times, once the visitor can have arrived, the same day.
    if (
      service === 'return' &&
      trip.back_time !== null &&
      (!times.includes(trip.back_time) || keptMinutes(answers, body.start_time, { back_time: trip.back_time }) === null)
    ) {
      problems.push({ field: 'trip.back_time', message: 'time_unavailable' });
    }
    const kept = keptMinutes(answers, body.start_time, { hours: trip.hours, back_time: trip.back_time });
    const quote = tripQuote(answers, vehicle, trip.hours);
    if (problems.length > 0 || kept === null || !quote) {
      return sendError(res, 400, 'invalid_request', { fields: problems });
    }

    const startsAt = startsAtOf(body.day, body.start_time);
    const endsAt = new Date(startsAt.getTime() + kept * MINUTE_MS);
    const ends = tripEnds(answers, trip.direction);
    const total = quote.total_fils;
    // Its contact details close 3 days after the trip ends (C4, Q262–Q264).
    const closeAt = contactsCloseAt(endsAt).toISOString();
    const made = await db.transaction(async (trx) => {
      // One booking of a listing at a time (its row is locked on MySQL; SQLite writes one at a time already).
      if ((trx.client as { dialect?: string }).dialect === 'mysql') {
        await trx('amenities').where({ id: listing.id }).forUpdate().first('id');
      }
      const windows = await keptWindows(trx, listing.id, vehicle.id, startsAt, endsAt);
      if (!vehicleFree(count, windows, startsAt.getTime(), endsAt.getTime())) return null;
      // It waits for its payment, its vehicle kept for 15 minutes (Q152 A); the driver hears of it once it is paid.
      const booking: Booking = {
        id: newId(at.getTime()),
        code: await newCode(trx),
        account_id: accountId,
        provider_id: listing.provider.id,
        listing_type: 'amenities',
        listing_id: listing.id,
        listing_name: listing.name,
        provider_name: listing.provider.name,
        day: body.day,
        start_time: body.start_time,
        starts_at: startsAt.toISOString(),
        guests: trip.passengers,
        price_fils: price,
        price_unit: service === 'by_hour' ? 'hour' : 'trip',
        total_fils: total,
        ...bookingSplit(total),
        meeting_point: null,
        lng: null,
        lat: null,
        instant: listing.rules.instant_confirm,
        version_id: vehicle.id,
        version_name: english(vehicle.name),
        adults: null,
        children: null,
        infants: null,
        lines: [...quote.lines],
        // One vehicle (Q196's one place for one price).
        places_used: 1,
        cancellation: listing.cancellation,
        ends_at: endsAt.toISOString(),
        trip: {
          service,
          direction: trip.direction,
          from: ends.from,
          to: ends.to,
          pickup: trip.pickup,
          dropoff: isTransfer(service) ? trip.dropoff : null,
          flight: trip.flight,
          bags: trip.bags,
          child_seats: trip.child_seats,
          hours: service === 'by_hour' ? trip.hours : service === 'full_day' ? answers.day_hours : null,
          back_time: service === 'return' ? trip.back_time : null,
          ride: null,
        },
        stay: null,
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        payout_id: null,
        visitor_phone: phone,
        contacts_open_at: null,
        contacts_close_at: closeAt,
        no_show_at: null,
        no_show_by: null,
        departure_id: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      return booking;
    });
    if (!made) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'start_time', message: 'vehicle_taken' }] });
    }
    res.status(201).json(bookingView(made));
  }

  /**
   * Books the new Driver's whole car on one of its routes (Stage H2; design board 16): the route (its version), the day
   * and the pickup time, the passengers (everyone, babies too, Q334 A) and the luggage by size (Q325). No child seats
   * and no flight (Q333 C). The booking keeps its own copy of the route's points (1A, Q329), and the car is kept for
   * twice the route's time, checked again in the transaction that books it, so the car is never booked twice (Q314).
   * Confirmed at once once paid (Q327), bookable up to the pickup (Q338).
   */
  async function bookRide(
    res: Response,
    accountId: string,
    phone: string,
    listing: Bookable,
    answers: TransportAnswers,
    body: BookingRequest,
    at: Date,
  ) {
    const ride = body.ride;
    if (!ride || body.trip) {
      const field = ride ? 'trip' : 'ride';
      return sendError(res, 400, 'invalid_request', { fields: [{ field, message: 'value_invalid' }] });
    }
    const route = carRoutesOf(answers).find((r) => r.id === body.version_id) ?? null;
    const quote = route ? rideQuote(route) : null;
    if (!route || !route.meeting || !route.dropoff || route.minutes === null || !quote) {
      return sendError(res, 400, 'invalid_request', {
        fields: [{ field: 'version_id', message: 'version_unavailable' }],
      });
    }
    const problems: FieldProblem[] = [];
    if (!bookableDay(body.day, petraDate(at)) || (await dayMarked(db, listing, body.day))) {
      problems.push({ field: 'day', message: 'day_unavailable' });
    } else if (!startTimesOn(listing.rules, listing.hours, null, body.day).includes(body.start_time)) {
      problems.push({ field: 'start_time', message: 'time_unavailable' });
    } else if (!stillBookable(startsAtOf(body.day, body.start_time), listing.rules.book_until_hours, at)) {
      problems.push({ field: 'start_time', message: 'too_late' });
    }
    problems.push(...rideProblems(answers, ride));
    // Seats for luggage are a shared ride's (Stage H3): the whole car is the visitors' already.
    if (ride.luggage_seats > 0) problems.push({ field: 'ride.luggage_seats', message: 'value_invalid' });
    if (problems.length > 0) return sendError(res, 400, 'invalid_request', { fields: problems });

    const startsAt = startsAtOf(body.day, body.start_time);
    const endsAt = new Date(startsAt.getTime() + rideKeptMinutes(route) * MINUTE_MS);
    const total = quote.total_fils;
    const meeting = { words: english(route.meeting.words) ?? '', lng: route.meeting.lng, lat: route.meeting.lat };
    const dropoff = { words: english(route.dropoff.words) ?? '', lng: route.dropoff.lng, lat: route.dropoff.lat };
    const minutes = route.minutes;
    // Its contact details close 3 days after the car is free again (C4, Q262–Q264).
    const closeAt = contactsCloseAt(endsAt).toISOString();
    const made = await db.transaction(async (trx) => {
      // One booking of a listing at a time (its row is locked on MySQL; SQLite writes one at a time already).
      if ((trx.client as { dialect?: string }).dialect === 'mysql') {
        await trx('amenities').where({ id: listing.id }).forUpdate().first('id');
      }
      // The one car, whatever the route (Q307, Q314).
      const windows = await keptWindows(trx, listing.id, null, startsAt, endsAt);
      if (!vehicleFree(1, windows, startsAt.getTime(), endsAt.getTime())) return null;
      // It waits for its payment, the car kept for 15 minutes (Q152 A); the driver hears of it once it is paid.
      const booking: Booking = {
        id: newId(at.getTime()),
        code: await newCode(trx),
        account_id: accountId,
        provider_id: listing.provider.id,
        listing_type: 'amenities',
        listing_id: listing.id,
        listing_name: listing.name,
        provider_name: listing.provider.name,
        day: body.day,
        start_time: body.start_time,
        starts_at: startsAt.toISOString(),
        guests: ride.passengers,
        price_fils: quote.total_fils,
        price_unit: 'trip',
        total_fils: total,
        ...bookingSplit(total),
        // Its points are the ride's (below): opened in the phone's maps app, never Go (Q316 B).
        meeting_point: null,
        lng: null,
        lat: null,
        instant: listing.rules.instant_confirm,
        // The route is its version; its From and To are the trip's.
        version_id: route.id,
        version_name: null,
        adults: null,
        children: null,
        infants: null,
        lines: [...quote.lines],
        // The whole car (Q196's one place for one price).
        places_used: 1,
        cancellation: listing.cancellation,
        ends_at: endsAt.toISOString(),
        trip: {
          service: 'routes',
          direction: 'out',
          from: english(route.from),
          to: english(route.to),
          pickup: meeting.words,
          dropoff: dropoff.words,
          flight: null,
          bags: ride.large_bags + ride.small_bags,
          child_seats: 0,
          hours: null,
          back_time: null,
          ride: {
            kind: 'car',
            minutes,
            meeting,
            dropoff,
            large_bags: ride.large_bags,
            small_bags: ride.small_bags,
            luggage_seats: 0,
          },
        },
        stay: null,
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        payout_id: null,
        visitor_phone: phone,
        contacts_open_at: null,
        contacts_close_at: closeAt,
        no_show_at: null,
        no_show_by: null,
        departure_id: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      return booking;
    });
    if (!made) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'start_time', message: 'car_taken' }] });
    }
    res.status(201).json(bookingView(made));
  }

  /**
   * Books seats on one of the new Driver's shared departures (Stage H3; design boards 15 and 16): the departure, on its
   * route (the booking's version); the passengers (everyone, babies too, Q334 A) and any seats for luggage (Mohamad's
   * note, 2026-12-23), each at the route's seat price, all included; the luggage by size, within the seats' allowance
   * and the bags the departure has left (Q325 A). The seats and bags left are counted again in the transaction that
   * books them, with the listing locked, so the last seat is never sold twice. It keeps the departure's time (twice the
   * route's, Q324) and its own copy of the route's points (1A). Confirmed at once once paid; bookable until the
   * departure's deadline, and once it runs up to when it leaves (Q338).
   */
  async function bookSeat(
    res: Response,
    accountId: string,
    phone: string,
    listing: Bookable,
    answers: TransportAnswers,
    body: BookingRequest,
    at: Date,
  ) {
    const ride = body.ride;
    if (!ride || body.trip) {
      const field = ride ? 'trip' : 'ride';
      return sendError(res, 400, 'invalid_request', { fields: [{ field, message: 'value_invalid' }] });
    }
    const route = seatRoutesOf(answers).find((r) => r.id === body.version_id) ?? null;
    const seats = ride.passengers + ride.luggage_seats;
    const quote = route ? seatQuote(route, seats) : null;
    if (!route || !route.meeting || !route.dropoff || route.minutes === null || route.seat_fils === null || !quote) {
      return sendError(res, 400, 'invalid_request', {
        fields: [{ field: 'version_id', message: 'version_unavailable' }],
      });
    }
    const departureId = String(body.departure_id ?? '');
    const meeting = { words: english(route.meeting.words) ?? '', lng: route.meeting.lng, lat: route.meeting.lat };
    const dropoff = { words: english(route.dropoff.words) ?? '', lng: route.dropoff.lng, lat: route.dropoff.lat };
    const minutes = route.minutes;
    const seatFils = route.seat_fils;
    const total = quote.total_fils;
    type Made = { readonly booking: Booking } | { readonly problems: readonly FieldProblem[] };
    const made = await db.transaction(async (trx): Promise<Made> => {
      // One booking of a listing at a time (its row is locked on MySQL; SQLite writes one at a time already).
      if (isMysql(trx)) await trx('amenities').where({ id: listing.id }).forUpdate().first('id');
      const row = (await trx('transport_departures')
        .where({ id: departureId, listing_id: listing.id, route_id: route.id })
        .first()) as Row | undefined;
      const refused = (message: string): Made => ({ problems: [{ field: 'departure_id', message }] });
      if (!row) return refused('departure_unavailable');
      const d = readDeparture(row);
      if (d.status === 'cancelled') return refused('departure_cancelled');
      if (!departureOpen(d, at)) return refused('too_late');
      // One calendar for the whole listing (Q200): a day marked closes its departures too.
      if (await dayMarked(trx, listing, d.day)) return refused('day_unavailable');
      const held = (await heldSeats(trx, [d.id])).get(d.id) ?? NO_SEATS_HELD;
      const problems = seatProblems(answers, loadOf(answers, held), ride);
      if (problems.length > 0) return { problems };
      // It waits for its payment, its seats kept for 15 minutes (Q152 A); the driver hears of it once it is paid.
      const booking: Booking = {
        id: newId(at.getTime()),
        code: await newCode(trx),
        account_id: accountId,
        provider_id: listing.provider.id,
        listing_type: 'amenities',
        listing_id: listing.id,
        listing_name: listing.name,
        provider_name: listing.provider.name,
        day: d.day,
        start_time: d.start_time,
        starts_at: d.starts_at,
        guests: ride.passengers,
        price_fils: seatFils,
        price_unit: 'seat',
        total_fils: total,
        ...bookingSplit(total),
        // Its points are the ride's (below): opened in the phone's maps app, never Go (Q316 B).
        meeting_point: null,
        lng: null,
        lat: null,
        // A seat is confirmed at once (the plan: shared rides are booked without the driver's answer).
        instant: true,
        // The route is its version; its From and To are the trip's.
        version_id: route.id,
        version_name: null,
        adults: null,
        children: null,
        infants: null,
        lines: [...quote.lines],
        // Its seats: the passengers and the seats for luggage.
        places_used: seats,
        cancellation: listing.cancellation,
        ends_at: d.ends_at,
        trip: {
          service: 'routes',
          direction: 'out',
          from: english(route.from),
          to: english(route.to),
          pickup: meeting.words,
          dropoff: dropoff.words,
          flight: null,
          bags: ride.large_bags + ride.small_bags,
          child_seats: 0,
          hours: null,
          back_time: null,
          ride: {
            kind: 'seat',
            minutes,
            meeting,
            dropoff,
            large_bags: ride.large_bags,
            small_bags: ride.small_bags,
            luggage_seats: ride.luggage_seats,
          },
        },
        stay: null,
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        payout_id: null,
        visitor_phone: phone,
        contacts_open_at: null,
        // Its contact details close 3 days after the car is free again (C4, Q262–Q264).
        contacts_close_at: contactsCloseAt(new Date(d.ends_at)).toISOString(),
        no_show_at: null,
        no_show_by: null,
        departure_id: d.id,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      return { booking };
    });
    if ('problems' in made) return sendError(res, 400, 'invalid_request', { fields: [...made.problems] });
    res
      .status(201)
      .json(bookingView(made.booking, [], null, departureIn(await departuresOf(db, [made.booking]), made.booking)));
  }

  router.post('/account/bookings', requireAccount, async (req, res) => {
    if (!canBook(signedInAccount(res))) return sendError(res, 403, 'bookings_closed');
    const body = readBody(BookingRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const listing = await bookable(db, body.listing_id, now());
    if (!listing) return sendError(res, 404, 'not_found');
    const at = now();
    // The visitor's phone for the contact details (C4, Q266): the one sent, else the one kept; kept for next time.
    const phone = body.phone ?? account.phone ?? null;
    if (!phone)
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'phone', message: 'phone_needed' }] });
    if (phone !== account.phone) {
      await db('accounts')
        .where({ id: account.id })
        .update({ phone, updated_at: toDbTime(at) });
    }
    await lapseUnpaid(db, at);
    // The visitor's earlier tries at this listing that were never paid give their places back (one booking at a time).
    const earlier = (await db('bookings')
      .where({ account_id: account.id, listing_type: listing.type, listing_id: listing.id, status: 'paying' })
      .select('id')) as { id: string }[];
    for (const { id } of earlier) await leaveUnpaid(db, id, at);

    // A transport trip (Stage F7): its own checks, and its vehicle kept for the trip's length.
    // The new Driver's whole car on one of its routes (Stage H2).
    if (listing.transport && isRoutesService(listing.transport.service)) {
      // Seats on one of its shared departures (Stage H3).
      if (body.departure_id) return bookSeat(res, account.id, phone, listing, listing.transport, body, at);
      return bookRide(res, account.id, phone, listing, listing.transport, body, at);
    }
    if (body.departure_id) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'departure_id', message: 'value_invalid' }] });
    }
    if (listing.transport) return bookTrip(res, account.id, phone, listing, listing.transport, body, at);
    // A place to stay (Stage F9): its own checks, and its rooms taken night by night.
    if (listing.stay) return bookStay(res, account.id, phone, listing, listing.stay, body, at);
    if (body.trip || body.stay || body.ride) {
      const field = body.trip ? 'trip' : body.stay ? 'stay' : 'ride';
      return sendError(res, 400, 'invalid_request', { fields: [{ field, message: 'value_invalid' }] });
    }

    // The version (none named: the first) and who's coming (an app made before F5 sends guests: adults).
    const version = versionById(listing.versions, body.version_id);
    if (!version || !versionReady(version)) {
      return sendError(res, 400, 'invalid_request', {
        fields: [{ field: 'version_id', message: 'version_unavailable' }],
      });
    }
    const party: Party =
      body.adults !== undefined
        ? { adults: body.adults, children: body.children ?? 0, infants: body.infants ?? 0 }
        : { adults: body.guests ?? 0, children: 0, infants: 0 };
    const problems: FieldProblem[] = [];
    if (!bookableDay(body.day, petraDate(at)) || (await dayMarked(db, listing, body.day))) {
      problems.push({ field: 'day', message: 'day_unavailable' });
    } else if (!versionTimes(listing, version, body.day).includes(body.start_time)) {
      problems.push({ field: 'start_time', message: 'time_unavailable' });
    } else if (!stillBookable(startsAtOf(body.day, body.start_time), listing.rules.book_until_hours, at)) {
      problems.push({ field: 'start_time', message: 'too_late' });
    }
    const partyIssue = partyProblem(version, party, listing.agesAsked);
    if (partyIssue) problems.push({ field: body.adults !== undefined ? 'adults' : 'guests', message: partyIssue });
    const quote = quoteOf(version, party, listing.agesAsked);
    if (problems.length > 0 || !quote) return sendError(res, 400, 'invalid_request', { fields: problems });

    const startsAt = startsAtOf(body.day, body.start_time);
    const total = quote.total_fils;
    const places = version.places ?? 0;
    // One booking of a listing at a time (the listing's row is locked on MySQL), so its places are never oversold.
    // Its contact details close 3 days after it ends (C4, Q262–Q264).
    const closeAt = contactsCloseAt(serviceEndOf(startsAt, null, version.duration_min ?? null)).toISOString();
    const made = await db.transaction(async (trx) => {
      // SQLite (tests, local development) runs one write at a time already.
      if ((trx.client as { dialect?: string }).dialect === 'mysql') {
        await trx('activities').where({ id: listing.id }).forUpdate().first('id');
      }
      const left = places - (await placesTaken(trx, listing, version.id, body.day, body.start_time));
      if (quote.places > left) return null;
      // It waits for its payment, its places kept for 15 minutes (Q152 A); the provider hears of it once it is paid.
      const booking: Booking = {
        id: newId(at.getTime()),
        code: await newCode(trx),
        account_id: account.id,
        provider_id: listing.provider.id,
        listing_type: 'activities',
        listing_id: listing.id,
        listing_name: listing.name,
        provider_name: listing.provider.name,
        day: body.day,
        start_time: body.start_time,
        starts_at: startsAt.toISOString(),
        guests: quote.people,
        price_fils: version.price_fils ?? 0,
        price_unit: version.price_unit,
        total_fils: total,
        ...bookingSplit(total),
        meeting_point: listing.meetingPoint,
        lng: listing.lng,
        lat: listing.lat,
        instant: listing.rules.instant_confirm,
        version_id: version.id,
        version_name: version.name,
        adults: party.adults,
        children: party.children,
        infants: party.infants,
        lines: [...quote.lines],
        places_used: quote.places,
        cancellation: listing.cancellation,
        ends_at: null,
        trip: null,
        stay: null,
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        payout_id: null,
        visitor_phone: phone,
        contacts_open_at: null,
        contacts_close_at: closeAt,
        no_show_at: null,
        no_show_by: null,
        departure_id: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      return booking;
    });
    if (!made) {
      const field = body.adults !== undefined ? 'adults' : 'guests';
      return sendError(res, 400, 'invalid_request', { fields: [{ field, message: 'places_left' }] });
    }
    res.status(201).json(bookingView(made));
  });

  /** One of the visitor's bookings, or undefined. */
  const ownBooking = async (accountId: string, id: unknown): Promise<Booking | undefined> => {
    const row = (await db('bookings')
      .where({ id: String(id), account_id: accountId })
      .first()) as Row | undefined;
    return row ? readBooking(row) : undefined;
  };

  router.post('/account/bookings/:id/pay', requireAccount, async (req, res) => {
    const signed = myAccount(res);
    if (!canBook(signed)) return sendError(res, 403, 'bookings_closed');
    const at = now();
    await lapseUnpaid(db, at);
    const b = await ownBooking(signed.account.id, req.params.id);
    if (!b) return sendError(res, 404, 'not_found');
    // Paid already, not paid in time, or gone: nothing to pay.
    if (b.status !== 'paying') return sendError(res, 409, 'not_allowed_now');
    const { token } = await startCharge(db, b, at);
    // The sandbox's page is the API's own: the app opens it from the API's address.
    const result: PayStartView = {
      url: `/pay/sandbox/${token}`,
      pay_by: payByOf(new Date(b.created_at)).toISOString(),
    };
    res.status(201).json(result);
  });

  router.get('/account/bookings', requireAccount, async (_req, res) => {
    const { account } = myAccount(res);
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const rows = (await db('bookings')
      .where({ account_id: account.id })
      .whereNot({ status: 'unpaid' })
      .orderBy('starts_at', 'asc')
      .limit(500)
      .select('*')) as Record<string, unknown>[];
    const bookings = rows.map(readBooking);
    const payments = await paymentsOf(
      db,
      bookings.map((b) => b.id),
    );
    const contacts = await providerContacts(db, bookings, at);
    const departures = await departuresOf(db, bookings);
    const all = bookings.map((b) =>
      bookingView(b, payments.get(b.id) ?? [], contacts.get(b.id) ?? null, departureIn(departures, b)),
    );
    // The next first (in the order they come), then the rest, newest first.
    const ahead = (b: BookingView) =>
      Date.parse(b.starts_at) > at.getTime() &&
      (b.status === 'paying' || b.status === 'waiting' || b.status === 'confirmed');
    const result: MyBookingsView = { bookings: [...all.filter(ahead), ...all.filter((b) => !ahead(b)).reverse()] };
    res.json(result);
  });

  router.get('/account/bookings/:id', requireAccount, async (req, res) => {
    const { account } = myAccount(res);
    await expireBookings(db, now(), mailer, pack);
    const b = await ownBooking(account.id, req.params.id);
    if (!b) return sendError(res, 404, 'not_found');
    res.json(await visitorView(db, b, now()));
  });

  router.post('/account/bookings/:id/cancel', requireAccount, async (req, res) => {
    const { account } = myAccount(res);
    const at = now();
    await expireBookings(db, at, mailer, pack);
    const before = await ownBooking(account.id, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    // Still being paid: left; its places go back at once, and nothing was charged.
    if (before.status === 'paying') {
      if (!(await leaveUnpaid(db, before.id, at))) return sendError(res, 409, 'not_allowed_now');
      const left = await ownBooking(account.id, before.id);
      return res.json(await visitorView(db, left ?? before, now()));
    }
    const startsAt = new Date(before.starts_at);
    if ((before.status !== 'waiting' && before.status !== 'confirmed') || startsAt.getTime() <= at.getTime()) {
      return sendError(res, 409, 'not_allowed_now');
    }
    // By the booking's own rule (Q156): free until 24 hours before, or non-refundable.
    const refund = visitorRefundFor(before.cancellation, startsAt, at);
    const changed = await db('bookings')
      .where({ id: before.id, status: before.status })
      .update({
        status: 'cancelled',
        cancelled_by: 'visitor',
        refund,
        ended_at: toDbTime(at),
        updated_at: toDbTime(at),
      });
    if (changed !== 1) return sendError(res, 409, 'not_allowed_now');
    const b: Booking = { ...before, status: 'cancelled', cancelled_by: 'visitor', refund, ended_at: at.toISOString() };
    const mail = await mailBooking(db, b);
    const providerAccount = await providerAccountOf(db, b.provider_id);
    await tell(db, providerAccount, 'booking_visitor_cancelled', b, at);
    await send(mailer, emails.visitorCancelled(account.email, mail));
    const providerEmail = await emailOf(db, providerAccount);
    await send(mailer, providerEmail ? emails.providerVisitorCancelled(providerEmail, mail) : null);
    if (refund === 'full') await refundAndTell(db, b, at, mailer);
    res.json(await visitorView(db, b, now()));
  });

  return router;
}
