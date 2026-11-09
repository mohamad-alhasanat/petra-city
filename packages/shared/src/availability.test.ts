import { describe, expect, it } from 'vitest';
import {
  AVAILABILITY_DAYS_AHEAD,
  SetAvailabilityRequestSchema,
  addDays,
  availabilityId,
  dayInRange,
  hasCalendar,
} from './availability.ts';
import { LISTING_TYPES } from './listings.ts';
import { ListingAvailabilitySchema } from './model.ts';

describe('the calendar (B2, Q93)', () => {
  it('counts days on the calendar, across months and years', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('takes days from today to a year ahead', () => {
    expect(AVAILABILITY_DAYS_AHEAD).toBe(365);
    expect(dayInRange('2026-11-09', '2026-11-09')).toBe(true);
    expect(dayInRange('2026-11-08', '2026-11-09')).toBe(false);
    expect(dayInRange('2027-11-09', '2026-11-09')).toBe(true);
    expect(dayInRange('2027-11-10', '2026-11-09')).toBe(false);
  });

  it('is for every kind of provider but restaurants', () => {
    expect(hasCalendar('restaurant')).toBe(false);
    for (const category of ['transport', 'tour_guide', 'accommodation', 'experience'] as const) {
      expect(hasCalendar(category)).toBe(true);
    }
  });

  it('accepts real dates and the three states only', () => {
    expect(SetAvailabilityRequestSchema.safeParse({ day: '2026-11-12', status: 'sold_out' }).success).toBe(true);
    expect(SetAvailabilityRequestSchema.safeParse({ day: '2026-11-12', status: 'available', all: true }).success).toBe(
      true,
    );
    expect(SetAvailabilityRequestSchema.safeParse({ day: '2026-02-30', status: 'sold_out' }).success).toBe(false);
    expect(SetAvailabilityRequestSchema.safeParse({ day: '12/11/2026', status: 'sold_out' }).success).toBe(false);
    expect(SetAvailabilityRequestSchema.safeParse({ day: '2026-11-12', status: 'closed' }).success).toBe(false);
  });

  it('keeps the table’s listing types the same as the listings’', () => {
    expect(ListingAvailabilitySchema.shape.listing_type.options).toEqual([...LISTING_TYPES]);
    expect(availabilityId('activities', '01TEST')).toBe('activities:01TEST');
  });
});
