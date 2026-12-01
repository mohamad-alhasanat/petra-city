// The Money page and payouts (C4.2; Mohamad 2026-11-29, Q246–Q268; canvas "Petra City · C4 Money and payouts",
// boards 1, 2, 3 and 10): what visitors paid and Petra City holds, what Mohamad must do (refunds to send, payouts due,
// chargebacks), every booking's money with why it was refunded or not, a booking's money timeline, "Provider didn't
// show", and Mark paid with each payout's statement. The rules themselves (the payout calendar, a booking's money
// state, contact details) are in payouts.ts.
import { z } from 'zod';
import type { BookingCancellation, BookingStatus, CancelledBy, PayoutMethod, Refund } from './booking.ts';
import { BOOKING_REASON_MAX } from './bookings.ts';
import type { MoneyTotal, PayoutDate } from './payouts.ts';

/** A payout's statement number as printed: "PO-000012" (each number once, in order). */
export const payoutNumber = (n: number): string => `PO-${String(n).padStart(6, '0')}`;

// ── Why the money went back, or stayed (board 1: "refund amount and reason") ───────────────────

/**
 * Why a booking's money went back to the visitor: they cancelled in the free time; the provider cancelled, declined or
 * didn't answer in time; Petra City cancelled (or the listing left Petra City); or the provider didn't show (marked by
 * Petra City, Q255).
 */
export const REFUND_REASONS = [
  'visitor_in_time',
  'provider_cancelled',
  'provider_declined',
  'provider_no_answer',
  'petra_city',
  'provider_no_show',
] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

/**
 * Why a booking's money was not refunded: cancelled after the free cancellation, a non-refundable listing, or the
 * service started without the visitor being checked in (Q257: the app can't tell a visitor who didn't come from one
 * who wasn't checked in).
 */
export const KEPT_REASONS = ['late_cancel', 'non_refundable', 'not_checked_in'] as const;
export type KeptReason = (typeof KEPT_REASONS)[number];

export type MoneyReason =
  { readonly kind: 'refund'; readonly code: RefundReason } | { readonly kind: 'kept'; readonly code: KeptReason };

/** What a booking's reason is read from. */
export interface ReasonFacts {
  readonly status: BookingStatus;
  readonly refund: Refund | null;
  readonly cancelled_by: CancelledBy | null;
  readonly cancellation: BookingCancellation;
  readonly no_show_at: string | null;
  readonly checked_in_at: string | null;
  readonly starts_at: string;
}

/** Why a booking's money went back or stayed; null while nothing says (held, or still on). */
export function moneyReasonOf(b: ReasonFacts, at: Date): MoneyReason | null {
  if (b.status === 'declined') return { kind: 'refund', code: 'provider_declined' };
  if (b.status === 'expired') return { kind: 'refund', code: 'provider_no_answer' };
  if (b.status === 'cancelled') {
    if (b.no_show_at !== null) return { kind: 'refund', code: 'provider_no_show' };
    if (b.cancelled_by === 'provider') return { kind: 'refund', code: 'provider_cancelled' };
    if (b.cancelled_by === 'petra_city') return { kind: 'refund', code: 'petra_city' };
    if (b.refund === 'full') return { kind: 'refund', code: 'visitor_in_time' };
    return { kind: 'kept', code: b.cancellation === 'non_refundable' ? 'non_refundable' : 'late_cancel' };
  }
  if (b.status === 'confirmed' && b.checked_in_at === null && Date.parse(b.starts_at) <= at.getTime()) {
    return { kind: 'kept', code: 'not_checked_in' };
  }
  return null;
}

/**
 * Whether Petra City can mark "Provider didn't show" now (Q255, Q258): a confirmed booking whose service has started,
 * not checked in (checking in shows they met), and not yet paid out.
 */
export const canMarkNoShow = (
  b: { readonly status: BookingStatus; readonly starts_at: string; readonly payout_id: string | null },
  at: Date,
): boolean => b.status === 'confirmed' && Date.parse(b.starts_at) <= at.getTime() && b.payout_id === null;

