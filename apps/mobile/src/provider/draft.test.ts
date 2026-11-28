import { describe, expect, it } from 'vitest';
import { ListingInputSchema, NO_EXPERIENCE_INPUT } from '@petra-city/shared';
import {
  addStepsOf,
  bookingTyped,
  dishesOf,
  draftFromListing,
  emptyDraft,
  inputFromDraft,
  menuHasPrices,
  newRoom,
  newSection,
  newVehicle,
  newVersion,
  priceTyped,
  stayDraftOf,
  stayFromDraft,
  stayTyped,
  stepOfField,
  timeOk,
  timeTyped,
  tripBooked,
  tripTyped,
  versionsAt,
  withTime,
  withRoom,
  withSection,
  withVehicle,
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
    // A restaurant asks its own questions too (Stage F10): The restaurant and Menu and hours, 6 steps.
    expect(addStepsOf('restaurant')).toHaveLength(6);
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

describe("a transport listing's trip in Provider Mode (Stage F7)", () => {
  const vehicle = {
    id: 'vtest1',
    name: 'Test Minivan',
    seats: '7',
    bags: '6',
    childSeats: '2',
    airCon: true,
    wheelchair: false,
    count: '1',
    price: '60',
  };

  it('asks The trip after the details, and its vehicles in Price and booking', () => {
    expect(addStepsOf('transport')).toEqual(['basics', 'photos', 'details', 'trip', 'price', 'check']);
    expect(stepOfField('transport.from', 'transport')).toBe(4);
    expect(stepOfField('transport.vehicles.0.seats', 'transport')).toBe(5);
    expect(stepOfField('start_times', 'transport')).toBe(5);
    // Its pin is no meeting point: asked with the details.
    expect(stepOfField('lng', 'transport')).toBe(3);
  });

  it('sends its trip, booking rules and cancellation, and no price of its own, when booked in the app', () => {
    const typed = withVehicle(
      {
        ...emptyDraft(null),
        name: 'Test Transfer',
        description: 'Test description.',
        phone: '+000 00 000 0000',
        timing: 'opening_hours',
        bookUntil: '12',
        instantConfirm: true,
        cancellation: 'non_refundable',
        price: '99',
        unit: 'trip',
        maxGuests: '9',
        meetingPoint: 'Not for a trip',
        trip: {
          service: 'one_way',
          from: ' Test Airport ',
          to: 'Test Town',
          bothWays: true,
          area: 'Typed before',
          driveHours: '3',
          driveMinutes: '',
          minHours: '',
          dayHours: '',
          vehicles: [],
        },
      },
      0,
      vehicle,
    );
    expect(tripBooked('transport', typed)).toBe(true);
    const input = inputFromDraft('transport', typed);
    expect(input).toMatchObject({
      price_fils: null,
      price_unit: null,
      booking_timing: 'opening_hours',
      book_until_hours: 12,
      instant_confirm: true,
      max_guests: null,
      meeting_point: null,
      places: null,
      cancellation: 'non_refundable',
      transport: {
        service: 'one_way',
        from: 'Test Airport',
        to: 'Test Town',
        both_ways: true,
        drive_min: 180,
        vehicles: [
          {
            id: 'vtest1',
            name: 'Test Minivan',
            seats: 7,
            bags: 6,
            child_seats: 2,
            air_con: true,
            wheelchair: false,
            count: 1,
            price_fils: 60000,
          },
        ],
      },
    });
    expect(input.versions).toBeUndefined();
    // Saved and opened again: the same boxes (only what the service uses comes back from the API).
    const again = draftFromListing(ListingInputSchema.parse(input));
    expect(again.trip).toMatchObject({ service: 'one_way', from: 'Test Airport', driveHours: '3', driveMinutes: '' });
    expect(again.trip.vehicles).toEqual([vehicle]);
  });

  it("keeps today's price and unit when not booked in the app", () => {
    const typed = {
      ...emptyDraft(null),
      price: '10',
      unit: 'day',
      trip: { ...emptyDraft(null).trip, service: 'not_booked' as const },
    };
    expect(tripBooked('transport', typed)).toBe(false);
    expect(inputFromDraft('transport', typed)).toMatchObject({
      price_fils: 10000,
      price_unit: 'day',
      booking_timing: null,
      transport: { service: 'not_booked' },
    });
  });

  it('writes, adds and removes a vehicle, and checks what is typed', () => {
    const one = withVehicle(emptyDraft(null), 0, vehicle);
    const two = withVehicle(one, 1, newVehicle());
    expect(two.trip.vehicles).toHaveLength(2);
    expect(two.trip.vehicles[1]?.count).toBe('1');
    expect(withVehicle(two, 0, null).trip.vehicles.map((v) => v.id)).toEqual([two.trip.vehicles[1]?.id]);
    expect(tripTyped({ ...one.trip, driveHours: '2', driveMinutes: '30', minHours: '' })).toBe(true);
    expect(tripTyped({ ...one.trip, driveMinutes: 'half' })).toBe(false);
  });
});

describe('a place to stay in Provider Mode (Stage F8)', () => {
  it('asks The stay, then Rooms and prices, with its contact boxes there', () => {
    expect(addStepsOf('accommodation')).toEqual(['basics', 'photos', 'details', 'stay', 'rooms', 'check']);
    expect(stepOfField('stay.check_in_from', 'accommodation')).toBe(4);
    expect(stepOfField('stay.rooms.1.price_fils', 'accommodation')).toBe(5);
    expect(stepOfField('stay.rooms', 'accommodation')).toBe(5);
    expect(stepOfField('phone', 'accommodation')).toBe(5);
    expect(stepOfField('photos', 'accommodation')).toBe(2);
  });

  it('reads times as typed, and keeps whole numbers and prices', () => {
    expect(timeTyped(' 9:30 ')).toBe('09:30');
    expect(timeTyped('14.00')).toBe('14:00');
    expect(timeTyped('')).toBeNull();
    expect(timeTyped('noon')).toBe('noon');
    expect(timeOk('23:59')).toBe(true);
    expect(timeOk('24:00')).toBe(false);
    expect(timeOk('')).toBe(true);
    const d = emptyDraft(null);
    const room = {
      ...newRoom(),
      name: ' Test room ',
      sleeps: '4',
      maxAdults: '2',
      price: '70',
      extraBeds: '1',
      extraBedPrice: '10',
    };
    const stay = {
      ...d.stay,
      checkInFrom: '14:00',
      checkOutUntil: '11:00',
      children: 'from_age' as const,
      childrenFromAge: '6',
      rooms: [room],
    };
    const sent = stayFromDraft(stay);
    expect(sent).toMatchObject({ check_in_from: '14:00', children_from_age: 6 });
    expect(sent.rooms[0]).toMatchObject({
      name: 'Test room',
      count: 1,
      sleeps: 4,
      max_adults: 2,
      price_fils: 70000,
      extra_beds: 1,
      extra_bed_fils: 10000,
      bedrooms: null,
    });
    expect(stayDraftOf(sent).rooms[0]).toMatchObject({ name: 'Test room', price: '70', extraBedPrice: '10' });
    expect(stayTyped(stay)).toBe(true);
    expect(stayTyped({ ...stay, checkInFrom: '25:00' })).toBe(false);
  });

  it('is sent priced by its room types, without its own price or hours', () => {
    const d = { ...emptyDraft(null), price: '30', unit: 'night' };
    const input = inputFromDraft('accommodation', d);
    expect(input).toMatchObject({ price_fils: null, price_unit: null, hours: null });
    expect(input.stay).not.toBeNull();
    expect(inputFromDraft('restaurant', d).stay).toBeNull();
  });

  it('adds, changes and removes a room type', () => {
    const d = emptyDraft(null);
    const one = withRoom(d, 0, newRoom());
    const two = withRoom(one, 1, newRoom());
    expect(two.stay.rooms).toHaveLength(2);
    const renamed = withRoom(two, 0, { ...two.stay.rooms[0]!, name: 'Test' });
    expect(renamed.stay.rooms[0]?.name).toBe('Test');
    expect(withRoom(two, 0, null).stay.rooms.map((r) => r.id)).toEqual([two.stay.rooms[1]?.id]);
  });
});

describe('a restaurant in Provider Mode (Stage F10)', () => {
  const RESTAURANT = ListingInputSchema.parse({
    name: 'Test Kitchen',
    description: 'Test description.',
    lng: 35.44,
    lat: 30.32,
    phone: '+000 00 000 0000',
    price_info: 'Test range',
    restaurant: {
      meals: ['lunch'],
      price_level: 'budget',
      features: ['wifi'],
      dietary: ['halal'],
      alcohol: 'none',
      reservations: 'needed',
      menu_tax: 'included',
      menu: [
        {
          name: 'Test starters',
          dishes: [
            { name: 'Test soup', description: 'Test lentils', price_fils: 2500, dietary: ['vegan'] },
            { name: 'Test dip', price_fils: null },
          ],
        },
      ],
    },
  });

  it('asks The restaurant, then Menu and hours, with its hours and contact boxes there', () => {
    expect(addStepsOf('restaurant')).toEqual(['basics', 'photos', 'details', 'restaurant', 'menu', 'check']);
    expect(stepOfField('restaurant.meals', 'restaurant')).toBe(4);
    expect(stepOfField('price_info', 'restaurant')).toBe(4);
    expect(stepOfField('restaurant.menu.1.dishes.0.name', 'restaurant')).toBe(5);
    expect(stepOfField('restaurant.menu_tax', 'restaurant')).toBe(5);
    expect(stepOfField('hours.periods.0', 'restaurant')).toBe(5);
    expect(stepOfField('phone', 'restaurant')).toBe(5);
    expect(stepOfField('lng', 'restaurant')).toBe(3);
  });

  it('gives back the restaurant it was filled from, each dish price as typed', () => {
    const draft = draftFromListing(RESTAURANT);
    expect(draft.restaurant.menu[0]?.dishes[0]?.price).toBe('2.5');
    expect(draft.restaurant.priceLevel).toBe('budget');
    expect(inputFromDraft('restaurant', draft).restaurant).toEqual(RESTAURANT.restaurant);
    // Only a restaurant sends them.
    expect(inputFromDraft('experience', draft).restaurant).toBeNull();
    // Words trimmed, a price typed with a comma read as JOD.
    const typed = {
      ...draft,
      restaurant: {
        ...draft.restaurant,
        menu: [{ name: ' Test mains ', dishes: [{ name: ' Test lamb ', description: '', price: '9,5', dietary: [] }] }],
      },
    };
    expect(inputFromDraft('restaurant', typed).restaurant?.menu).toEqual([
      { name: 'Test mains', dishes: [{ name: 'Test lamb', description: '', price_fils: 9500, dietary: [] }] },
    ]);
  });

  it('adds, changes and removes a section, and knows when the menu has prices', () => {
    const d = draftFromListing(RESTAURANT);
    const added = withSection(d, 1, { ...newSection(), name: 'Test drinks' });
    expect(added.restaurant.menu.map((s) => s.name)).toEqual(['Test starters', 'Test drinks']);
    const changed = withSection(added, 1, { name: 'Test teas', dishes: [] });
    expect(changed.restaurant.menu[1]?.name).toBe('Test teas');
    expect(withSection(changed, 0, null).restaurant.menu.map((s) => s.name)).toEqual(['Test teas']);
    expect(dishesOf(d.restaurant.menu)).toBe(2);
    expect(menuHasPrices(d.restaurant.menu)).toBe(true);
    expect(
      menuHasPrices([{ name: 'Test', dishes: [{ name: 'Test', description: '', price: ' ', dietary: [] }] }]),
    ).toBe(false);
  });
});
