import { describe, expect, it } from 'vitest';
import type { ProviderBookingView } from '@petra-city/shared';
import {
  QUICK_DAYS,
  byDay,
  checkOnPhone,
  coming,
  dayLine,
  hoursLeft,
  markCheckedIn,
  matchesSearch,
  onQuickDays,
  past,
  providerStatus,
  toConfirm,
  withBooking,
} from './providerRules';
import type { QuickDays } from './providerRules';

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

  it('shows every coming booking under All, and the ones after the next 7 days under Later (Q348 A)', () => {
    const ahead = [
      booking('KKKK', { day: '2026-11-10' }),
      booking('LLLL', { day: '2026-11-11' }),
      booking('MMMM', { day: '2026-11-16' }), // the 7th day, counting today
      booking('NNNN', { day: '2026-11-17' }),
      booking('OOOO', { day: '2026-12-10' }), // a month ahead
      booking('PPPP', { day: '2027-03-01' }),
    ];
    const ids = (d: QuickDays) => ahead.filter((b) => onQuickDays(b, d, NOW)).map((b) => b.id);
    expect(QUICK_DAYS).toEqual(['all', 'today', 'tomorrow', 'week', 'later']);
    expect(ids('all')).toEqual(['KKKK', 'LLLL', 'MMMM', 'NNNN', 'OOOO', 'PPPP']);
    expect(ids('today')).toEqual(['KKKK']);
    expect(ids('tomorrow')).toEqual(['LLLL']);
    expect(ids('week')).toEqual(['KKKK', 'LLLL', 'MMMM']);
    expect(ids('later')).toEqual(['NNNN', 'OOOO', 'PPPP']);
    // Every coming booking is in exactly one of Next 7 days and Later.
    for (const b of coming(ahead, NOW)) expect(onQuickDays(b, 'week', NOW)).toBe(!onQuickDays(b, 'later', NOW));
  });

  it('puts each day’s bookings under one date line, in the list’s order (Q348 A)', () => {
    const later = [
      booking('QQQQ', { day: '2026-11-12', start_time: '09:00' }),
      booking('RRRR', { day: '2026-11-12', start_time: '17:00' }),
      booking('SSSS', { day: '2027-01-09', start_time: '07:30' }),
    ];
    const days = (l: ProviderBookingView[]) => byDay(l).map((d) => [d.day, d.bookings.map((b) => b.id)]);
    expect(days(coming([...list, ...later], NOW))).toEqual([
      ['2026-11-10', ['EEEE']],
      ['2026-11-11', ['DDDD']],
      ['2026-11-12', ['QQQQ', 'RRRR']],
      ['2027-01-09', ['SSSS']],
    ]);
    // Past runs newest first, and keeps that order.
    expect(days(past(list, NOW)).map((d) => d[0])).toEqual(['2026-11-14', '2026-11-13', '2026-11-11', '2026-11-09']);
    expect(byDay([])).toEqual([]);
    expect(dayLine('2026-11-10', NOW)).toEqual({ when: 'today', withYear: false });
    expect(dayLine('2026-11-11', NOW)).toEqual({ when: 'tomorrow', withYear: false });
    expect(dayLine('2026-12-31', NOW)).toEqual({ when: null, withYear: false });
    expect(dayLine('2027-01-09', NOW)).toEqual({ when: null, withYear: true });
    // Petra's day, not the phone's: 22:30 UTC on 10 November is already 11 November in Petra.
    expect(dayLine('2026-11-11', new Date('2026-11-10T22:30:00.000Z')).when).toBe('today');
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
