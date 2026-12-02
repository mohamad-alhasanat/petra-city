// Earnings, payouts and contact details (C4; Mohamad 2026-11-29, Q246–Q271; canvas "Petra City · C4 Money and
// payouts", approved 2026-11-29).
//
// - A provider is paid only after the service has started, never because of the booking or payment date: until then
//   Petra City holds the visitor's payment. The service date is the booking's first day (`day`: a stay's check-in,
//   the first day of a tour or trip lasting several days, Q254).
// - Payouts are made on the 22nd of each month, or on the next Sunday when the 22nd is a Friday or Saturday (Q246,
//   Q251), for services that started by the 20th (Q250), once the provider's balance is at least 20 JOD (Q79); a
//   smaller balance waits for the next payout. Petra City pays the transfer fees (Q252).
// - Payouts go to an IBAN, a CliQ alias or a CliQ mobile number, with the account holder's name (Q247), stored
//   encrypted; only Petra City sees them in full.
// - Contact details: the visitor and the provider see each other's name and phone once the provider has confirmed and
//   the free cancellation has ended (at confirmation for a non-refundable booking, or one made after that time),
//   until 3 days after the service ends; hidden at once when the booking is cancelled (Q262–Q264).
import { z } from 'zod';
import { addDays } from './availability.ts';
import type { BookingCancellation, BookingStatus, PayoutMethod, Refund } from './booking.ts';
import { freeUntilOf } from './bookings.ts';
import { jordanMobile } from './phones.ts';

// ── The payout calendar ─────────────────────────────────────────────────────────────────────────

/** The day of the month payouts are made (Q246). */
export const PAYOUT_DAY_OF_MONTH = 22;
/** The last service day a month's payout covers (Q250): services that started by the 20th. */
export const PAYOUT_LAST_SERVICE_DAY = 20;
/** The smallest balance paid out (Q79): 20 JOD. A smaller one waits, except a provider's last payout (Q249). */
export const PAYOUT_MIN_FILS = 20_000;

const pad = (n: number) => String(n).padStart(2, '0');
/** The month after a month ('YYYY-MM'). */
export function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
}

/** The month before a month ('YYYY-MM'). */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}

/**
 * A month's payout day ('YYYY-MM' → 'YYYY-MM-DD'): the 22nd, or the next Sunday when the 22nd is a Friday or Saturday
 * (Q251: 22 Jan 2027 is a Friday, so Sun 24 Jan).
 */
export function payoutDayOf(month: string): string {
  const day = `${month}-${pad(PAYOUT_DAY_OF_MONTH)}`;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday === 5 ? addDays(day, 2) : weekday === 6 ? addDays(day, 1) : day;
}

/** A payout: its day, and the last service day it covers. */
export interface PayoutDate {
  readonly payout_day: string;
  readonly last_service_day: string;
}
const payoutOfMonth = (month: string): PayoutDate => ({
  payout_day: payoutDayOf(month),
  last_service_day: `${month}-${pad(PAYOUT_LAST_SERVICE_DAY)}`,
});

/** The first payout that covers a service on `day`: this month's when it starts by the 20th, else next month's. */
export function payoutOfService(day: string): PayoutDate {
  const month = day.slice(0, 7);
  return Number(day.slice(8, 10)) <= PAYOUT_LAST_SERVICE_DAY ? payoutOfMonth(month) : payoutOfMonth(nextMonth(month));
}

/** The next payout on or after `today`: this month's until its payout day has passed, then next month's. */
export function nextPayout(today: string): PayoutDate {
  const month = today.slice(0, 7);
  const now = payoutOfMonth(month);
  return today <= now.payout_day ? now : payoutOfMonth(nextMonth(month));
}

/**
 * The payout being made now (C4.2): the latest one whose services have all started (its last service day is before
 * today). From the 21st it is this month's; until the 20th, last month's, which stays open for what it could not pay on
 * its day (Petra City paying late, or payout details added after it) until the next payout's services have all started.
 */
