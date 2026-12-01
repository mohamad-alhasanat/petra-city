// Payments (Part 6, C3; Mohamad 2026-11-15 and 2026-11-17: Q102's sandbox, Q103, Q105 A, Q152 A, Q153 A; the canvas's
// "Part 6 · Payments in a sandbox"). The visitor pays Petra City the whole total when booking (Q105 A); the booking's
// places are kept for 15 minutes while they pay (Q152 A). Paid back by the rules (Q79): everything when the visitor
// cancels at least 24 hours before, when the provider declines, does not answer in time or cancels, and when Petra
// City cancels; nothing for a later cancellation or a no-show. Each payment and each refund gets its own receipt,
// numbered in order (Q103).
//
// Only the sandbox for now (Q102): a pretend payment company, no real money; its test page says so. The real company
// plugs in the same way once Mohamad chooses it.
import type { BookingStatus } from './booking.ts';

/**
 * A payment: the visitor's charge, a refund paying a charge back, or a chargeback (C4, Q259, migration 040): the
 * visitor's bank taking a charge back, which the real payment company reports.
 */
export const PAYMENT_KINDS = ['charge', 'refund', 'chargeback'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

/**
 * Where a payment stands: waiting for the visitor on the payment page (or for the company's answer), done (paid, or
 * paid back), failed (the payment did not go through: nothing was charged), or cancelled (left on the payment page, or
 * its booking's 15 minutes ran out).
 */
export const PAYMENT_STATUSES = ['pending', 'done', 'failed', 'cancelled'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/**
 * The payment companies: the sandbox only, until Mohamad chooses the real one (Q102); `manual`, a refund Petra City
 * sent by hand when the company could not make it (C4, migration 040).
 */
export const PAYMENT_COMPANIES = ['sandbox', 'manual'] as const;
export type PaymentCompany = (typeof PAYMENT_COMPANIES)[number];

/** How long a booking's places are kept while the visitor pays (Q152 A). */
export const PAY_HOLD_MIN = 15;

/** Until when a booking made at this moment keeps its places while being paid. */
export const payByOf = (bookedAt: Date): Date => new Date(bookedAt.getTime() + PAY_HOLD_MIN * 60 * 1000);

/** How the sandbox says a payment was made. */
export const SANDBOX_METHOD = 'Card (test)';

/** A receipt's number as printed: "R-000124" (each one once, in order: Q103). */
export const receiptNumber = (n: number): string => `R-${String(n).padStart(6, '0')}`;

/** Who issues the receipts (Q103), as the Terms of Use name SIQ. */
export const RECEIPT_ISSUER =
  "SIQ (Siq for Creative Technical Solutions), Wadi Musa, Petra District, Ma'an Governorate, Hashemite Kingdom of Jordan";
export const RECEIPT_ISSUER_EMAIL = 'info@siqexperiance.com';

/** A payment as the visitor and the dashboard see it. */
export interface PaymentView {
  readonly id: string;
  readonly kind: PaymentKind;
  readonly status: PaymentStatus;
  readonly amount_fils: number;
  /** "Card (test)" in the sandbox; the card's last 4 digits once the real company gives them (Q103). */
  readonly method: string | null;
  /** Its receipt, once done: "R-000124". */
  readonly receipt: string | null;
  /** A refund: the receipt of the payment it pays back. */
  readonly refund_of_receipt: string | null;
  /** Made with the sandbox: no real money moved. */
  readonly sandbox: boolean;
  readonly created_at: string;
  /** When it was paid, or paid back. */
  readonly done_at: string | null;
}

/** POST /account/bookings/:id/pay: where the visitor pays (the payment company's page), and until when. */
export interface PayStartView {
  /** The page's address; the sandbox's is the API's own, given from the API's address ("/pay/sandbox/…"). */
  readonly url: string;
  readonly pay_by: string;
}

/** A booking's payment, in a word: the dashboard's list, and the visitor's chip. */
export const PAID_STATES = ['waiting', 'paid', 'refunded', 'none'] as const;
export type PaidState = (typeof PAID_STATES)[number];

/**
 * A booking's payment, in a word, from its status and payments: waiting for the payment, paid, paid back (all of it),
 * or nothing paid (not paid, or made before payments).
 */
export function paidState(
  status: BookingStatus,
  payments: readonly Pick<PaymentView, 'kind' | 'status' | 'amount_fils'>[],
): PaidState {
  if (status === 'paying') return 'waiting';
  const sum = (kind: PaymentKind) =>
    payments.filter((p) => p.kind === kind && p.status === 'done').reduce((n, p) => n + p.amount_fils, 0);
  const paid = sum('charge');
  if (paid === 0) return 'none';
  return sum('refund') >= paid ? 'refunded' : 'paid';
}

/** The charge a booking was paid with: its last done charge, or null. */
export const paidCharge = <P extends Pick<PaymentView, 'kind' | 'status'>>(payments: readonly P[]): P | null =>
  [...payments].reverse().find((p) => p.kind === 'charge' && p.status === 'done') ?? null;

/** The latest charge (the payment page tried last), or null. */
export const lastCharge = <P extends Pick<PaymentView, 'kind'>>(payments: readonly P[]): P | null =>
  [...payments].reverse().find((p) => p.kind === 'charge') ?? null;

/** The refunds that were paid back. */
export const doneRefunds = <P extends Pick<PaymentView, 'kind' | 'status'>>(payments: readonly P[]): P[] =>
  payments.filter((p) => p.kind === 'refund' && p.status === 'done');
