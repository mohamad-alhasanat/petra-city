import { describe, expect, it } from 'vitest';
import { listingColumns, listingFromRecord, maxListingPhotos, sendProblems } from '../listings.ts';
import type { ListingInput } from '../listings.ts';
import { starsOf } from '../model.ts';
import type { StayAnswers } from '../model.ts';
import { listingQuality } from '../quality.ts';
import {
  NO_STAY_INPUT,
  breakfastInAll,
  breakfastIncluded,
  distanceParts,
  readyRooms,
  roomPhotosIn,
  roomPrices,
  stayAnswered,
  stayColumns,
  stayInputOf,
  stayOf,
  stayPrice,
  stayProblems,
  strayRoomPhotos,
  wholePlaceBedrooms,
  withoutRoomPhoto,
} from './stay.ts';
import type { RoomInput, StayInput } from './stay.ts';

const PHOTO_A = '01HX0000000000000000000001';
const PHOTO_B = '01HX0000000000000000000002';

const room = (extra: Partial<RoomInput> = {}): RoomInput => ({
  id: 'doubleroom',
  name: 'Test double room',
  count: 12,
  whole_place: false,
  bedrooms: null,
  beds: [{ type: 'double_bed', count: 1 }],
  sleeps: 2,
  max_adults: 2,
  size_m2: 22,
  features: ['private_bathroom'],
  breakfast: 'included',
  extra_beds: 0,
  extra_bed_fils: null,
  cribs: false,
  photos: [],
  price_fils: 45000,
  min_nights: null,
  seasons: [],
  ...extra,
});

const stay = (extra: Partial<StayInput> = {}): StayInput => ({
  ...NO_STAY_INPUT,
  check_in_from: '14:00',
  check_in_until: '23:00',
  check_out_until: '11:00',
  facilities: ['wifi', 'parking'],
  children: 'any_age',
  pets: 'not_allowed',
  rooms: [room()],
  ...extra,
});

const answersOf = (input: StayInput): StayAnswers => {
  const answers = stayColumns(input);
  if (!answers) throw new Error('no answers');
  return answers;
};

const listing = (input: StayInput | null, extra: Partial<ListingInput> = {}): ListingInput => ({
  name: 'Test hotel',
  description: 'A test hotel for the tests.',
  kind: 'hotel',
  kinds: ['hotel'],
  lng: 35.44,
  lat: 30.32,
  phone: '+000 00 000 0000',
  whatsapp: null,
  website: null,
  hours: null,
  price_fils: null,
  price_unit: null,
  price_info: null,
  duration_min: null,
  included: [],
  not_included: [],
  languages: [],
  wheelchair: null,
  stroller: null,
  booking_timing: null,
  start_times: [],
  book_until_hours: null,
  max_guests: null,
  instant_confirm: false,
  meeting_point: null,
  places: null,
  tour: null,
  experience: null,
  transport: null,
  stay: input,
  restaurant: null,
  ...extra,
});