export function openPayout(today: string): PayoutDate {
  const month = today.slice(0, 7);
  return Number(today.slice(8, 10)) > PAYOUT_LAST_SERVICE_DAY
    ? payoutOfMonth(month)
    : payoutOfMonth(previousMonth(month));
}

/** The payout after one. */
export const payoutAfter = (p: PayoutDate): PayoutDate => payoutOfMonth(nextMonth(p.last_service_day.slice(0, 7)));

/** One booking's money not paid out or refunded yet: its service day, the provider's 80%, and whether it started. */
export interface UnpaidMoney {
  readonly booking_id: string;
  readonly day: string;
  readonly provider_fils: number;
  /** The service has started: the money is due. Until then Petra City holds it. */
  readonly started: boolean;
}

/** Where a provider's money that is due goes (C4.2). */
export interface PayoutPlan {
  /** The payout being made now (`openPayout`). */
  readonly open: PayoutDate;
  /** What it pays them: their started services up to its last service day, not paid yet (older ones included). */
  readonly in_open: MoneyTotal;
  /** Paid in it: 20 JOD or more, or the provider is leaving Petra City (Q249). Otherwise it waits for the next one. */
  readonly open_due: boolean;
  /**
   * Their next payout: the open one while it is still to come or still owes them money (made late, or waiting for
   * their payout details); otherwise the one after it.
   */
  readonly next: PayoutDate;
  /** What their next payout pays them so far: the open one's money, or the one after's with what waited. */
  readonly in_next: MoneyTotal;
  /** Their next payout's money is under 20 JOD, so it waits for a later one (never for a provider leaving). */
  readonly below_minimum: boolean;
  /** Each started booking's payout day; null while it waits under 20 JOD. Bookings not started are not in it. */
  readonly payout_days: ReadonlyMap<string, string | null>;
}

const totalOf = (list: readonly UnpaidMoney[]): MoneyTotal => ({
  amount_fils: list.reduce((n, m) => n + m.provider_fils, 0),
  bookings: list.length,
});

/**
 * Where a provider's due money goes, as of `today` (C4.2): the services that started by the open payout's last
 * service day are paid in it, together, once they come to 20 JOD (or the provider is leaving); a smaller sum waits and
 * joins the next payout. Services that started after it are in the next payout.
 */
export function payoutPlan(money: readonly UnpaidMoney[], leaving: boolean, today: string): PayoutPlan {
  const open = openPayout(today);
  const after = payoutAfter(open);
  const started = money.filter((m) => m.started);
  const inOpen = started.filter((m) => m.day <= open.last_service_day);
  const inAfter = started.filter((m) => m.day > open.last_service_day);
  const openTotal = totalOf(inOpen);
  const openDue = openTotal.amount_fils > 0 && (leaving || openTotal.amount_fils >= PAYOUT_MIN_FILS);
  const days = new Map<string, string | null>();
  if (today <= open.payout_day || openDue) {
    for (const m of inOpen) days.set(m.booking_id, openDue ? open.payout_day : null);
    for (const m of inAfter) days.set(m.booking_id, after.payout_day);
    return {
      open,
      in_open: openTotal,
      open_due: openDue,
      next: open,
      in_next: openTotal,
      below_minimum: openTotal.amount_fils > 0 && !openDue,
      payout_days: days,
    };
  }
  // The open payout owes them nothing more: what waited in it joins the next one.
  const nextList = [...inOpen, ...inAfter];
  const nextTotal = totalOf(nextList);
  const below = nextTotal.amount_fils > 0 && !leaving && nextTotal.amount_fils < PAYOUT_MIN_FILS;
  for (const m of nextList) days.set(m.booking_id, below ? null : after.payout_day);
  return {
    open,
    in_open: openTotal,
    open_due: false,
    next: after,
    in_next: nextTotal,
    below_minimum: below,
    payout_days: days,
  };
}

// ── A booking's money ───────────────────────────────────────────────────────────────────────────

