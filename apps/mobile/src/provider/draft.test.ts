import { describe, expect, it } from 'vitest';
import { ListingInputSchema } from '@petra-city/shared';
import {
  addStepsOf,
  bookingTyped,
  draftFromListing,
  emptyDraft,
  inputFromDraft,
  priceTyped,
  stepOfField,
  withTime,
} from './draft';
import { movedStop, stopMinutes, withStop } from './tour';

// Test values only: no real business, place, price or phone number.
const LISTING = ListingInputSchema.parse({
  name: 'Test Listing',
  description: 'Test description.',
  kind: 'cooking',
  lng: 35.44,
  lat: 30.32,
  phone: '+000 00 000 0000',
  price_fils: 12500,
  price_unit: 'person',
  duration_min: 90,
  included: ['test_lunch'],
  not_included: ['test_transfer'],
  languages: ['test_language'],
  wheelchair: true,
  stroller: false,
  booking_timing: 'start_times',
  start_times: ['10:00', '18:30'],
  book_until_hours: 2,
  max_guests: 10,
  instant_confirm: true,
  meeting_point: 'Test meeting point.',
  places: 4,
});

describe("the provider's listing form (B1)", () => {
  it('starts empty, with the phone numbers given when applying', () => {
    const d = emptyDraft({ phone: '+000 00 000 0001', whatsapp: null });
    expect(d).toMatchObject({ name: '', phone: '+000 00 000 0001', whatsapp: '', wheelchair: 'unsaid' });
    expect(inputFromDraft('experience', d)).toMatchObject({ wheelchair: null, stroller: null, included: [] });
  });

  it('gives back the listing it was filled from', () => {
    expect(inputFromDraft('experience', draftFromListing(LISTING))).toEqual(LISTING);
  });

  it('leaves out what does not apply to the category', () => {
    const d = { ...draftFromListing(LISTING), priceInfo: 'Test range' };
    // A restaurant gives a price range in words (Q83) and has no duration; a driver has no kind list here.
    expect(inputFromDraft('restaurant', d)).toMatchObject({
      price_fils: null,
      price_unit: null,
      price_info: 'Test range',
      duration_min: null,
    });
    expect(inputFromDraft('tour_guide', d)).toMatchObject({ kind: null, price_info: null, duration_min: 90 });
    // Booking rules only for the categories booked now (C1, Q104).
    expect(inputFromDraft('restaurant', d)).toMatchObject({
      booking_timing: null,
      start_times: [],
      max_guests: null,
      instant_confirm: false,
      meeting_point: null,
    });
    expect(inputFromDraft('tour_guide', d)).toMatchObject({ booking_timing: 'start_times', max_guests: 10 });
    // Any time in the opening hours: no start times are kept.
    expect(inputFromDraft('experience', { ...d, timing: 'opening_hours' }).start_times).toEqual([]);
  });

  it('adds start times in the order of the day, and knows numbers typed wrongly (C1)', () => {
    expect(withTime(['18:30'], '9:30')).toEqual(['09:30', '18:30']);
    expect(withTime(['18:30'], '18.30')).toEqual(['18:30']);
    expect(withTime([], '25:00')).toBeNull();
    expect(withTime([], 'evening')).toBeNull();
    expect(bookingTyped({ ...emptyDraft(null), bookUntil: '2', maxGuests: '' })).toBe(true);
    expect(bookingTyped({ ...emptyDraft(null), maxGuests: 'ten' })).toBe(false);
  });

  it('knows a price typed wrongly, and which step asks each field', () => {
    expect(priceTyped({ ...emptyDraft(null), price: '12.5' })).toBe(true);
    expect(priceTyped({ ...emptyDraft(null), price: 'twelve' })).toBe(false);
    expect(priceTyped(emptyDraft(null))).toBe(true);
    expect(stepOfField('name')).toBe(1);
    expect(stepOfField('photos')).toBe(2);
    expect(stepOfField('languages')).toBe(3);
    expect(stepOfField('hours.periods.0.days.mon')).toBe(4);
    expect(stepOfField('unknown')).toBeNull();
    // A bookable listing's pin is its meeting point, asked in step 4 (C1).
    expect(stepOfField('lng')).toBe(3);
    expect(stepOfField('lng', 'experience')).toBe(4);
    expect(stepOfField('lng', 'restaurant')).toBe(3);
    expect(stepOfField('start_times.0')).toBe(4);
  });

  it("asks a tour guide's tour its own questions in The tour, after Details: 6 steps (Stage F3)", () => {
    expect(addStepsOf('tour_guide')).toEqual(['basics', 'photos', 'details', 'tour', 'price', 'check']);
    expect(addStepsOf('experience')).toHaveLength(5);
    expect(stepOfField('tour.stops.1.location', 'tour_guide')).toBe(4);
    expect(stepOfField('hours', 'tour_guide')).toBe(5);
    expect(stepOfField('lng', 'tour_guide')).toBe(5);
    expect(stepOfField('tour.private', 'experience')).toBeNull();
  });

  it("sends a tour's answers for a tour guide only, its words trimmed (Q182: none needed)", () => {
    const tour = {
      ...emptyDraft(null).tour,
      private: true,
      pickup: true,
      pickup_info: '  Test hotels ',
      end_info: ' ',
      stops: [{ name: ' Test stop ', location: [35.44, 30.32] as [number, number], minutes: 30 }],
    };
    const d = { ...draftFromListing(LISTING), tour };
    expect(inputFromDraft('tour_guide', d).tour).toMatchObject({
      private: true,
      pickup_info: 'Test hotels',
      end_info: null,
      stops: [{ name: 'Test stop', location: [35.44, 30.32], minutes: 30 }],
    });
    expect(inputFromDraft('experience', d).tour).toBeNull();
    expect(inputFromDraft('tour_guide', emptyDraft(null)).tour).toMatchObject({ private: null, stops: [] });
  });

  it('adds, changes, moves and removes stops, and reads their minutes', () => {
    const a = { name: 'Test A', location: [35.44, 30.32] as [number, number], minutes: null };
    const b = { name: 'Test B', location: [35.45, 30.33] as [number, number], minutes: 20 };
    expect(withStop([a], 1, b)).toEqual([a, b]);
    expect(withStop([a, b], 0, { ...a, minutes: 10 })).toEqual([{ ...a, minutes: 10 }, b]);
    expect(withStop([a, b], 0, null)).toEqual([b]);
    expect(movedStop([a, b], 1, -1)).toEqual([b, a]);
    expect(movedStop([a, b], 1, 1)).toEqual([a, b]);
    expect(stopMinutes('')).toBeNull();
    expect(stopMinutes(' 45 ')).toBe(45);
    expect(stopMinutes('4.5')).toBeNaN();
  });
});
