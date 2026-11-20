import { describe, expect, it } from 'vitest';
import { ListingInputSchema, NO_EXPERIENCE_INPUT } from '@petra-city/shared';
import {
  addStepsOf,
  bookingTyped,
  draftFromListing,
  emptyDraft,
  inputFromDraft,
  newVersion,
  priceTyped,
  stepOfField,
  versionsAt,
  withTime,
  withVersion,
} from './draft';
import { movedStop, stopMinutes, withStop } from './tour';
import { hoursAndMinutes, minutesOf, versionField } from './versions';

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
    // A Things To Do listing sends its answers, empty when nothing is said (Stage F4): kept as none.
    // A bookable listing sends its versions, children's ages and cancellation (Stage F5): none, and free cancellation.
    expect(inputFromDraft('experience', draftFromListing(LISTING))).toEqual({
      ...LISTING,
      experience: NO_EXPERIENCE_INPUT,
      version_name: null,
      child_price_fils: null,
      group_size: null,
      child_age_from: null,
      child_age_to: null,
      versions: null,
      cancellation: 'free_24h',
    });
    expect(inputFromDraft('restaurant', draftFromListing(LISTING))).not.toHaveProperty('versions');
    expect(inputFromDraft('restaurant', draftFromListing(LISTING)).experience).toBeNull();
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
    // A bookable listing's pin is its meeting point, asked in Price and booking (C1): step 5 after The experience.
    expect(stepOfField('lng')).toBe(3);
    expect(stepOfField('lng', 'experience')).toBe(5);
    expect(stepOfField('lng', 'restaurant')).toBe(3);
    expect(stepOfField('start_times.0')).toBe(4);
  });

  it("asks a tour guide's tour its own questions in The tour, after Details: 6 steps (Stage F3)", () => {
    expect(addStepsOf('tour_guide')).toEqual(['basics', 'photos', 'details', 'tour', 'price', 'check']);
    expect(addStepsOf('restaurant')).toHaveLength(5);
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

  it('asks a Things To Do listing its own questions in The experience, after Details: 6 steps (Stage F4)', () => {
    expect(addStepsOf('experience')).toEqual(['basics', 'photos', 'details', 'experience', 'price', 'check']);
    expect(stepOfField('experience.venue_location', 'experience')).toBe(4);
    expect(stepOfField('experience.stops.0.name', 'experience')).toBe(4);
    expect(stepOfField('start_times', 'experience')).toBe(5);
    expect(stepOfField('experience.food', 'tour_guide')).toBeNull();
  });

  it("sends a Things To Do listing's answers for its category only, its words trimmed (Q185–Q191)", () => {
    const experience = {
      ...emptyDraft(null).experience,
      food: true,
      menu: '  Test menu ',
      dietary: ['test_vegan'],
      participation: 'hands_on' as const,
      led_by: 'test_chef',
      venue: 'elsewhere' as const,
      venue_info: ' Test farm  ',
      venue_location: [35.44, 30.32] as [number, number],
      end_info: '  ',
    };
    const d = { ...draftFromListing(LISTING), experience };
    expect(inputFromDraft('experience', d).experience).toMatchObject({
      food: true,
      menu: 'Test menu',
      dietary: ['test_vegan'],
      participation: 'hands_on',
      led_by: 'test_chef',
      venue_info: 'Test farm',
      venue_location: [35.44, 30.32],
      end_info: null,
    });
    expect(inputFromDraft('experience', d).tour).toBeNull();
    expect(inputFromDraft('tour_guide', d).experience).toBeNull();
    // A tour's food answers (Q193) go with its other answers.
    const tour = { ...d.tour, food: true, menu: ' Test lunch ' };
    expect(inputFromDraft('tour_guide', { ...d, tour }).tour).toMatchObject({ food: true, menu: 'Test lunch' });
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

  it("writes, adds and removes versions, the first being the listing's own boxes (Stage F5)", () => {
    const d = draftFromListing(LISTING);
    const added = newVersion(d);
    expect(added).toMatchObject({ name: '', duration: '90', unit: 'person', startTimes: [] });
    expect(added.id).toMatch(/^[a-z0-9]{4,16}$/);
    const group = { ...added, name: 'Test private', unit: 'group', price: '120', groupSize: '6', places: '2' };
    const two = withVersion(d, 1, group);
    expect(versionsAt(two).map((v) => v.name)).toEqual(['', 'Test private']);
    // The first version's boxes are the listing's own.
    const renamed = withVersion(two, 0, { ...versionsAt(two)[0]!, name: 'Test morning', childPrice: '7.5' });
    expect(renamed).toMatchObject({ versionName: 'Test morning', childPrice: '7.5', price: '12.5' });
    const sent = inputFromDraft('experience', { ...renamed, childAgeFrom: '3', childAgeTo: '11' });
    expect(sent).toMatchObject({
      version_name: 'Test morning',
      child_price_fils: 7500,
      child_age_from: 3,
      child_age_to: 11,
      versions: [{ name: 'Test private', price_fils: 120000, price_unit: 'group', group_size: 6, places: 2 }],
    });
    // Read back from the saved listing, then removed.
    expect(draftFromListing(ListingInputSchema.parse({ ...LISTING, ...sent })).versions).toHaveLength(1);
    expect(withVersion(two, 1, null).versions).toEqual([]);
    // Typed wrong in a version: the step waits.
    expect(bookingTyped(withVersion(d, 1, { ...group, places: 'two' }))).toBe(false);
    expect(priceTyped(withVersion(d, 1, { ...group, price: '12,5x' }))).toBe(false);
  });

  it("names where a version's problem is fixed, and reads its length in hours and minutes", () => {
    expect(versionField(0, 'price')).toBe('price_fils');
    expect(versionField(0, 'name')).toBe('version_name');
    expect(versionField(2, 'name')).toBe('versions.1.name');
    expect(stepOfField('versions.0.price_fils', 'experience')).toBe(stepOfField('price_fils', 'experience'));
    expect(stepOfField('duration_min', 'tour_guide')).toBe(stepOfField('places', 'tour_guide'));
    expect(minutesOf('3', '')).toBe('180');
    expect(minutesOf('1', '30')).toBe('90');
    expect(minutesOf('', '')).toBe('');
    expect(minutesOf('1.5', '')).toBeNull();
    expect(hoursAndMinutes('90')).toEqual({ hours: '1', minutes: '30' });
    expect(hoursAndMinutes('180')).toEqual({ hours: '3', minutes: '' });
    expect(hoursAndMinutes('45')).toEqual({ hours: '', minutes: '45' });
  });
});
