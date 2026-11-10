import { describe, expect, it } from 'vitest';
import {
  bookableDay,
  bookingSplit,
  bookingTotalFils,
  fullRefundUntil,
  replyByOf,
  startTimesOn,
  startsAtOf,
  stillBookable,
  visitorRefund,
} from './bookings.ts';

const HOUR = 60 * 60 * 1000;
const week = { open: '09:00', close: '12:00' };
const HOURS = {
  periods: [
    {
      label: null,
      from: null,
      to: null,
      days: { mon: week, tue: week, wed: week, thu: week, fri: 'closed' as const, sat: null, sun: week },
    },
  ],
  note: null,
};

describe('bookings (C2.1)', () => {
  it('start at a day and a time in Petra, UTC+3 all year', () => {
    expect(startsAtOf('2026-11-04', '18:30').toISOString()).toBe('2026-11-04T15:30:00.000Z');
    expect(startsAtOf('2026-07-04', '00:15').toISOString()).toBe('2026-07-03T21:15:00.000Z');
  });

  it('total by the price unit (Q111): per person, once, per hour of its length', () => {
    expect(bookingTotalFils('person', 12500, 3, null)).toBe(37500);
    expect(bookingTotalFils('group', 12500, 3, null)).toBe(12500);
    expect(bookingTotalFils('trip', 12500, 3, null)).toBe(12500);
    expect(bookingTotalFils('test_own_unit', 12500, 3, null)).toBe(12500);
    expect(bookingTotalFils('hour', 10000, 3, 90)).toBe(15000);
    expect(bookingTotalFils('hour', 10000, 3, null)).toBeNull();
    expect(bookingTotalFils('night', 10000, 3, null)).toBeNull();
    expect(bookingSplit(25000)).toEqual({ commission_fils: 5000, provider_fils: 20000 });
  });

  it('offer the set start times, or every 30 minutes in the opening hours, ending by closing (Q113)', () => {
    expect(startTimesOn({ timing: 'start_times', start_times: ['10:00', '18:30'] }, null, null, '2026-11-04')).toEqual([
      '10:00',
      '18:30',
    ]);
    const any = { timing: 'opening_hours' as const, start_times: [] };
    // Wednesday 4 November, 90 minutes long.
    expect(startTimesOn(any, HOURS, 90, '2026-11-04')).toEqual(['09:00', '09:30', '10:00', '10:30']);
    // No length: 30 minutes.
    expect(startTimesOn(any, HOURS, null, '2026-11-04').at(-1)).toBe('11:30');
    // Friday closed, Saturday not known.
    expect(startTimesOn(any, HOURS, 90, '2026-11-06')).toEqual([]);
    expect(startTimesOn(any, HOURS, 90, '2026-11-07')).toEqual([]);
  });

  it('are bookable from today to a year ahead (Q114), until "book until" before the start', () => {
    expect(bookableDay('2026-11-03', '2026-11-03')).toBe(true);
    expect(bookableDay('2026-11-02', '2026-11-03')).toBe(false);
    expect(bookableDay('2027-11-03', '2026-11-03')).toBe(true);
    expect(bookableDay('2027-11-04', '2026-11-03')).toBe(false);
    const start = startsAtOf('2026-11-03', '18:30');
    expect(stillBookable(start, 2, new Date(start.getTime() - 2 * HOUR - 1))).toBe(true);
    expect(stillBookable(start, 2, new Date(start.getTime() - 2 * HOUR))).toBe(false);
  });

  it('wait for the provider 24 hours, or until the start if sooner; refund in full 24 hours or more before', () => {
    const at = new Date('2026-11-03T10:00:00.000Z');
    expect(replyByOf(at, startsAtOf('2026-11-10', '18:30')).toISOString()).toBe('2026-11-04T10:00:00.000Z');
    expect(replyByOf(at, startsAtOf('2026-11-03', '18:30')).toISOString()).toBe('2026-11-03T15:30:00.000Z');
    const start = startsAtOf('2026-11-05', '18:30');
    expect(fullRefundUntil(start).toISOString()).toBe('2026-11-04T15:30:00.000Z');
    expect(visitorRefund(start, new Date('2026-11-04T15:30:00.000Z'))).toBe('full');
    expect(visitorRefund(start, new Date('2026-11-04T15:30:00.001Z'))).toBe('none');
  });
});