/**
 * Where a booking's money stands for its provider and for Petra City:
 * - `held`: paid by the visitor; the service has not started yet (Petra City holds it);
 * - `due`: the service has started; it is in a payout (`waiting` when the provider's balance is under 20 JOD, which
 *   only the provider's whole balance tells: `waiting` is set where the balances are added up);
 * - `refund_due`: refunded by the rules, but the refund has not gone through yet (with the real payment company);
 * - `refunded`: paid back in full: no payout, no commission;
 * - `paid`: in a payout marked paid.
 */
export const MONEY_STATES = ['held', 'due', 'waiting', 'refund_due', 'refunded', 'paid'] as const;
export type MoneyState = (typeof MONEY_STATES)[number];

/** What a booking's money state is read from. */
export interface MoneyFacts {
  readonly status: BookingStatus;
  readonly refund: Refund | null;
  readonly starts_at: string;
  /** The payout it was paid in, if any. */
  readonly payout_id: string | null;
  /** What the visitor paid (done charges) and what went back (done refunds), in fils. */
  readonly paid_fils: number;
  readonly refunded_fils: number;
}

/** A booking that was refunded in full under the rules: declined, expired, or cancelled with a full refund. */
const refundedByRule = (f: Pick<MoneyFacts, 'status' | 'refund'>): boolean =>
  f.status === 'declined' || f.status === 'expired' || (f.status === 'cancelled' && f.refund === 'full');

/**
 * A booking's money state now, or null when nothing was paid (being paid, never paid, or made before payments). A
 * cancellation its rule does not refund keeps the money: the provider is paid their 80% once its service date comes
 * (Q267, Q268).
 */
export function moneyStateOf(f: MoneyFacts, at: Date): Exclude<MoneyState, 'waiting'> | null {
  if (f.paid_fils <= 0) return null;
  if (f.payout_id !== null) return 'paid';
  if (refundedByRule(f)) return f.refunded_fils >= f.paid_fils ? 'refunded' : 'refund_due';
  return Date.parse(f.starts_at) > at.getTime() ? 'held' : 'due';
}

// ── Contact details (Q262–Q266) ─────────────────────────────────────────────────────────────────

/** How long after the service ends contact details stay shown. */
export const CONTACT_DAYS_AFTER = 3;
const HOUR_MS = 60 * 60 * 1000;

/**
 * When a confirmed booking's contact details open: when its free cancellation ends, or at confirmation for a
 * non-refundable booking and for one confirmed after that time (booked after it had ended).
 */
export function contactsOpenAt(cancellation: BookingCancellation, startsAt: Date, confirmedAt: Date): Date {
  const free = freeUntilOf(cancellation, startsAt);
  return free === null || free.getTime() <= confirmedAt.getTime() ? confirmedAt : free;
}

/** When they close: 3 days after the service ends (a stay's check-out, a trip's or a tour's end). */
export const contactsCloseAt = (endsAt: Date): Date => new Date(endsAt.getTime() + CONTACT_DAYS_AFTER * 24 * HOUR_MS);

/** When a booked service ends: its own end (a stay's check-out, a trip's), else its start plus its length. */
export function serviceEndOf(startsAt: Date, endsAt: Date | null, durationMin: number | null): Date {
  if (endsAt !== null) return endsAt;
  return new Date(startsAt.getTime() + Math.max(0, durationMin ?? 0) * 60 * 1000);
}

/** Whether a booking's contact details show now: confirmed (or checked in), and between its open and close times. */
export function contactsShown(
  b: {
    readonly status: BookingStatus;
    readonly contacts_open_at: string | null;
    readonly contacts_close_at: string | null;
  },
  at: Date,
): boolean {
  if (b.status !== 'confirmed' && b.status !== 'checked_in') return false;
  if (b.contacts_open_at === null || b.contacts_close_at === null) return false;
  const now = at.getTime();
  return Date.parse(b.contacts_open_at) <= now && now < Date.parse(b.contacts_close_at);
}

/**
 * The contact details' opening time for a booking confirmed at `at`, or null for one made before contact details
 * (no closing time was set when it was booked).
 */
