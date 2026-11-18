// Bookings (C2.1, Mohamad 2026-11-10; Q104–Q118) and paying for them (Part 6, Mohamad approved 2026-11-17; Q105 A,
// Q152 A, Q153 A):
//
//   GET  /bookings/open                       whether booking is switched on for this visitor (off for real visitors
//                                             until the real payment company, Q109; on for the named accounts, Q153 A)
//   GET  /bookings/times?listing=&day=        a bookable listing's start times that day, with the places left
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
// marked sold out or not operating (B2); the start time is one of the listing's (or every 30 minutes in its opening
// hours, Q113) and not later than its "book until"; the number (counted in the listing's price unit, Q147 A) is at
// most its "up to" and the places left at that time (Q112). Once paid it is confirmed at once when the listing says
// "Confirm instantly" (Q106); otherwise the provider has 24 hours from the payment, or until the start if sooner, and
// an unanswered booking expires (Q107). Only then are the visitor and the provider told, in Notifications and by email
// (Q98), with the visitor's receipt (Q103). The provider never sees a booking that was not paid.
import { randomInt } from 'node:crypto';
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  BOOKING_CODE_LETTERS,
  BookingRequestSchema,
  HOLDS_PLACES,
  PAY_HOLD_MIN,
  bookableDay,
  bookingRulesOf,
  bookingSplit,
  bookingTotalFils,
  isUlid,
  newId,
  payByOf,
  petraDate,
  startTimesOn,
  startsAtOf,
  stillBookable,
  visitorRefund,
} from '@petra-city/shared';
import type {
  Booking,
  BookingRules,
  BookingTimesView,
  BookingView,
  BookingsOpenView,
  FieldProblem,
  HoursInput,
  LocalizedText,
  MyBookingsView,
  NotificationKind,
  PayStartView,
  Payment,
} from '@petra-city/shared';
import { notify } from '../accounts/notifications.ts';
import { myAccount, requireAccount, signedInAccount } from '../accounts/sessions.ts';
import type { SignedInAccount } from '../accounts/sessions.ts';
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
import { toDbTime } from '../time.ts';
import * as emails from './emails.ts';
import type { MailBooking } from './emails.ts';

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
}

/** A listing that can be booked now, with what a booking keeps from its published copy. */
interface Bookable {
  readonly id: string;
  readonly name: string;
  readonly rules: BookingRules & {
    readonly book_until_hours: number;
    readonly max_guests: number;
    readonly places: number;
  };
  readonly hours: HoursInput | null;
  readonly durationMin: number | null;
  readonly priceFils: number;
  readonly priceUnit: string | null;
  readonly meetingPoint: string | null;
  readonly lng: number | null;
  readonly lat: number | null;
  readonly provider: { readonly id: string; readonly accountId: string; readonly name: string; readonly email: string };
}

type Row = Record<string, unknown>;

const english = (value: unknown): string | null =>
  value && typeof value === 'object' ? ((value as LocalizedText).en ?? null) : typeof value === 'string' ? value : null;

/**
 * The listing as the app shows it (its published copy), when it can be booked: it has its booking rules, a price that
 * gives a total (Q111), and its provider is approved. Things To Do and Tour Guides only for now (Q104).
 */
async function bookable(db: Knex, listingId: string): Promise<Bookable | null> {
  if (!isUlid(listingId)) return null;
  const row = (await db('activities').where({ id: listingId }).first('id', 'provider_id', 'published_data')) as
    { id: string; provider_id: string | null; published_data: unknown } | undefined;
  if (!row?.published_data || !row.provider_id) return null;
  const pd = parseJson(row.published_data) as Record<string, unknown>;
  const rules = bookingRulesOf(pd);
  if (!rules || rules.book_until_hours === null || rules.max_guests === null || rules.places === null) return null;
  const priceFils = typeof pd.price_fils === 'number' ? pd.price_fils : null;
  const priceUnit = typeof pd.price_unit === 'string' ? pd.price_unit : null;
  const durationMin = typeof pd.duration_min === 'number' ? pd.duration_min : null;
  if (priceFils === null || bookingTotalFils(priceUnit, priceFils, 1, durationMin) === null) return null;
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
  const profile = provider.profile_published
    ? (parseJson(provider.profile_published) as { display_name?: string })
    : null;
  return {
    id: row.id,
    name: english(pd.title) ?? '',
    rules: {
      ...rules,
      book_until_hours: rules.book_until_hours,
      max_guests: rules.max_guests,
      places: rules.places,
    },
    hours: (pd.hours ?? null) as HoursInput | null,
    durationMin,
    priceFils,
    priceUnit,
    meetingPoint: english(rules.meeting_point),
    lng: typeof pd.lng === 'number' ? pd.lng : null,
    lat: typeof pd.lat === 'number' ? pd.lat : null,
    provider: {
      id: provider.id,
      accountId: provider.account_id,
      name: profile?.display_name || provider.business_name,
      email: provider.email,
    },
  };
}

