import { describe, expect, it } from 'vitest';
import type { ProviderBookingView } from '@petra-city/shared';
import {
  checkOnPhone,
  coming,
  hoursLeft,
  markCheckedIn,
  matchesSearch,
  onQuickDays,
  past,
  providerStatus,
  toConfirm,
  withBooking,
} from './providerRules';

// Test values only. Now: Tuesday 10 November 2026, 12:00 in Petra (09:00 UTC).
const NOW = new Date('2026-11-10T09:00:00.000Z');

function booking(id: string, values: Partial<ProviderBookingView> = {}): ProviderBookingView {
  const day = values.day ?? '2026-11-10';
  const time = values.start_time ?? '18:30';
  return {
    id,
    code: `PC-${id}`,
    status: 'confirmed',
    listing_id: 'L1',
    listing_name: 'Test Listing',
    visitor: 'Sara T.',
    day,
    start_time: time,
    starts_at: new Date(`${day}T${time}:00+03:00`).toISOString(),
    guests: 2,
    price_fils: 12500,
    price_unit: 'person',
    total_fils: 25000,
    commission_fils: 5000,
    provider_fils: 20000,
    meeting_point: 'Test meeting point.',
    instant: false,
    reply_by: null,
    cancelled_by: null,
    cancel_reason: null,
    refund: null,
    confirmed_at: null,
    checked_in_at: null,
    // Stage F5: a booking made before, with its version and party unknown.
    version_name: null,
    adults: null,
    children: null,
    infants: null,
    lines: null,
    cancellation: 'free_24h',
    free_until: null,
    trip: null,
    stay: null,
    created_at: '2026-11-09T09:00:00.000Z',
    // C4: no contact details yet, nothing about the money.
    contacts: { contact: null, opens_at: null, closes_at: null },
    money: null,
    ...values,
  };
}

describe('Provider Mode → Bookings (C2.2)', () => {
  const list = [
    booking('AAAA', { status: 'waiting', day: '2026-11-12', reply_by: '2026-11-10T20:00:00.000Z' }),
    booking('BBBB', { status: 'waiting', day: '2026-11-11', reply_by: '2026-11-10T15:00:00.000Z' }),
    booking('CCCC', { status: 'waiting', day: '2026-11-11', reply_by: '2026-11-10T08:00:00.000Z' }),
    booking('DDDD', { day: '2026-11-11' }),
    booking('EEEE', { status: 'checked_in', day: '2026-11-10', start_time: '09:00' }),
    booking('FFFF', { day: '2026-11-09' }),
    booking('GGGG', { status: 'cancelled', cancelled_by: 'provider', day: '2026-11-13' }),
    booking('HHHH', { status: 'declined', day: '2026-11-14' }),
  ];

  it('sorts bookings into to confirm, coming and past', () => {
    expect(toConfirm(list, NOW).map((b) => b.id)).toEqual(['BBBB', 'AAAA']);
    // Today's stay among the coming ones all day, checked in or not.
    expect(coming(list, NOW).map((b) => b.id)).toEqual(['EEEE', 'DDDD']);
    expect(past(list, NOW).map((b) => b.id)).toEqual(['HHHH', 'GGGG', 'CCCC', 'FFFF']);
  });

  it('reads each booking as its provider sees it', () => {
    const status = (id: string) =>
      providerStatus(
        list.find((b) => b.id === id)!,
        NOW,
      );
    expect(['AAAA', 'CCCC', 'DDDD', 'EEEE', 'FFFF', 'GGGG', 'HHHH'].map(status)).toEqual([
      'waiting',
      'missed',
      'confirmed',
      'checked_in',
      'not_checked_in',
      'cancelled_provider',
      'declined',
    ]);
    expect(providerStatus(booking('IIII', { status: 'expired' }), NOW)).toBe('missed');
    expect(providerStatus(booking('JJJJ', { status: 'cancelled', cancelled_by: null }), NOW)).toBe('cancelled_visitor');
    expect(hoursLeft('2026-11-10T15:00:00.000Z', NOW)).toBe(6);
    expect(hoursLeft('2026-11-10T08:00:00.000Z', NOW)).toBe(0);
  });

  it('filters by quick days and searches codes, names and listings', () => {
    const days = (d: 'today' | 'tomorrow' | 'week') => list.filter((b) => onQuickDays(b, d, NOW)).map((b) => b.id);
    expect(days('today')).toEqual(['EEEE']);
    expect(days('tomorrow')).toEqual(['BBBB', 'CCCC', 'DDDD']);
    expect(days('week')).toEqual(['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'GGGG', 'HHHH']);
    const found = (text: string) => list.filter((b) => matchesSearch(b, text)).length;
    expect(found('pc-dddd')).toBe(1);
    expect(found('dddd')).toBe(1);
    expect(found('sara')).toBe(list.length);
    expect(found('test listing')).toBe(list.length);
    expect(found('  ')).toBe(list.length);
    expect(found('nobody')).toBe(0);
  });

  it('checks a code without signal from what the phone saved (Q118)', () => {
    expect(checkOnPhone('PC-ZZZZ', list, [], NOW)).toEqual({ outcome: 'not_on_phone', booking: null });
    expect(checkOnPhone('PC-EEEE', list, [], NOW).outcome).toBe('already');
    expect(checkOnPhone('PC-DDDD', list, [], NOW).outcome).toBe('not_today');
    expect(checkOnPhone('PC-AAAA', list, [], NOW).outcome).toBe('not_confirmed');
    expect(checkOnPhone('PC-GGGG', list, [], NOW).outcome).toBe('not_valid');
    const today = [...list, booking('KKKK')];
    expect(checkOnPhone('PC-KKKK', today, [], NOW).outcome).toBe('checked_in');
    // Checked in on this phone, not sent yet.
    expect(checkOnPhone('PC-KKKK', today, [{ code: 'PC-KKKK', at: NOW.toISOString() }], NOW).outcome).toBe('already');
    const marked = markCheckedIn(today, 'PC-KKKK', NOW).find((b) => b.id === 'KKKK');
    expect(marked).toMatchObject({ status: 'checked_in', checked_in_at: NOW.toISOString() });
    const changed = withBooking(today, { ...booking('KKKK'), status: 'cancelled' });
    expect(changed.find((b) => b.id === 'KKKK')?.status).toBe('cancelled');
    expect(withBooking([], booking('LLLL')).map((b) => b.id)).toEqual(['LLLL']);
  });
});