export function contactsOpenOnConfirm(
  b: {
    readonly cancellation: BookingCancellation;
    readonly starts_at: string;
    readonly contacts_close_at: string | null;
  },
  at: Date,
): string | null {
  return b.contacts_close_at === null ? null : contactsOpenAt(b.cancellation, new Date(b.starts_at), at).toISOString();
}

/** The other side of a booking, as its contact details show them: a name and a phone in international form. */
export interface ContactView {
  readonly name: string;
  readonly phone: string;
}

/**
 * A booking's contact details as its visitor or its provider sees them: shown (the other side's name and phone), or
 * not yet (when they open, if known), or no longer.
 */
export interface BookingContactView {
  /** The other side, while shown; null otherwise. */
  readonly contact: ContactView | null;
  /** When they open (null: not confirmed yet, or a booking made before contact details). */
  readonly opens_at: string | null;
  /** When they close. */
  readonly closes_at: string | null;
}

// ── Payout details (Q247) ───────────────────────────────────────────────────────────────────────

/** An IBAN as typed, without spaces or dashes, in capitals. */
export const normalIban = (text: string): string => text.replace(/[\s-]/g, '').toUpperCase();

/**
 * Whether an IBAN is a Jordanian one that checks out: JO, 2 check digits, a 4-letter bank code, 4 digits, then 18
 * letters or digits (30 in all), and its check digits right (ISO 13616: the number read from the rearranged IBAN
 * leaves 1 when divided by 97).
 */
export function ibanValid(iban: string): boolean {
  if (!/^JO\d{2}[A-Z]{4}\d{4}[A-Z0-9]{18}$/.test(iban)) return false;
  let rest = 0;
  for (const ch of iban.slice(4) + iban.slice(0, 4)) {
    const value = ch >= 'A' && ch <= 'Z' ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

/** A CliQ alias: letters and digits (a dot, a dash or an underscore inside), up to 40; its exact rules are CliQ's. */
export const CLIQ_ALIAS_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,38}[A-Za-z0-9])?$/;

const holderName = z.string().trim().min(2, 'text_required').max(100, 'text_too_long');
const password = z.string().min(1, 'password_required').max(1000);

/**
 * PUT /account/provider/payout-details: one of the three ways, with the account holder's name (as the bank or CliQ
 * shows it), and the provider's password once more, since payouts go there (my choice, approved with the canvas).
 */
export const PayoutDetailsRequestSchema = z.discriminatedUnion('method', [
  z.strictObject({
    method: z.literal('iban'),
    holder_name: holderName,
    bank_name: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
      z.string().trim().max(100, 'text_too_long').nullable(),
    ),
    iban: z.string().max(60, 'iban_invalid').transform(normalIban).refine(ibanValid, 'iban_invalid'),
    password,
  }),
  z.strictObject({
    method: z.literal('cliq_alias'),
    holder_name: holderName,
    alias: z.string().trim().regex(CLIQ_ALIAS_PATTERN, 'alias_invalid'),
    password,
  }),
  z.strictObject({
    method: z.literal('cliq_mobile'),
    holder_name: holderName,
    mobile: z
      .string()
      .max(32, 'mobile_invalid')
      .transform((text, ctx) => {
        const mobile = jordanMobile(text);
        if (mobile === null) {
          ctx.addIssue({ code: 'custom', message: 'mobile_invalid' });
          return z.NEVER;
        }
        return mobile;
      }),
    password,
  }),
]);
export type PayoutDetailsRequest = z.infer<typeof PayoutDetailsRequestSchema>;

/** What is sealed (encrypted) for a provider's payouts: the request without the password. */
export type PayoutDetails =
  | { readonly method: 'iban'; readonly holder_name: string; readonly bank_name: string | null; readonly iban: string }
  | { readonly method: 'cliq_alias'; readonly holder_name: string; readonly alias: string }
  | { readonly method: 'cliq_mobile'; readonly holder_name: string; readonly mobile: string };

