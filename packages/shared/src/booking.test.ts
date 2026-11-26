import { describe, expect, it } from 'vitest';
import { bookingRulesOf, sortTimes } from './booking.ts';
import { LISTING_RULES, isBookableCategory } from './listings.ts';

describe('booking rules (C1)', () => {
  it('are read from a listing that has them, and a listing without them is not bookable', () => {
    expect(
      bookingRulesOf({
        booking_timing: 'start_times',
        start_times: ['18:30', '10:00'],
        book_until_hours: 0,
        max_guests: 10,
        instant_confirm: true,
        meeting_point: { en: 'Test meeting point.' },
      }),
    ).toEqual({
      timing: 'start_times',
      start_times: ['10:00', '18:30'],
      book_until_hours: 0,
      max_guests: 10,
      instant_confirm: true,
      meeting_point: { en: 'Test meeting point.' },
      places: null,
    });
    expect(bookingRulesOf({ booking_timing: null, max_guests: 10 })).toBeNull();
    expect(bookingRulesOf({})).toBeNull();
  });

  it('keep start times in the order of the day, each once', () => {
    expect(sortTimes(['18:30', '09:00', '18:30'])).toEqual(['09:00', '18:30']);
  });

  it('apply to Things To Do and Tour Guides first (Q104), Transportation from Stage F7 (Q213), stays from F9 (Q154)', () => {
    const bookable = Object.keys(LISTING_RULES).filter((c) => isBookableCategory(c as keyof typeof LISTING_RULES));
    expect(bookable.sort()).toEqual(['accommodation', 'experience', 'tour_guide', 'transport']);
  });
});