describe('a place to stay’s answers (Q220–Q227)', () => {
  it('keep what is said, and nothing when nothing is said', () => {
    expect(stayColumns(NO_STAY_INPUT)).toBeNull();
    const answers = answersOf(stay({ children: 'from_age', children_from_age: 6 }));
    expect(answers).toMatchObject({ check_in_from: '14:00', facilities: ['wifi', 'parking'], children_from_age: 6 });
    expect(answers.rooms?.[0]).toMatchObject({ name: { en: 'Test double room' }, price_fils: 45000, bedrooms: null });
    // An age only for "children from a set age"; bedrooms only for a whole place; an extra bed's price only with beds.
    const kept = answersOf(
      stay({
        children: 'any_age',
        children_from_age: 6,
        rooms: [room({ bedrooms: 2, extra_beds: 0, extra_bed_fils: 10000 })],
      }),
    );
    expect(kept.children_from_age).toBeNull();
    expect(kept.rooms?.[0]?.bedrooms).toBeNull();
    expect(kept.rooms?.[0]?.extra_bed_fils).toBeNull();
  });

  it('read back as the provider gave them', () => {
    const input = stay({ rooms: [room({ whole_place: true, bedrooms: 2, extra_beds: 1, extra_bed_fils: 10000 })] });
    expect(stayInputOf(stayColumns(input))).toEqual(input);
    expect(stayOf({ details: { stay: stayColumns(input) } })).toEqual(stayColumns(input));
    expect(stayOf({ details: { stay: { rooms: 'broken' } } })).toBeNull();
  });

  it('need check-in, check-out and a complete room type to be sent', () => {
    expect(stayProblems(null, 'stay').map((p) => p.field)).toEqual([
      'stay.check_in_from',
      'stay.check_out_until',
      'stay.rooms',
    ]);
    expect(stayProblems(answersOf(stay()), 'stay')).toEqual([]);
    const fields = (input: StayInput) => stayProblems(answersOf(input), 'stay').map((p) => `${p.field} ${p.message}`);
    expect(fields(stay({ rooms: [] }))).toEqual(['stay.rooms room_needed']);
    expect(fields(stay({ children: 'from_age', children_from_age: null }))).toEqual([
      'stay.children_from_age number_required',
    ]);
    expect(fields(stay({ quiet_from: '23:00' }))).toEqual(['stay.quiet_until time_required']);
    expect(fields(stay({ rooms: [room({ max_adults: 3 })] }))).toEqual(['stay.rooms.0.max_adults number_too_big']);
    expect(fields(stay({ rooms: [room({ whole_place: true })] }))).toEqual(['stay.rooms.0.bedrooms number_required']);
    expect(fields(stay({ rooms: [room({ extra_beds: 1 })] }))).toEqual(['stay.rooms.0.extra_bed_fils price_missing']);
    expect(fields(stay({ rooms: [room({ name: '', count: null, price_fils: null })] }))).toEqual([
      'stay.rooms.0.name text_required',
      'stay.rooms.0.count number_required',
      'stay.rooms.0.price_fils price_missing',
    ]);
  });

  it('refuse contact details in a room type’s name (Q89), except in Petra City’s own words', () => {
    const answers = answersOf(stay({ rooms: [room({ name: 'Call 0791234567' })] }));
    expect(stayProblems(answers, 'details.stay')).toEqual([
      { field: 'details.stay.rooms.0.name', message: 'contact_in_text' },
    ]);
    expect(stayProblems(answers, 'details.stay', { contact: false })).toEqual([]);
  });
});

describe('a place to stay’s price and filters (Q201, Q223, Q225, Q168)', () => {
  const answers = answersOf(
    stay({
      rooms: [
        room({ id: 'doubleroom', price_fils: 45000, breakfast: 'paid_there' }),
        room({ id: 'familyroom', price_fils: 70000, sleeps: 4, breakfast: 'included' }),
        room({ id: 'apartment', whole_place: true, bedrooms: 2, price_fils: 95000, breakfast: 'not_served' }),
        // Not ready: no price yet.
        room({ id: 'draftroom', price_fils: null, whole_place: true, bedrooms: 3, breakfast: 'included' }),
      ],
    }),
  );

  it('is "From" the cheapest ready room type, per night', () => {
    expect(stayPrice(answers)).toEqual({ price_fils: 45000, price_unit: 'night' });
    expect(stayPrice(answersOf(stay({ rooms: [room({ price_fils: null })] })))).toBeNull();
    expect(roomPrices(answers)).toEqual([45000, 70000, 95000]);
    expect(readyRooms(answers).map((r) => r.id)).toEqual(['doubleroom', 'familyroom', 'apartment']);
  });

  it('match bedrooms and breakfast on ready room types only', () => {
    expect(wholePlaceBedrooms(answers)).toEqual([2]);
    expect(breakfastIncluded(answers)).toBe(true);
    expect(breakfastIncluded(answersOf(stay({ rooms: [room({ breakfast: 'not_served' })] })))).toBe(false);
    // The card says "Breakfast included" only when every ready room type includes it, else "in some rooms".
    const mixed = answersOf(
      stay({ rooms: [room({ breakfast: 'included' }), room({ id: 'familyroom', breakfast: 'paid_there' })] }),
    );
    expect(breakfastIncluded(mixed)).toBe(true);
    expect(breakfastInAll(mixed)).toBe(false);
    expect(breakfastInAll(answersOf(stay({ rooms: [room({ breakfast: 'included' })] })))).toBe(true);
    expect(breakfastInAll(answersOf(stay({ rooms: [] })))).toBe(false);
  });
});