/** The day is marked sold out or not operating in the provider's calendar (B2). */
async function dayMarked(db: Knex, listingId: string, day: string): Promise<boolean> {
  const mark = await db('listing_availability')
    .where({ listing_type: 'activities', listing_id: listingId, day })
    .first();
  return mark !== undefined;
}

/**
 * How many are already booked at that time (or that day, for "any time in opening hours"), in bookings that hold
 * places: being paid (for its 15 minutes), waiting for the provider, confirmed or checked in.
 */
async function placesTaken(db: Knex, listing: Bookable, day: string, time: string): Promise<number> {
  const query = db('bookings')
    .where({ listing_type: 'activities', listing_id: listing.id, day })
    .whereIn('status', HOLDS_PLACES);
  if (listing.rules.timing === 'start_times') query.andWhere({ start_time: time });
  const row = (await query.sum({ n: 'guests' }).first()) as { n: number | string | null } | undefined;
  return Number(row?.n ?? 0);
}

/** A booking code no booking has yet. */
async function newCode(db: Knex): Promise<string> {
  for (let i = 0; i < 20; i += 1) {
    const code = `PC-${Array.from({ length: 4 }, () => BOOKING_CODE_LETTERS[randomInt(BOOKING_CODE_LETTERS.length)]).join('')}`;
    if (!(await db('bookings').where({ code }).first('id'))) return code;
  }
  throw new Error('No free booking code after 20 tries');
}

export const bookingView = (b: Booking, payments: readonly Payment[] = []): BookingView => ({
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
});

export const readBooking = (row: Record<string, unknown>) => fromRow<Booking>('bookings', row);

/** One booking as its visitor sees it, with its payments. */
const visitorView = async (db: Knex, b: Booking): Promise<BookingView> =>
  bookingView(b, await paymentsOfBooking(db, b.id));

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
  if (!b.price_unit) return b;
  const row = (await db('options').where({ list: 'price_unit', value: b.price_unit }).first('label')) as
    { label: unknown } | undefined;
  return { ...b, unit_label: row ? english(parseJson(row.label)) : null };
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
 * provider are told. Also ends the bookings not paid in time (lapseUnpaid). Run before bookings are read, and at most
 * once a minute on other requests.
 */
export async function expireBookings(db: Knex, at: Date, mailer?: Mailer | null): Promise<number> {
  await lapseUnpaid(db, at);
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
  return expired;
}

/**
 * Runs the expiry at most once a minute (per API process), on the requests that use the database. `onExpired` runs when
 * bookings expired (the ranking file is written again: they count against their providers, Stage F1).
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
    const refund = visitorRefund(new Date(before.starts_at), at);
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

/** A booking still being paid, left: not paid, its places back at once, its payment page closed. */
async function leaveUnpaid(db: Knex, id: string, at: Date): Promise<boolean> {
  const changed = await db('bookings')
    .where({ id, status: 'paying' })
    .update({ status: 'unpaid', ended_at: toDbTime(at), updated_at: toDbTime(at) });
  if (changed !== 1) return false;
  await cancelPending(db, id, at);
  return true;
}

