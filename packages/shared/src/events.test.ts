import { describe, expect, it } from 'vitest';
import { happensOn, petraDate } from './events.ts';

// Wednesday 4 November 2026, 10:00 in Petra (UTC+3).
const wednesday = new Date('2026-11-04T07:00:00Z');

describe("today's events", () => {
  it("take the date in Petra's time zone", () => {
    expect(petraDate(new Date('2026-11-04T22:30:00Z'))).toBe('2026-11-05');
  });

  it('match a one-off event on its day, or across its days', () => {
    expect(happensOn({ starts_at: '2026-11-04T17:00:00Z', ends_at: null }, wednesday)).toBe(true);
    expect(happensOn({ starts_at: '2026-11-05T17:00:00Z', ends_at: null }, wednesday)).toBe(false);
    expect(happensOn({ starts_at: '2026-11-02T17:00:00Z', ends_at: '2026-11-06T17:00:00Z' }, wednesday)).toBe(true);
    expect(happensOn({ starts_at: null }, wednesday)).toBe(false);
  });

  it('match repeats on their days, within their dates', () => {
    const weekly = {
      freq: 'weekly',
      days: ['mon', 'wed'],
      from: null,
      until: null,
      start_time: '20:30',
      end_time: null,
    };
    expect(happensOn({ recurrence: weekly }, wednesday)).toBe(true);
    expect(happensOn({ recurrence: { ...weekly, days: ['mon'] } }, wednesday)).toBe(false);
    expect(happensOn({ recurrence: { ...weekly, freq: 'daily', days: [] } }, wednesday)).toBe(true);
    expect(happensOn({ recurrence: { ...weekly, from: '2026-12-01' } }, wednesday)).toBe(false);
    expect(happensOn({ recurrence: { ...weekly, until: '2026-11-03' } }, wednesday)).toBe(false);
  });
});
