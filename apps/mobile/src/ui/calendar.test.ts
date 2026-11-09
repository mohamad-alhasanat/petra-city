import { describe, expect, it } from 'vitest';
import {
  WEEK_FROM_SUNDAY,
  addMonths,
  dayNumber,
  daysFrom,
  longDay,
  monthName,
  monthOf,
  monthWeeks,
  shortWeekday,
  weekdayIndex,
} from './calendar';

describe('the calendar screens’ days (B2)', () => {
  it('lay a month out in weeks from Sunday', () => {
    // November 2026 starts on a Sunday and has 30 days.
    const november = monthWeeks('2026-11');
    expect(november).toHaveLength(5);
    expect(november[0]).toEqual(daysFrom('2026-11-01', 7));
    expect(november[4]).toEqual(['2026-11-29', '2026-11-30', null, null, null, null, null]);
    // February 2027 starts on a Monday.
    const february = monthWeeks('2027-02');
    expect(february[0]?.[0]).toBeNull();
    expect(february[0]?.[1]).toBe('2027-02-01');
    expect(february.flat().filter(Boolean)).toHaveLength(28);
  });

  it('move between months and across the new year', () => {
    expect(addMonths('2026-11', 1)).toBe('2026-12');
    expect(addMonths('2026-11', 2)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-11', 12)).toBe('2027-11');
    expect(monthOf('2026-11-12')).toBe('2026-11');
  });

  it('name days and months in English', () => {
    expect(weekdayIndex('2026-11-01')).toBe(0);
    expect(WEEK_FROM_SUNDAY.map(shortWeekday)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
    expect(longDay('2026-11-12')).toBe('Thursday 12 November');
    expect(monthName('2026-11')).toBe('November 2026');
    expect(dayNumber('2026-11-05')).toBe('5');
    expect(daysFrom('2026-11-30', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
  });
});