export function bookingRoutes({ db, now, mailer = null, open, testers = [] }: BookingDependencies): Router {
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

  router.get('/bookings/times', async (req, res) => {
    if (!canBook(signedInAccount(res))) return sendError(res, 403, 'bookings_closed');
    const listingId = String(req.query.listing ?? '');
    const day = String(req.query.day ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'day', message: 'date_invalid' }] });
    }
    const listing = await bookable(db, listingId);
    if (!listing) return sendError(res, 404, 'not_found');
    const at = now();
    // Places kept for a payment that did not come go back first (Q152 A).
    await lapseUnpaid(db, at);
    const dayClosed = !bookableDay(day, petraDate(at)) || (await dayMarked(db, listing.id, day));
    const times: BookingTimesView['times'][number][] = [];
    if (!dayClosed) {
      for (const time of startTimesOn(listing.rules, listing.hours, listing.durationMin, day)) {
        const left = Math.max(0, listing.rules.places - (await placesTaken(db, listing, day, time)));
        const late = !stillBookable(startsAtOf(day, time), listing.rules.book_until_hours, at);
        times.push({ time, left, closed: late ? 'too_late' : left === 0 ? 'full' : null });
      }
    }
    const result: BookingTimesView = { day, day_closed: dayClosed, times, max_guests: listing.rules.max_guests };
    res.json(result);
  });

  router.post('/account/bookings', requireAccount, async (req, res) => {
    if (!canBook(signedInAccount(res))) return sendError(res, 403, 'bookings_closed');
    const body = readBody(BookingRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const listing = await bookable(db, body.listing_id);
    if (!listing) return sendError(res, 404, 'not_found');
    const at = now();
    await lapseUnpaid(db, at);
    // The visitor's earlier tries at this listing that were never paid give their places back (one booking at a time).
    const earlier = (await db('bookings')
      .where({ account_id: account.id, listing_type: 'activities', listing_id: listing.id, status: 'paying' })
      .select('id')) as { id: string }[];
    for (const { id } of earlier) await leaveUnpaid(db, id, at);

    const problems: FieldProblem[] = [];
    if (!bookableDay(body.day, petraDate(at)) || (await dayMarked(db, listing.id, body.day))) {
      problems.push({ field: 'day', message: 'day_unavailable' });
    } else if (!startTimesOn(listing.rules, listing.hours, listing.durationMin, body.day).includes(body.start_time)) {
      problems.push({ field: 'start_time', message: 'time_unavailable' });
    } else if (!stillBookable(startsAtOf(body.day, body.start_time), listing.rules.book_until_hours, at)) {
      problems.push({ field: 'start_time', message: 'too_late' });
    }
    if (body.guests > listing.rules.max_guests) problems.push({ field: 'guests', message: 'too_many_guests' });
    if (problems.length > 0) return sendError(res, 400, 'invalid_request', { fields: problems });

    const startsAt = startsAtOf(body.day, body.start_time);
    const total = bookingTotalFils(listing.priceUnit, listing.priceFils, body.guests, listing.durationMin) ?? 0;
    // One booking of a listing at a time (the listing's row is locked on MySQL), so its places are never oversold.
    const made = await db.transaction(async (trx) => {
      // SQLite (tests, local development) runs one write at a time already.
      if ((trx.client as { dialect?: string }).dialect === 'mysql') {
        await trx('activities').where({ id: listing.id }).forUpdate().first('id');
      }
      const left = listing.rules.places - (await placesTaken(trx, listing, body.day, body.start_time));
      if (body.guests > left) return null;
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
        guests: body.guests,
        price_fils: listing.priceFils,
        price_unit: listing.priceUnit,
        total_fils: total,
        ...bookingSplit(total),
        meeting_point: listing.meetingPoint,
        lng: listing.lng,
        lat: listing.lat,
        instant: listing.rules.instant_confirm,
        status: 'paying',
        reply_by: null,
        cancelled_by: null,
        cancel_reason: null,
        refund: null,
        confirmed_at: null,
        ended_at: null,
        checked_in_at: null,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
      };
      await trx('bookings').insert(toRow('bookings', booking));
      return booking;
    });
    if (!made) return sendError(res, 400, 'invalid_request', { fields: [{ field: 'guests', message: 'places_left' }] });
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
    await expireBookings(db, at, mailer);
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
    const all = bookings.map((b) => bookingView(b, payments.get(b.id) ?? []));
    // The next first (in the order they come), then the rest, newest first.
    const ahead = (b: BookingView) =>
      Date.parse(b.starts_at) > at.getTime() &&
      (b.status === 'paying' || b.status === 'waiting' || b.status === 'confirmed');
    const result: MyBookingsView = { bookings: [...all.filter(ahead), ...all.filter((b) => !ahead(b)).reverse()] };
    res.json(result);
  });

  router.get('/account/bookings/:id', requireAccount, async (req, res) => {
    const { account } = myAccount(res);
    await expireBookings(db, now(), mailer);
    const b = await ownBooking(account.id, req.params.id);
    if (!b) return sendError(res, 404, 'not_found');
    res.json(await visitorView(db, b));
  });

  router.post('/account/bookings/:id/cancel', requireAccount, async (req, res) => {
    const { account } = myAccount(res);
    const at = now();
    await expireBookings(db, at, mailer);
    const before = await ownBooking(account.id, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    // Still being paid: left; its places go back at once, and nothing was charged.
    if (before.status === 'paying') {
      if (!(await leaveUnpaid(db, before.id, at))) return sendError(res, 409, 'not_allowed_now');
      const left = await ownBooking(account.id, before.id);
      return res.json(await visitorView(db, left ?? before));
    }
    const startsAt = new Date(before.starts_at);
    if ((before.status !== 'waiting' && before.status !== 'confirmed') || startsAt.getTime() <= at.getTime()) {
      return sendError(res, 409, 'not_allowed_now');
    }
    const refund = visitorRefund(startsAt, at);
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
    res.json(await visitorView(db, b));
  });

  return router;
}