describe('room photos (Q226)', () => {
  const answers = answersOf(stay({ rooms: [room({ photos: [PHOTO_A, PHOTO_B] })] }));
  const first = answers.rooms?.[0];
  if (!first) throw new Error('no room');

  it('show only the listing’s own photos', () => {
    expect(roomPhotosIn(first, [PHOTO_B])).toEqual([PHOTO_B]);
    expect(strayRoomPhotos(answers, [PHOTO_A, PHOTO_B], 'stay')).toEqual([]);
    expect(strayRoomPhotos(answers, [PHOTO_A], 'stay')).toEqual([
      { field: 'stay.rooms.0.photos', message: 'photo_not_found' },
    ]);
  });

  it('lose a photo the listing deletes', () => {
    expect(withoutRoomPhoto(answers, PHOTO_A)?.rooms?.[0]?.photos).toEqual([PHOTO_B]);
    expect(withoutRoomPhoto(withoutRoomPhoto(answers, PHOTO_A), PHOTO_B)?.rooms?.[0]?.photos).toBeNull();
    expect(withoutRoomPhoto(answers, '01HX0000000000000000000009')).toBeNull();
  });
});

describe('a place to stay as a listing', () => {
  it('is sent with its answers, priced by its rooms, its hours kept (Q227)', () => {
    expect(sendProblems('accommodation', listing(stay()), 3)).toEqual([]);
    expect(sendProblems('accommodation', listing(null), 3).map((p) => p.field)).toEqual([
      'stay.check_in_from',
      'stay.check_out_until',
      'stay.rooms',
    ]);
    const columns = listingColumns('accommodation', listing(stay(), { price_fils: 1000, price_unit: 'person' }));
    expect(columns).toMatchObject({ price_fils: 45000, price_unit: 'night', category: 'accommodation' });
    expect(columns).not.toHaveProperty('hours');
    expect((columns.details as { stay: StayAnswers }).stay.check_in_from).toBe('14:00');
    // A restaurant keeps its hours and has no stay answers.
    expect(listingColumns('restaurant', listing(null, { price_info: 'Mid-range' }))).toHaveProperty('hours', null);
  });

  it('reads its answers back for the provider’s form', () => {
    const record = { ...listingColumns('accommodation', listing(stay())), category: 'accommodation' };
    expect(listingFromRecord('places', record).stay).toEqual(stay());
    expect(listingFromRecord('places', { category: 'food' }).stay).toBeNull();
  });

  it('may have 20 photos, its room types picking from them (Q226)', () => {
    expect(maxListingPhotos('accommodation')).toBe(20);
    expect(maxListingPhotos('restaurant')).toBe(12);
  });

  it('is priced, for its quality, by a ready room type', () => {
    const base = { description: 'x'.repeat(300), price_fils: null, price_unit: null, price_info: null, hours: null };
    expect(listingQuality('accommodation', { ...base, stay: stay() }, 5).level).toBe('excellent');
    // Its tip points to the room types, not to a price of its own.
    expect(listingQuality('accommodation', { ...base, stay: stay({ rooms: [] }) }, 5).tips).toContainEqual({
      kind: 'rooms',
    });
  });

  it('counts its answers in the listing quality', () => {
    const answers = answersOf(stay());
    expect(stayAnswered(answers, 'stay_times')).toBe(true);
    expect(stayAnswered(answers, 'stay_facilities')).toBe(true);
    expect(stayAnswered(answers, 'stay_rules')).toBe(true);
    expect(stayAnswered(answers, 'stay_rooms')).toBe(true);
    expect(stayAnswered(answersOf(stay({ facilities: [], children: null, pets: null })), 'stay_rules')).toBe(false);
    expect(stayAnswered(null, 'stay_times')).toBe(false);
  });
});

describe('official ratings and distances', () => {
  it('read stars from the built-in ratings only (Q164)', () => {
    expect(starsOf('stars_4')).toBe(4);
    expect(starsOf('not_rated')).toBeNull();
    expect(starsOf('my_own_class')).toBeNull();
    expect(starsOf(null)).toBeNull();
  });

  it('round a straight-line distance as visitors read it (Q228)', () => {
    expect(distanceParts(12)).toEqual({ amount: '50', unit: 'm' });
    expect(distanceParts(612)).toEqual({ amount: '600', unit: 'm' });
    expect(distanceParts(980)).toEqual({ amount: '1', unit: 'km' });
    expect(distanceParts(1234)).toEqual({ amount: '1.2', unit: 'km' });
    expect(distanceParts(9520)).toEqual({ amount: '9.5', unit: 'km' });
    expect(distanceParts(12600)).toEqual({ amount: '13', unit: 'km' });
  });
});
