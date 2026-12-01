// Payments (Part 6, C3; Mohamad approved 2026-11-17; Q102's sandbox, Q103, Q105 A, Q152 A, Q153 A): the visitor's
// charge for a booking, started when they tap Pay (the payment company's page, in the phone's browser), and the refunds
// by the rules (Q79), each done one with its receipt, numbered in order for payments and refunds alike (Q103). Only the
// sandbox for now: its charges are paid on its test page (sandbox.ts) and its refunds are done at once. The real
// company plugs in here once Mohamad chooses it (Q102).
import { createHash, randomBytes } from 'node:crypto';
import type { Knex } from 'knex';
import { monotonicIds, receiptNumber } from '@petra-city/shared';
import type { Payment, PaymentView } from '@petra-city/shared';
import { fromRow, toRow } from '../content/rows.ts';
import { toDbTime } from '../time.ts';

type Row = Record<string, unknown>;

/** The payment company new charges go through: the sandbox until Mohamad chooses the real one (Q102). */
export const CHARGE_COMPANY = 'sandbox' as const;

/** Payment ids sort in the order they are made, also within one millisecond (a payment and its refund can be). */
const newPaymentId = monotonicIds();

export const readPayment = (row: Row): Payment => fromRow<Payment>('payments', row);

/** The payment page's key as kept: its SHA-256. The key itself is only in the page's address. */
export const tokenHash = (token: string): string => createHash('sha256').update(token).digest('hex');

const isMysql = (db: Knex): boolean => (db.client as { dialect?: string }).dialect === 'mysql';
const inTransaction = (db: Knex): boolean => (db as { isTransaction?: boolean }).isTransaction === true;

/** Payments as the visitor and the dashboard see them, oldest first; a refund names the receipt it pays back. */
export function paymentViews(payments: readonly Payment[]): PaymentView[] {
  const receipts = new Map(payments.map((p) => [p.id, p.receipt_no]));
  return payments.map((p) => {
    const first = p.refund_of ? (receipts.get(p.refund_of) ?? null) : null;
    return {
      id: p.id,
      kind: p.kind,
      status: p.status,
      amount_fils: p.amount_fils,
      method: p.method,
      receipt: p.receipt_no ? receiptNumber(p.receipt_no) : null,
      refund_of_receipt: first ? receiptNumber(first) : null,
      sandbox: p.company === 'sandbox',
      created_at: p.created_at,
      done_at: p.done_at,
    };
  });
}

/** Oldest first: by when they were made, then by id (in the order made, also within one millisecond). */
const inOrder = (a: Payment, b: Payment): number =>
  a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

/** The payments of some bookings, oldest first, by booking. */
export async function paymentsOf(db: Knex, bookingIds: readonly string[]): Promise<Map<string, Payment[]>> {
  const byBooking = new Map<string, Payment[]>();
  for (let i = 0; i < bookingIds.length; i += 500) {
    const rows = (await db('payments')
      .whereIn('booking_id', bookingIds.slice(i, i + 500))
      .select('*')) as Row[];
    for (const row of rows) {
      const p = readPayment(row);
      byBooking.set(p.booking_id, [...(byBooking.get(p.booking_id) ?? []), p]);
    }
  }
  for (const list of byBooking.values()) list.sort(inOrder);
  return byBooking;
}

/** One booking's payments, oldest first. */
export const paymentsOfBooking = async (db: Knex, bookingId: string): Promise<Payment[]> =>
  (await paymentsOf(db, [bookingId])).get(bookingId) ?? [];

/**
 * The next receipt number (Q103: each once, in order). Inside a transaction: on MySQL the newest receipt is read
 * locked, so a payment done at the same moment waits for this one and takes the number after it.
 */
async function nextReceiptNo(trx: Knex): Promise<number> {
  const query = trx('payments').whereNotNull('receipt_no').orderBy('receipt_no', 'desc');
  if (isMysql(trx)) query.forUpdate();
  const row = (await query.first('receipt_no')) as { receipt_no: number | string } | undefined;
  return Number(row?.receipt_no ?? 0) + 1;
}

/** Cancels a booking's charges still waiting on the payment page: another page was opened, or its time ran out. */
export const cancelPending = (db: Knex, bookingId: string, at: Date) =>
  db('payments')
    .where({ booking_id: bookingId, kind: 'charge', status: 'pending' })
    .update({ status: 'cancelled', updated_at: toDbTime(at) });