// ── The Money page (board 1) ────────────────────────────────────────────────────────────────────

/** A booking's money state on the Money page: the provider's (payouts.ts), or a chargeback (Q259, Q261). */
export const MONEY_ROW_STATES = ['held', 'refund_due', 'refunded', 'due', 'waiting', 'paid', 'chargeback'] as const;
export type MoneyRowState = (typeof MONEY_ROW_STATES)[number];

/** GET /marketplace/money/summary: the tiles. */
export interface MoneySummaryView {
  /** What visitors paid that is not paid out or refunded yet. */
  readonly held: MoneyTotal;
  /** Of that, what can still be refunded: bookings inside their free cancellation. */
  readonly refundable: MoneyTotal;
  /** The next payout: its day, what it pays and to how many providers (20 JOD or more, or leaving, Q249). */
  readonly next_payout: PayoutDate & { readonly amount_fils: number; readonly providers: number };
  /** Refunds the payment company could not make: Mohamad sends them. */
  readonly refunds_due: MoneyTotal;
  /** Petra City's 20% of this month's services that were not refunded. */
  readonly commission_month: { readonly month: string; readonly amount_fils: number };
  /** The money is the sandbox's (Q248): no real money. */
  readonly sandbox: boolean;
}

/** A refund to send, oldest first (board 1, To do). */
export interface RefundToSendView {
  readonly booking_id: string;
  readonly code: string;
  readonly visitor: string | null;
  readonly listing_name: string;
  readonly provider_name: string | null;
  readonly amount_fils: number;
  readonly reason: MoneyReason | null;
  readonly since: string;
}

/** A chargeback: the visitor's bank took a payment back (Q259; reported by the real payment company). */
export interface ChargebackView {
  readonly booking_id: string;
  readonly code: string;
  readonly visitor: string | null;
  readonly provider_name: string | null;
  readonly amount_fils: number;
  /** The provider was already paid for it: their 80% comes off their next payouts if it is about the service. */
  readonly paid_out: boolean;
  readonly since: string;
}

/** A provider due in a payout (board 1, To do; board 3). */
export interface PayoutDueView {
  readonly provider_id: string;
  readonly provider_name: string;
  readonly amount_fils: number;
  readonly bookings: number;
  /** How and the last 4 characters; null when they have not added payout details (suggestion d). */
  readonly details: { readonly method: PayoutMethod; readonly ending: string; readonly updated_at: string } | null;
  /** They asked to delete their account: paid whatever the amount (Q249). */
  readonly leaving: boolean;
  /** Under 20 JOD: it waits for a later payout. */
  readonly below_minimum: boolean;
}

/** GET /marketplace/money/todo: only what Mohamad must do, oldest first. */
export interface MoneyTodoView {
  readonly refunds: readonly RefundToSendView[];
  readonly chargebacks: readonly ChargebackView[];
  readonly payout: PayoutDate;
  /** The providers the next payout pays, and those waiting under 20 JOD. */
  readonly payouts: readonly PayoutDueView[];
}

/** A booking on the Money page (board 1, Every booking). */
export interface MoneyRowView {
  readonly id: string;
  readonly code: string;
  readonly visitor: string | null;
  readonly provider_id: string | null;
  readonly provider_name: string | null;
  readonly listing_name: string;
  /** What the visitor paid, and what went back. */
  readonly paid_fils: number;
  readonly refunded_fils: number;
  readonly cancellation: BookingCancellation;
  /** The last moment to cancel for free (null: non-refundable). */
  readonly free_until: string | null;
  /** The service date (the first day, Q254) and its start. */
  readonly service_day: string;
  readonly starts_at: string;
  readonly state: MoneyRowState;
  /** The provider's 80% and Petra City's 20% (0 when refunded). */
  readonly provider_fils: number;
  readonly commission_fils: number;
  /** The payout it is in, or was paid in, with its statement number and reference once paid. */
  readonly payout_day: string | null;
  readonly payout_number: string | null;
  readonly reason: MoneyReason | null;
  /** The last day "Provider didn't show" can still be marked: until its payout is marked paid. */
  readonly act_by: string | null;
  readonly sandbox: boolean;
}