/** The payout details without the password. */
export function payoutDetailsOf(request: PayoutDetailsRequest): PayoutDetails {
  switch (request.method) {
    case 'iban':
      return { method: 'iban', holder_name: request.holder_name, bank_name: request.bank_name, iban: request.iban };
    case 'cliq_alias':
      return { method: 'cliq_alias', holder_name: request.holder_name, alias: request.alias };
    case 'cliq_mobile':
      return { method: 'cliq_mobile', holder_name: request.holder_name, mobile: request.mobile };
  }
}

/** The last 4 characters of where payouts go, the only part shown outside Mark paid ("0302"). */
export function payoutEnding(details: PayoutDetails): string {
  const where =
    details.method === 'iban' ? details.iban : details.method === 'cliq_alias' ? details.alias : details.mobile;
  return where.slice(-4);
}

/** A provider's payout details as the provider sees them: how, and the last 4 characters. */
export interface PayoutDetailsView {
  readonly method: PayoutMethod;
  readonly ending: string;
  readonly updated_at: string;
}

// ── Earnings (Provider Mode, canvas board 4) ────────────────────────────────────────────────────

/** A booking's line in Earnings, and its "When you're paid" on the booking (canvas boards 4 and 6). */
export interface MoneyLineView {
  readonly booking_id: string;
  readonly code: string;
  readonly listing_name: string;
  readonly day: string;
  readonly guests: number;
  /** The provider's 80%, in fils (0 when refunded). */
  readonly provider_fils: number;
  readonly state: MoneyState;
  /** The payout it is in; once paid, the day it was paid (a payout can be sent after its day). */
  readonly payout_day: string | null;
  /** Cancelled late by the visitor: still paid (Q267). */
  readonly late_cancel: boolean;
  /** Petra City marked "Provider didn't show" (C4.2, Q255): refunded, not paid out. */
  readonly no_show: boolean;
  /** The statement it was paid in ("PO-000003"), once paid. */
  readonly payout_number: string | null;
}

/** An amount and how many bookings make it. */
export interface MoneyTotal {
  readonly amount_fils: number;
  readonly bookings: number;
}

/** GET /account/provider/earnings. */
export interface EarningsView {
  /** The next payout: its day, the last service day it covers, and what it holds for this provider. */
  readonly next_payout: PayoutDate & MoneyTotal;
  /** Under 20 JOD: it waits for a later payout. */
  readonly below_minimum: boolean;
  readonly held: MoneyTotal;
  readonly paid: MoneyTotal;
  /** This month's and last month's 80%, by the service's month. */
  readonly months: readonly { readonly month: string; readonly amount_fils: number }[];
  /** Their bookings' money, the latest service first (at most 50). */
  readonly lines: readonly MoneyLineView[];
  readonly details: PayoutDetailsView | null;
  /** The phone shown to their visitors (Q263); null until they add it. */
  readonly visitor_phone: string | null;
  /** Their money is the sandbox's: no real money (Q248). */
  readonly sandbox: boolean;
  /** Today in Petra: a next payout before it is one Petra City has not sent yet (C4.2). */
  readonly today: string;
  /** Their payouts, the newest first (C4.2), each with its statement. */
  readonly payouts: readonly PayoutListItemView[];
}

// ── Payouts and their statements (C4.2; canvas boards 3 and 4) ──────────────────────────────────

/** A payout's statement number as printed: "PO-000012" (each number once, in order). */
export const payoutNumber = (n: number): string => `PO-${String(n).padStart(6, '0')}`;

/** A payout in the provider's list (Earnings → Payouts). */
export interface PayoutListItemView {
  readonly id: string;
  readonly number: string;
  readonly payout_day: string;
  readonly last_service_day: string;
  readonly paid_on: string;
  readonly amount_fils: number;
  readonly bookings: number;
  readonly method: PayoutMethod;
  readonly ending: string;
  readonly sandbox: boolean;
}

/** A payout's statement: its bookings with the price, Petra City's 20% and the provider's 80% (emailed too). */
export interface PayoutStatementView extends PayoutListItemView {
  readonly reference: string | null;
  readonly lines: readonly {
    readonly code: string;
    readonly listing_name: string;
    readonly day: string;
    readonly total_fils: number;
    readonly commission_fils: number;
    readonly provider_fils: number;
  }[];
}
