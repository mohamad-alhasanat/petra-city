import { describe, expect, it } from 'vitest';
import { MarkPaidRequestSchema, canMarkNoShow, cancelledAfterSharing, moneyReasonOf, payoutNumber } from './money.ts';
import type { ReasonFacts } from './money.ts';

// Test values only. Now: Tuesday 22 December 2026, 09:00 in Petra.
const AT = new Date('2026-12-22T06:00:00.000Z');

describe('why the money went back or stayed (board 1)', () => {
  const base: ReasonFacts = {
    status: 'confirmed',
    refund: null,
    cancelled_by: null,
    cancellation: 'free_24h',
    no_show_at: null,
    checked_in_at: null,
    starts_at: '2026-12-26T15:30:00.000Z',
  };

  it('names the refunds', () => {
    expect(moneyReasonOf({ ...base, status: 'declined' }, AT)).toEqual({ kind: 'refund', code: 'provider_declined' });
    expect(moneyReasonOf({ ...base, status: 'expired' }, AT)).toEqual({ kind: 'refund', code: 'provider_no_answer' });
    const cancelled = { ...base, status: 'cancelled' as const, refund: 'full' as const };
    expect(moneyReasonOf({ ...cancelled, cancelled_by: 'visitor' }, AT)).toEqual({
      kind: 'refund',
      code: 'visitor_in_time',
    });
    expect(moneyReasonOf({ ...cancelled, cancelled_by: 'provider' }, AT)).toEqual({
      kind: 'refund',
      code: 'provider_cancelled',
    });
    expect(moneyReasonOf({ ...cancelled, cancelled_by: 'petra_city' }, AT)).toEqual({
      kind: 'refund',
      code: 'petra_city',
    });
    expect(
      moneyReasonOf({ ...cancelled, cancelled_by: 'provider', no_show_at: '2026-12-21T10:00:00.000Z' }, AT),
    ).toEqual({
      kind: 'refund',
      code: 'provider_no_show',
    });
  });

  it('names why nothing went back', () => {
    const late = { ...base, status: 'cancelled' as const, refund: 'none' as const, cancelled_by: 'visitor' as const };
    expect(moneyReasonOf(late, AT)).toEqual({ kind: 'kept', code: 'late_cancel' });
    expect(moneyReasonOf({ ...late, cancellation: 'non_refundable' }, AT)).toEqual({
      kind: 'kept',
      code: 'non_refundable',
    });
    const started = { ...base, starts_at: '2026-12-20T15:30:00.000Z' };
    expect(moneyReasonOf(started, AT)).toEqual({ kind: 'kept', code: 'not_checked_in' });
    expect(moneyReasonOf({ ...started, checked_in_at: '2026-12-20T15:20:00.000Z' }, AT)).toBeNull();
    expect(moneyReasonOf(base, AT)).toBeNull();
  });
});

describe('Provider didn’t show (Q255, Q258)', () => {
  it('can be marked once the service started, until the payout is marked paid, never after a check-in', () => {
    const b = { status: 'confirmed' as const, starts_at: '2026-12-20T15:30:00.000Z', payout_id: null };
    expect(canMarkNoShow(b, AT)).toBe(true);
    expect(canMarkNoShow({ ...b, starts_at: '2026-12-26T15:30:00.000Z' }, AT)).toBe(false);
    expect(canMarkNoShow({ ...b, payout_id: 'p1' }, AT)).toBe(false);
    expect(canMarkNoShow({ ...b, status: 'checked_in' }, AT)).toBe(false);
    expect(canMarkNoShow({ ...b, status: 'cancelled' }, AT)).toBe(false);
  });
});

describe('cancelled after contact details were shared (Q265)', () => {
  const b = {
    status: 'cancelled' as const,
    cancelled_by: 'provider' as const,
    no_show_at: null,
    contacts_open_at: '2026-12-18T07:00:00.000Z',
    ended_at: '2026-12-19T06:10:00.000Z',
  };
  it('is a provider cancellation once the contact details had opened', () => {
    expect(cancelledAfterSharing(b)).toBe(true);
    expect(cancelledAfterSharing({ ...b, ended_at: '2026-12-17T06:10:00.000Z' })).toBe(false);
    expect(cancelledAfterSharing({ ...b, cancelled_by: 'visitor' })).toBe(false);
    expect(cancelledAfterSharing({ ...b, contacts_open_at: null })).toBe(false);
    // "Didn't show" is counted on its own.
    expect(cancelledAfterSharing({ ...b, no_show_at: '2026-12-19T06:10:00.000Z' })).toBe(false);
  });
});

describe('payouts', () => {
  it('number their statements in order', () => {
    expect(payoutNumber(1)).toBe('PO-000001');
    expect(payoutNumber(12345)).toBe('PO-012345');
  });

  it('are marked paid with the amount seen, a reference, the fee and the day', () => {
    expect(
      MarkPaidRequestSchema.parse({ amount_fils: 168_000, reference: ' ', fee_fils: null, paid_on: '2026-12-22' }),
    ).toEqual({
      amount_fils: 168_000,
      reference: null,
      fee_fils: null,
      paid_on: '2026-12-22',
    });
    expect(
      MarkPaidRequestSchema.safeParse({ amount_fils: 0, reference: null, fee_fils: 500, paid_on: '2026-12-22' })
        .success,
    ).toBe(false);
    expect(
      MarkPaidRequestSchema.safeParse({ amount_fils: 1, reference: null, fee_fils: 500, paid_on: '22/12/2026' })
        .success,
    ).toBe(false);
  });
});
