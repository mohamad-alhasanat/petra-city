import { describe, expect, it } from 'vitest';
import { listingColumns, sendProblems } from '../listings.ts';
import type { ListingInput } from '../listings.ts';
import type { TransportAnswers, Vehicle } from '../model.ts';
import { reviewRuleOf } from '../reviews.ts';
import {
  NO_TRANSPORT_INPUT,
  TripRequestSchema,
  aboutDriveMinutes,
  busiestWithin,
  keptMinutes,
  mostSeats,
  transportColumns,
  transportInputOf,
  transportPrice,
  transportProblems,
  tripEnds,
  tripProblems,
  tripQuote,
  vehicleFree,
} from './transport.ts';
import type { TransportInput, TripRequest } from './transport.ts';

// Transport listings booked in the app (Stage F7; Mohamad, 2026-11-21, Q212–Q219). Test values only: no real business,
// vehicle, price or route.

const minivan = {
  id: 'vminivan01',
  name: 'Minivan',
  seats: 7,
  bags: 6,
  child_seats: 2,
  air_con: true,
  wheelchair: true,
  count: 1,
  price_fils: 60000,
};
const sedan = {
  ...minivan,
  id: 'vsedan0001',
  name: 'Sedan',
  seats: 3,
  bags: 2,
  child_seats: 1,
  wheelchair: false,
  count: 2,
  price_fils: 45000,
};

const oneWay: TransportInput = {
  ...NO_TRANSPORT_INPUT,
  service: 'one_way',
  from: 'Test airport',
  to: 'Test hotels',
  both_ways: true,
  drive_min: 180,
  vehicles: [sedan, minivan],
};

const answersOf = (input: TransportInput): TransportAnswers => {
  const answers = transportColumns(input);
  if (!answers) throw new Error('no answers');
  return answers;
};
const vehicleOf = (answers: TransportAnswers, i = 1): Vehicle => {
  const v = answers.vehicles?.[i];
  if (!v) throw new Error('no vehicle');
  return v;
};

const listing = (transport: TransportInput | null, extra: Partial<ListingInput> = {}): ListingInput => ({
  name: 'Test transfer',
  description: 'A test transfer for the tests.',
  kind: null,
  kinds: [],
  lng: null,
  lat: null,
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
  booking_timing: 'start_times',
  start_times: ['08:00', '16:00'],
  book_until_hours: 12,
  max_guests: null,
  instant_confirm: true,
  meeting_point: null,
  places: null,
  tour: null,
  experience: null,
  transport,
  stay: null,
  restaurant: null,
  cancellation: 'free_24h',
  ...extra,
});

describe('a transport listing’s answers (Q212–Q218)', () => {
  it('keep what the service uses, and nothing when nothing is said', () => {
    expect(transportColumns(NO_TRANSPORT_INPUT)).toBeNull();
    const one = answersOf({ ...oneWay, area: 'Test area', min_hours: 2 });
    expect(one).toMatchObject({ service: 'one_way', from: { en: 'Test airport' }, both_ways: true, drive_min: 180 });
    expect(one.area).toBeNull();
    expect(one.min_hours).toBeNull();
    // A return the same day always comes back: no direction to choose.
    expect(answersOf({ ...oneWay, service: 'return' }).both_ways).toBeNull();
    const hourly = answersOf({ ...oneWay, service: 'by_hour', area: 'Test area', min_hours: 2 });
    expect(hourly).toMatchObject({ from: null, to: null, drive_min: null, area: { en: 'Test area' }, min_hours: 2 });
    // Not booked in the app: no vehicles.
    expect(answersOf({ ...oneWay, service: 'not_booked' }).vehicles).toBeNull();
    // A draft with no service yet keeps everything typed.
    expect(answersOf({ ...oneWay, service: null, area: 'Test area' })).toMatchObject({
      from: { en: 'Test airport' },
      area: { en: 'Test area' },
    });
  });

  it('read back as the driver typed them', () => {
    const back = transportInputOf(answersOf(oneWay));
    expect(back).toEqual({ ...oneWay, area: null, min_hours: null, day_hours: null });
  });

  it('need what each service needs before they are sent (canvas boards 1–3)', () => {
    const at = 'transport';
    expect(transportProblems(null, at)).toEqual([{ field: 'transport.service', message: 'choice_required' }]);
    expect(transportProblems(answersOf(oneWay), at)).toEqual([]);
    const bare = answersOf({ ...NO_TRANSPORT_INPUT, service: 'one_way' });
    expect(transportProblems(bare, at).map((p) => `${p.field} ${p.message}`)).toEqual([
      'transport.from text_required',
      'transport.to text_required',
      'transport.drive_min number_required',
      'transport.vehicles vehicle_needed',
    ]);
    const hourly = answersOf({ ...oneWay, service: 'by_hour', area: null, min_hours: null });
    expect(transportProblems(hourly, at).map((p) => p.field)).toEqual(['transport.area', 'transport.min_hours']);
    const day = answersOf({ ...oneWay, service: 'full_day', area: 'Test area', day_hours: null });
    expect(transportProblems(day, at).map((p) => p.field)).toEqual(['transport.day_hours']);
    expect(transportProblems(answersOf({ ...NO_TRANSPORT_INPUT, service: 'not_booked' }), at)).toEqual([]);
  });

  it('need every number of each vehicle, and no more child seats than seats', () => {
    const half = answersOf({
      ...oneWay,
      vehicles: [{ ...minivan, name: '', bags: null, price_fils: null, child_seats: 9 }],
    });
    expect(transportProblems(half, 'transport').map((p) => `${p.field} ${p.message}`)).toEqual([
      'transport.vehicles.0.name text_required',
      'transport.vehicles.0.bags number_required',
      'transport.vehicles.0.price_fils price_missing',
      'transport.vehicles.0.child_seats number_too_big',
    ]);
  });

  it('carry no phone numbers, links or emails (Q89)', () => {
    const contact = answersOf({
      ...oneWay,
      to: 'Call 0790000000',
      vehicles: [{ ...minivan, name: 'www.example.test' }],
    });
    expect(transportProblems(contact, 'transport').map((p) => p.field)).toEqual([
      'transport.to',
      'transport.vehicles.0.name',
    ]);
  });
});