/** The Money page's filters (board 1). */
export interface MoneyFilters {
  readonly state: MoneyRowState | null;
  readonly provider: string | null;
  /** The month of the service ('YYYY-MM'). */
  readonly month: string | null;
  /** A booking code or the visitor's name. */
  readonly q: string;
}

/** GET /marketplace/money/bookings. */
export interface MoneyListView {
  readonly rows: readonly MoneyRowView[];
  /** How many in each state, under the other filters. */
  readonly counts: Readonly<Record<MoneyRowState | 'all', number>>;
  readonly total: number;
  /** The providers that have money, for the Provider filter. */
  readonly providers: readonly { readonly id: string; readonly name: string }[];
}

/** One step of a booking's money (board 2), with its time and who did it. */
export const TIMELINE_KINDS = [
  'booked',
  'paid',
  'confirmed',
  'free_cancel_ended',
  'cancelled',
  'refunded',
  'service',
  'checked_in',
  'no_show',
  'in_payout',
  'paid_out',
  'chargeback',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

export interface TimelineStepView {
  readonly kind: TimelineKind;
  readonly at: string;
  /** Who: the visitor's or provider's name, a dashboard user's, "Petra City", or null (on its own). */
  readonly by: string | null;
  /** A receipt or statement number, a reference, the reason given. */
  readonly detail: string | null;
  /** Still to come (the payout of a booking not yet paid out). */
  readonly ahead: boolean;
}

/** GET /marketplace/money/bookings/:id (board 2). */
export interface MoneyBookingView extends MoneyRowView {
  readonly timeline: readonly TimelineStepView[];
  /** "Provider didn't show" can be marked now (Q255, Q258). */
  readonly can_no_show: boolean;
  readonly guests: number;
  readonly total_fils: number;
}

/** POST /marketplace/money/bookings/:id/no-show: the reason the visitor and the provider read. */
export const NoShowRequestSchema = z.strictObject({
  reason: z.string().trim().min(1, 'text_required').max(BOOKING_REASON_MAX, 'text_too_long'),
});
export type NoShowRequest = z.infer<typeof NoShowRequestSchema>;

/** POST /marketplace/money/bookings/:id/refunded-by-hand: how Mohamad sent it (a transfer's reference). */
export const ManualRefundRequestSchema = z.strictObject({
  reference: z.string().trim().min(1, 'text_required').max(100, 'text_too_long'),
});
export type ManualRefundRequest = z.infer<typeof ManualRefundRequestSchema>;

// ── Mark paid (board 3) ─────────────────────────────────────────────────────────────────────────

/** GET /marketplace/money/payouts/:providerId: what Mohamad sends, and to where. */
export interface PayoutToPayView extends PayoutDueView {
  readonly payout: PayoutDate;
  readonly lines: readonly {
    readonly booking_id: string;
    readonly code: string;
    readonly listing_name: string;
    readonly service_day: string;
    readonly paid_fils: number;
    readonly provider_fils: number;
  }[];
  readonly sandbox: boolean;
}

/** POST /marketplace/money/payouts/:providerId/details: the full details, shown only in Mark paid (logged). */
export type PayoutDetailsShown =
  | { readonly method: 'iban'; readonly holder_name: string; readonly bank_name: string | null; readonly iban: string }
  | { readonly method: 'cliq_alias'; readonly holder_name: string; readonly alias: string }
  | { readonly method: 'cliq_mobile'; readonly holder_name: string; readonly mobile: string };

/**
 * POST /marketplace/money/payouts/:providerId: Mark paid, with the amount Mohamad saw (refused when it changed
 * meanwhile), the transfer's reference, the fee he paid (Petra City's cost, Q252) and the day he paid.
 */
export const MarkPaidRequestSchema = z.strictObject({
  amount_fils: z.int({ error: 'number_invalid' }).min(1, 'number_invalid'),
  reference: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
    z.string().trim().max(100, 'text_too_long').nullable(),
  ),
  fee_fils: z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(10_000_000, 'number_invalid').nullable(),
  paid_on: z.iso.date({ error: 'date_invalid' }),
});
export type MarkPaidRequest = z.infer<typeof MarkPaidRequestSchema>;

