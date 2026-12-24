import { describe, expect, it } from 'vitest';
import { FIELDS, STAY_BOOKING_KEYS } from './fields.ts';
import {
  EXPERIENCE_STEPS,
  RESTAURANT_HIDDEN,
  RESTAURANT_STEPS,
  STAY_STEPS,
  STEPS,
  TOUR_STEPS,
  calendarStep,
  stepFrom,
  stepOfField,
  stepPageOf,
  stepWords,
  stepsOf,
} from './steps.ts';
import type { StepType } from './steps.ts';

const TYPES: readonly StepType[] = ['activities', 'places', 'amenities'];
const keysOf = (steps: readonly { fields: readonly string[] }[]) => steps.flatMap((step) => step.fields);

describe("a listing's steps (Stage F2, Q178, Q179)", () => {
  it("holds every field of today's form in exactly one step: nothing added, nothing removed", () => {
    for (const type of TYPES) {
      const inSteps = keysOf(STEPS[type]);
      expect(new Set(inSteps).size, type).toBe(inSteps.length);
      // A tour's answers (Stage F3) have their own step, on Tour Guides only; a trip's on Transportation (Stage F7); a
      // stay's booking on Accommodation (Stage F9).
      const form = FIELDS[type]
        .map((f) => f.key)
        .filter((key) => key !== 'details' || type === 'amenities')
        .filter((key) => type !== 'places' || !STAY_BOOKING_KEYS.has(key));
      expect([...inSteps].sort(), type).toEqual(form.sort());
    }
    for (const steps of [TOUR_STEPS, EXPERIENCE_STEPS]) {
      const keys = keysOf(steps);
      expect(new Set(keys).size).toBe(keys.length);
      expect([...keys].sort()).toEqual(FIELDS.activities.map((f) => f.key).sort());
    }
  });

  it('starts with Basics and ends with Publish, with Booking for experiences and transport trips', () => {
    for (const type of TYPES) {
      const ids = STEPS[type].map((step) => step.id);
      expect(ids[0]).toBe('basics');
      expect(ids.at(-1)).toBe('publish');
      expect(ids.includes('booking')).toBe(type !== 'places');
    }
  });

  it('gives a place to stay The stay after Details, Rooms and prices, and Booking: 8 steps (Stages F8, F9)', () => {
    expect(stepsOf('places', 'accommodation').map((s) => s.id)).toEqual([
      'basics',
      'details',
      'stay',
      'rooms',
      'booking',
      'location',
      'photos',
      'publish',
    ]);
    const keys = keysOf(STAY_STEPS);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(FIELDS.places.map((f) => f.key).sort());
    expect(stepOfField('places', 'accommodation', 'details.stay.check_in_from')).toBe('stay');
    expect(stepOfField('places', 'accommodation', 'details.stay.rooms.0.price_fils')).toBe('rooms');
    expect(stepOfField('places', 'accommodation', 'details.stay.rooms')).toBe('rooms');
    expect(stepWords('places', 'rooms')).toBe('rooms');
    expect(stepWords('places', 'booking')).toBe('stayBooking');
    expect(stepWords('activities', 'booking')).toBe('booking');
    expect(stepOfField('places', 'accommodation', 'cancellation')).toBe('booking');
    expect(stepOfField('places', 'accommodation', 'details.stay.rooms.0.seasons.1.from')).toBe('rooms');
    expect(calendarStep('places', 'accommodation')).toBe('rooms');
    expect(calendarStep('places', 'restaurants')).toBe('hours');
    expect(calendarStep('activities')).toBe('booking');
  });

  it('gives a restaurant The restaurant, Menu and Opening hours: 8 steps (Stage F10)', () => {
    expect(stepsOf('places', 'restaurants').map((s) => s.id)).toEqual([
      'basics',
      'details',
      'restaurant',
      'menu',
      'hours',
      'location',
      'photos',
      'publish',
    ]);
    // Every field but a stay's booking, once; its old price, ticket words and what is included kept, not shown.
    const keys = keysOf(RESTAURANT_STEPS);
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(
      FIELDS.places
        .map((f) => f.key)
        .filter((key) => !STAY_BOOKING_KEYS.has(key))
        .sort(),
    );
    expect([...RESTAURANT_HIDDEN].every((key) => keys.includes(key))).toBe(true);
    expect(stepOfField('places', 'restaurants', 'details.restaurant.meals')).toBe('restaurant');
    expect(stepOfField('places', 'restaurants', 'price_info')).toBe('restaurant');
    expect(stepOfField('places', 'restaurants', 'details.restaurant.menu')).toBe('menu');
    expect(stepOfField('places', 'restaurants', 'details.restaurant.menu.2.dishes.0.name')).toBe('menu');
    expect(stepOfField('places', 'restaurants', 'details.restaurant.menu_tax')).toBe('menu');
    expect(stepOfField('places', 'restaurants', 'hours')).toBe('hours');
    expect(stepWords('places', 'hours')).toBe('hours');
    expect(stepWords('places', 'menu')).toBe('menu');
  });

  it('gives a transport listing The trip after Details: 8 steps (Stage F7)', () => {
    expect(stepsOf('amenities', 'transportation').map((s) => s.id)).toEqual([
      'basics',
      'details',
      'trip',
      'price',
      'booking',
      'location',
      'photos',
      'publish',
    ]);
    expect(stepOfField('amenities', 'transportation', 'details.transport.from')).toBe('trip');
    // Its vehicles are on Price and times; its cancellation rule and pickup times on Booking.
    expect(stepOfField('amenities', 'transportation', 'details.transport.vehicles.1.price_fils')).toBe('price');
    expect(stepOfField('amenities', 'transportation', 'details.transport.vehicles')).toBe('price');
    expect(stepOfField('amenities', 'transportation', 'cancellation')).toBe('booking');
    expect(stepOfField('amenities', 'transportation', 'start_times')).toBe('booking');
    expect(stepWords('amenities', 'price', true)).toBe('priceVehicles');
    // The new Driver (Stage H): Rides and routes, then Working hours; its other steps keep their names.
    expect(stepWords('amenities', 'trip', 'routes')).toBe('routes');
    expect(stepWords('amenities', 'price', 'routes')).toBe('workHours');
    expect(stepWords('amenities', 'booking', 'routes')).toBe('booking');
    expect(stepWords('amenities', 'price')).toBe('priceHours');
    expect(stepWords('activities', 'price')).toBe('priceTimes');
  });

  it("gives a tour guide's tour its own step after Details: 8 steps (Stage F3)", () => {
    expect(stepsOf('activities', 'tour_guides').map((s) => s.id)).toEqual([
      'basics',
      'details',
      'tour',
      'price',
      'booking',
      'location',
      'photos',
      'publish',
    ]);
    expect(stepsOf('activities', 'things_to_do').some((s) => s.id === 'tour')).toBe(false);
  });

  it('gives a Things To Do listing its own step after Details: 8 steps (Stage F4)', () => {
    expect(stepsOf('activities', 'things_to_do').map((s) => s.id)).toEqual([
      'basics',
      'details',
      'experience',
      'price',
      'booking',
      'location',
      'photos',
      'publish',
    ]);
    expect(stepOfField('activities', 'things_to_do', 'details.experience.venue_location')).toBe('experience');
    expect(stepFrom('activities', 'things_to_do', 'experience')).toBe('experience');
    expect(stepFrom('activities', 'tour_guides', 'experience')).toBe('basics');
  });

  it('is for the listings of the five provider pages only', () => {
    expect(stepPageOf('activities', { kind: 'cooking' })).toBe('things_to_do');
    expect(stepPageOf('activities', { kind: 'guided_tour' })).toBe('tour_guides');
    expect(stepPageOf('places', { category: 'food' })).toBe('restaurants');
    expect(stepPageOf('places', { category: 'accommodation' })).toBe('accommodation');
    expect(stepPageOf('amenities', { type: 'transport' })).toBe('transportation');
    expect(stepPageOf('places', { category: 'landmark' })).toBeNull();
    expect(stepPageOf('places', {})).toBeNull();
    expect(stepPageOf('amenities', { type: 'toilet' })).toBeNull();
    expect(stepPageOf('events', {})).toBeNull();
    expect(stepPageOf('trails', {})).toBeNull();
  });

  it('finds the step where a problem is fixed', () => {
    // A version's start times, places and limits are on Price and times (Stage F5); the timing stays on Booking.
    expect(stepOfField('activities', 'things_to_do', 'start_times')).toBe('price');
    expect(stepOfField('activities', 'things_to_do', 'versions.1.places')).toBe('price');
    expect(stepOfField('activities', 'things_to_do', 'booking_timing')).toBe('booking');
    expect(stepOfField('activities', 'things_to_do', 'title.en')).toBe('basics');
    expect(stepOfField('activities', 'tour_guides', 'details.tour.stops.0.location')).toBe('tour');
    expect(stepOfField('places', 'restaurants', 'lng')).toBe('location');
    expect(stepOfField('amenities', 'transportation', 'gallery')).toBe('photos');
    expect(stepOfField('places', 'restaurants', 'recommended')).toBe('publish');
    expect(stepOfField('places', 'restaurants', 'no_such_field')).toBeNull();
  });

  it('opens the step in the address, else Basics', () => {
    expect(stepFrom('activities', 'things_to_do', 'booking')).toBe('booking');
    expect(stepFrom('activities', 'tour_guides', 'tour')).toBe('tour');
    expect(stepFrom('activities', 'things_to_do', 'tour')).toBe('basics');
    expect(stepFrom('places', 'restaurants', 'booking')).toBe('basics');
    expect(stepFrom('places', 'restaurants', null)).toBe('basics');
  });
});