describe('a transport listing sent from Provider Mode (Stage F7)', () => {
  it('is priced by its vehicles and needs its booking rules, not a meeting point', () => {
    expect(sendProblems('transport', listing(oneWay), 3)).toEqual([]);
    const columns = listingColumns('transport', listing(oneWay));
    // "From" the cheapest vehicle (Q201 as in F5), per vehicle.
    expect(columns).toMatchObject({ price_fils: 45000, price_unit: 'trip', booking_timing: 'start_times' });
    expect(columns.details).toMatchObject({ transport: { service: 'one_way' } });
    const hourly = listingColumns(
      'transport',
      listing({ ...oneWay, service: 'by_hour', area: 'Test area', min_hours: 2 }),
    );
    expect(hourly).toMatchObject({ price_unit: 'hour' });
    const noRules = listing(oneWay, { booking_timing: null, book_until_hours: null });
    expect(sendProblems('transport', noRules, 3).map((p) => p.field)).toEqual(['booking_timing', 'book_until_hours']);
    const noTimes = listing(oneWay, { start_times: [] });
    expect(sendProblems('transport', noTimes, 3).map((p) => p.field)).toEqual(['start_times']);
  });

  it('keeps its own price, unit and hours when it is not booked in the app (Q213)', () => {
    const rental = listing({ ...NO_TRANSPORT_INPUT, service: 'not_booked' });
    expect(sendProblems('transport', rental, 3).map((p) => p.field)).toEqual(['price_fils', 'price_unit']);
    const columns = listingColumns('transport', { ...rental, price_fils: 10000, price_unit: 'trip' });
    expect(columns).toMatchObject({
      price_fils: 10000,
      booking_timing: null,
      start_times: null,
      instant_confirm: false,
    });
  });

  it('from an app made before F7 (no answers sent) stays as before: priced, not booked', () => {
    const old = listing(null, { booking_timing: null, book_until_hours: null });
    expect(sendProblems('transport', old, 3).map((p) => p.field)).toEqual(['price_fils', 'price_unit']);
    expect(listingColumns('transport', old)).not.toHaveProperty('details');
  });
});