/**
 * A new charge of a booking's total, waiting on the payment page, and the page's key. The booking's earlier pages stop
 * working: only the newest one can pay.
 */
export async function startCharge(
  db: Knex,
  booking: { readonly id: string; readonly total_fils: number },
  at: Date,
): Promise<{ payment: Payment; token: string }> {
  const token = randomBytes(32).toString('base64url');
  const payment: Payment = {
    id: newPaymentId(at.getTime()),
    booking_id: booking.id,
    kind: 'charge',
    status: 'pending',
    amount_fils: booking.total_fils,
    company: CHARGE_COMPANY,
    company_ref: null,
    method: null,
    receipt_no: null,
    refund_of: null,
    created_at: at.toISOString(),
    updated_at: at.toISOString(),
    done_at: null,
  };
  await db.transaction(async (trx) => {
    await cancelPending(trx, booking.id, at);
    await trx('payments').insert({ ...toRow('payments', payment), token_hash: tokenHash(token) });
  });
  return { payment, token };
}

/** A payment page's charge, by its key, or undefined. */
export async function chargeByToken(db: Knex, token: string): Promise<Payment | undefined> {
  const row = (await db('payments')
    .where({ token_hash: tokenHash(token), kind: 'charge' })
    .first()) as Row | undefined;
  return row ? readPayment(row) : undefined;
}

/**
 * A waiting charge, paid: done, with how it was paid and its receipt. Run inside the transaction that makes its booking
 * a booking; null when it no longer waits (paid, failed or cancelled meanwhile).
 */
export async function chargePaid(trx: Knex, paymentId: string, method: string, at: Date): Promise<Payment | null> {
  const receiptNo = await nextReceiptNo(trx);
  const changed = await trx('payments')
    .where({ id: paymentId, status: 'pending' })
    .update({
      status: 'done',
      method,
      receipt_no: receiptNo,
      done_at: toDbTime(at),
      updated_at: toDbTime(at),
    });
  if (changed !== 1) return null;
  return readPayment((await trx('payments').where({ id: paymentId }).first()) as Row);
}

/** A waiting charge that did not go through (failed), or that the visitor left (cancelled): nothing was charged. */
export const chargeEnded = (db: Knex, paymentId: string, status: 'failed' | 'cancelled', at: Date) =>
  db('payments')
    .where({ id: paymentId, status: 'pending' })
    .update({ status, updated_at: toDbTime(at) });

/**
 * Pays a booking back in full (Q79): each paid charge gets a refund of what is left of it, with its own receipt naming
 * the first (Q103); done at once in the sandbox. Or, when the payment company could not make it, Petra City sent it by
 * hand (C4.2): recorded with the transfer's reference (`byHand`). The refunds made; none when nothing was paid
 * (bookings made before payments). Joins the caller's transaction, or runs in its own.
 */
export async function refundBooking(
  db: Knex,
  bookingId: string,
  at: Date,
  byHand: string | null = null,
): Promise<Payment[]> {
  const run = async (trx: Knex): Promise<Payment[]> => {
    const payments = ((await trx('payments').where({ booking_id: bookingId }).select('*')) as Row[]).map(readPayment);
    const made: Payment[] = [];
    for (const charge of payments.filter((p) => p.kind === 'charge' && p.status === 'done')) {
      const paidBack = payments
        .filter(
          (p) => p.kind === 'refund' && p.refund_of === charge.id && (p.status === 'done' || p.status === 'pending'),
        )
        .reduce((n, p) => n + p.amount_fils, 0);
      const left = charge.amount_fils - paidBack;
      if (left <= 0) continue;
      const refund: Payment = {
        id: newPaymentId(at.getTime()),
        booking_id: bookingId,
        kind: 'refund',
        status: 'done',
        amount_fils: left,
        company: byHand === null ? charge.company : 'manual',
        company_ref: byHand,
        method: byHand === null ? charge.method : null,
        receipt_no: await nextReceiptNo(trx),
        refund_of: charge.id,
        created_at: at.toISOString(),
        updated_at: at.toISOString(),
        done_at: at.toISOString(),
      };
      await trx('payments').insert(toRow('payments', refund));
      made.push(refund);
    }
    return made;
  };
  return inTransaction(db) ? run(db) : db.transaction(run);
}