// ── Statements (the provider's Earnings, and the email) ─────────────────────────────────────────

/** A payout in the provider's list. */
export interface PayoutListItemView {
  readonly id: string;
  readonly number: string;
  readonly payout_day: string;
  readonly paid_on: string;
  readonly amount_fils: number;
  readonly bookings: number;
  readonly method: PayoutMethod;
  readonly ending: string;
  readonly sandbox: boolean;
}

/** A payout's statement: its bookings with the price, Petra City's 20% and the provider's 80%. */
export interface PayoutStatementView extends PayoutListItemView {
  readonly lines: readonly {
    readonly code: string;
    readonly listing_name: string;
    readonly service_day: string;
    readonly total_fils: number;
    readonly commission_fils: number;
    readonly provider_fils: number;
  }[];
}

// ── Exports (suggestions a and b): the dashboard writes them as Excel files ─────────────────────

/** GET /marketplace/money/export/payout?day=: the payout-day list for the bank (full details: logged). */
export interface PayoutExportView {
  readonly payout: PayoutDate;
  readonly rows: readonly {
    readonly provider_name: string;
    readonly holder_name: string | null;
    readonly method: PayoutMethod | null;
    readonly bank_name: string | null;
    /** The IBAN, the CliQ alias or the CliQ mobile number; null without payout details. */
    readonly where: string | null;
    readonly amount_fils: number;
    readonly bookings: number;
  }[];
  readonly sandbox: boolean;
}

/** GET /marketplace/money/export/month?month=: the month for the accountant. */
export interface MonthExportView {
  readonly month: string;
  readonly payments: readonly {
    readonly receipt: string | null;
    readonly code: string;
    readonly day: string;
    readonly amount_fils: number;
    readonly sandbox: boolean;
  }[];
  readonly refunds: readonly {
    readonly receipt: string | null;
    readonly code: string;
    readonly day: string;
    readonly amount_fils: number;
    readonly sandbox: boolean;
  }[];
  readonly payouts: readonly {
    readonly number: string;
    readonly provider_name: string;
    readonly paid_on: string;
    readonly amount_fils: number;
    readonly fee_fils: number | null;
    readonly reference: string | null;
    readonly sandbox: boolean;
  }[];
  /** Petra City's 20% of the month's services that were not refunded. */
  readonly commission_fils: number;
  readonly fees_fils: number;
}

// ── The Bookings page (board 10) ────────────────────────────────────────────────────────────────

/**
 * A booking the provider cancelled after its contact details were shared (Q265): its contact details had opened (their
 * time had come) when the provider cancelled it.
 */
export const cancelledAfterSharing = (b: {
  readonly status: BookingStatus;
  readonly cancelled_by: CancelledBy | null;
  readonly no_show_at: string | null;
  readonly contacts_open_at: string | null;
  readonly ended_at: string | null;
}): boolean =>
  b.status === 'cancelled' &&
  b.cancelled_by === 'provider' &&
  b.no_show_at === null &&
  b.contacts_open_at !== null &&
  b.ended_at !== null &&
  Date.parse(b.contacts_open_at) <= Date.parse(b.ended_at);

/** GET /marketplace/bookings/shared-cancels: each provider's count, and "Didn't show" on its own (Q265). */
export interface SharedCancelsView {
  readonly providers: readonly {
    readonly provider_id: string;
    readonly provider_name: string;
    readonly cancelled_after_sharing: number;
    readonly no_shows: number;
    readonly last: string;
  }[];
}