describe('a trip as visitors book it', () => {
  const answers = answersOf(oneWay);

  it('keeps its vehicle for the trip’s length (Q216)', () => {
    expect(keptMinutes(answers, '08:00', {})).toBe(360);
    const ret = answersOf({ ...oneWay, service: 'return' });
    expect(keptMinutes(ret, '08:00', { back_time: '16:00' })).toBe(8 * 60 + 180);
    // Before the visitor can have arrived: not possible.
    expect(keptMinutes(ret, '08:00', { back_time: '10:30' })).toBeNull();
    const hourly = answersOf({ ...oneWay, service: 'by_hour', area: 'Test area', min_hours: 2 });
    expect(keptMinutes(hourly, '09:00', { hours: 4 })).toBe(240);
    expect(keptMinutes(hourly, '09:00', {})).toBeNull();
    const day = answersOf({ ...oneWay, service: 'full_day', area: 'Test area', day_hours: 10 });
    expect(keptMinutes(day, '07:00', {})).toBe(600);
  });

  it('costs the whole vehicle, or its hours (Q159, Q217)', () => {
    expect(tripQuote(answers, vehicleOf(answers), null)).toEqual({
      lines: [{ kind: 'vehicle', count: 1, price_fils: 60000, amount_fils: 60000 }],
      total_fils: 60000,
    });
    const hourly = answersOf({ ...oneWay, service: 'by_hour', area: 'Test area', min_hours: 2 });
    expect(tripQuote(hourly, vehicleOf(hourly), 4)).toEqual({
      lines: [{ kind: 'hours', count: 240, price_fils: 60000, amount_fils: 240000 }],
      total_fils: 240000,
    });
    expect(tripQuote(hourly, vehicleOf(hourly), null)).toBeNull();
  });

  it('never books a vehicle twice, for any number of them', () => {
    const h = 3_600_000;
    // One minivan, out 07:00–13:00: a trip from 12:00 waits until 13:00; one at 13:00 fits.
    const out = [{ start: 7 * h, end: 13 * h }];
    expect(vehicleFree(1, out, 12 * h, 18 * h)).toBe(false);
    expect(vehicleFree(1, out, 13 * h, 19 * h)).toBe(true);
    // Two sedans: one out 07–09, then 10–12; a trip 08:30–10:30 takes the other one.
    const two = [
      { start: 7 * h, end: 9 * h },
      { start: 10 * h, end: 12 * h },
    ];
    expect(busiestWithin(two, 8.5 * h, 10.5 * h)).toBe(1);
    expect(vehicleFree(2, two, 8.5 * h, 10.5 * h)).toBe(true);
    expect(vehicleFree(2, [...two, { start: 8 * h, end: 11 * h }], 8.5 * h, 10.5 * h)).toBe(false);
    // Past midnight: a trip keeping it 22:00–04:00 blocks an early one the next day.
    expect(vehicleFree(1, [{ start: 22 * h, end: 28 * h }], 27 * h, 30 * h)).toBe(false);
  });

  it('says its ends in the direction booked, and its most passengers', () => {
    expect(tripEnds(answers, 'out')).toEqual({ from: 'Test airport', to: 'Test hotels' });
    expect(tripEnds(answers, 'back')).toEqual({ from: 'Test hotels', to: 'Test airport' });
    expect(mostSeats(answers)).toBe(7);
    expect(transportPrice(answers)).toEqual({ price_fils: 45000, price_unit: 'trip' });
  });

  it('asks only what the vehicle and the listing can give (Q214, Q217, Q218)', () => {
    const base: TripRequest = TripRequestSchema.parse({
      passengers: 5,
      bags: 4,
      child_seats: 1,
      pickup: 'Terminal 1',
      dropoff: 'Test hotel',
    });
    expect(tripProblems(answers, vehicleOf(answers), base)).toEqual([]);
    expect(tripProblems(answers, vehicleOf(answers, 0), base).map((p) => p.message)).toEqual([
      'too_many_passengers',
      'too_many_bags',
    ]);
    expect(tripProblems(answers, vehicleOf(answers), { ...base, child_seats: 3 }).map((p) => p.message)).toEqual([
      'too_many_child_seats',
    ]);
    expect(tripProblems(answers, vehicleOf(answers), { ...base, dropoff: null }).map((p) => p.field)).toEqual([
      'trip.dropoff',
    ]);
    expect(tripProblems(answers, vehicleOf(answers), { ...base, pickup: 'Call me: 0790000000' })[0]).toEqual({
      field: 'trip.pickup',
      message: 'contact_in_text',
    });
    const oneDirection = answersOf({ ...oneWay, both_ways: false });
    expect(tripProblems(oneDirection, vehicleOf(oneDirection), { ...base, direction: 'back' })[0]?.field).toBe(
      'trip.direction',
    );
    const hourly = answersOf({ ...oneWay, service: 'by_hour', area: 'Test area', min_hours: 3 });
    const fewHours = { ...base, hours: 2, dropoff: null };
    expect(tripProblems(hourly, vehicleOf(hourly), fewHours).map((p) => p.message)).toEqual(['hours_out_of_range']);
    const ret = answersOf({ ...oneWay, service: 'return' });
    expect(tripProblems(ret, vehicleOf(ret), base).map((p) => p.message)).toEqual(['time_required']);
  });

  it('keeps a flight number in capitals, and refuses anything else (Q219 B)', () => {
    const trip = { passengers: 1, pickup: 'Terminal 1' };
    expect(TripRequestSchema.parse({ ...trip, flight: ' rj  183 ' }).flight).toBe('RJ 183');
    expect(TripRequestSchema.parse({ ...trip, flight: '' }).flight).toBeNull();
    expect(TripRequestSchema.safeParse({ ...trip, flight: 'call me' }).success).toBe(false);
  });
});

describe('reviews of transport (Q122, Q213)', () => {
  const record = (service: string | null) => ({
    provider_id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
    type: 'transport',
    details: service === null ? null : { transport: { ...answersOf(oneWay), service } },
  });

  it('follow a checked-in booking when booked in the app, once per visitor otherwise', () => {
    expect(reviewRuleOf('amenities', record('one_way'))).toBe('booking');
    expect(reviewRuleOf('amenities', record('not_booked'))).toBe('once');
    expect(reviewRuleOf('amenities', record(null))).toBe('once');
  });
});

describe('a drive time as visitors see it (canvas, 2026-11-21)', () => {
  it('rounds to 5 minutes under an hour, else to the half hour', () => {
    expect(aboutDriveMinutes(180)).toBe(180);
    expect(aboutDriveMinutes(170)).toBe(180);
    expect(aboutDriveMinutes(100)).toBe(90);
    expect(aboutDriveMinutes(75)).toBe(90);
    expect(aboutDriveMinutes(59)).toBe(60);
    expect(aboutDriveMinutes(47)).toBe(45);
    expect(aboutDriveMinutes(2)).toBe(5);
  });
});
