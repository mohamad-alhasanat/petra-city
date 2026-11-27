import { describe, expect, it } from 'vitest';
import { checkInOutcome, freeUntilOf, visitorRefundFor } from '../bookings.ts';
import type { Room, StayAnswers } from '../model.ts';
import { reviewRuleOf } from '../reviews.ts';
import { seasonProblem } from './stay.ts';
import {
  StayRequestSchema,
  StaySearchQuerySchema,
  agesWelcome,
  checkInClosesAt,
  checkOutOf,
  nightGroups,
  nightPrice,
  nightsBetween,
  roomStayFils,
  stayBookableUntil,
  stayCancellationOf,
  stayFitProblem,
  stayFreeUntil,
  stayNights,
  stayQuote,
  stayReplyBy,
  stayStartsAt,
  stayTakesBookings,
  suggestMix,
} from './stayBooking.ts';

// Test values only: no real place, room or price.
const room = (extra: Partial<Room> = {}): Room => ({
  id: 'doubleroom',
  name: { en: 'Test double room' },
  count: 3,
  whole_place: false,
  bedrooms: null,
  beds: null,
  sleeps: 2,
  max_adults: 2,
  size_m2: null,
  features: null,
  breakfast: null,
  extra_beds: 0,
  extra_bed_fils: null,
  cribs: false,
  photos: null,
  price_fils: 48000,
  min_nights: null,
  seasons: null,
  ...extra,
});
const family = room({
  id: 'familyroom',
  name: { en: 'Test family apartment' },
  count: 1,
  whole_place: true,
  bedrooms: 2,
  sleeps: 5,
  max_adults: 4,
  price_fils: 95000,
});
const answers = (extra: Partial<StayAnswers> = {}): StayAnswers => ({
  check_in_from: '14:00',
  check_in_until: '22:00',
  check_out_until: '11:00',
  facilities: null,
  children: null,
  children_from_age: null,
  pets: null,
  smoking: null,
  parties: null,
  quiet_from: null,
  quiet_until: null,
  rooms: [room(), family],
  ...extra,
});

describe('a stay’s nights (Stage F9)', () => {
  it('runs from check-in, up to 30 nights (Q237)', () => {
    expect(stayNights('2026-12-15', 2)).toEqual(['2026-12-15', '2026-12-16']);
    expect(checkOutOf('2026-12-31', 2)).toBe('2027-01-02');
    expect(nightsBetween('2026-12-31', '2027-01-02')).toBe(2);
    expect(nightsBetween('2026-12-15', '2026-12-15')).toBeNull();
    expect(nightsBetween('2026-12-15', '2027-01-15')).toBeNull();
  });

  it('prices each night at its date range’s price, else the usual one (Q233)', () => {
    const r = room({ seasons: [{ from: '2026-12-20', to: '2027-01-05', price_fils: 60000 }] });
    expect(nightPrice(r, '2026-12-19')).toBe(48000);
    expect(nightPrice(r, '2026-12-20')).toBe(60000);
    expect(nightPrice(r, '2027-01-05')).toBe(60000);
    expect(nightPrice(r, '2027-01-06')).toBe(48000);
    const nights = stayNights('2026-12-19', 3);
    expect(nightGroups(r, nights)).toEqual([
      { price_fils: 48000, nights: 1 },
      { price_fils: 60000, nights: 2 },
    ]);
    expect(roomStayFils(r, nights)).toBe(168000);
    expect(nightGroups(room({ price_fils: null }), nights)).toBeNull();
  });

  it('refuses date ranges that end before they start or overlap', () => {
    expect(seasonProblem([{ from: '2026-12-20', to: '2027-01-05', price_fils: 1 }])).toBeNull();
    expect(seasonProblem([{ from: '2026-12-20', to: '2026-12-19', price_fils: 1 }])).toEqual({
      index: 0,
      message: 'ends_before_start',
    });
    expect(
      seasonProblem([
        { from: '2026-12-20', to: '2027-01-05', price_fils: 1 },
        { from: '2027-01-01', to: '2027-01-10', price_fils: 2 },
      ]),
    ).toEqual({ index: 1, message: 'dates_overlap' });
  });
});

describe('who a stay takes (Q221, Q222, Q232)', () => {
  it('checks each child’s age against the place’s rule', () => {
    expect(agesWelcome(answers(), [3])).toBe(true);
    expect(agesWelcome(answers({ children: 'from_age', children_from_age: 6 }), [6, 9])).toBe(true);
    expect(agesWelcome(answers({ children: 'from_age', children_from_age: 6 }), [4])).toBe(false);
    expect(agesWelcome(answers({ children: 'adults_only' }), [])).toBe(true);
    expect(agesWelcome(answers({ children: 'adults_only' }), [10])).toBe(false);
  });

  it('fits adults, everyone else, extra beds and babies in cribs into the rooms taken', () => {
    const two = { adults: 2, ages: [6] };
    expect(stayFitProblem([{ room: room(), count: 1, extraBeds: 0 }], two)).toBe('beds_too_few');
    expect(stayFitProblem([{ room: family, count: 1, extraBeds: 0 }], two)).toBeNull();
    expect(stayFitProblem([{ room: family, count: 1, extraBeds: 0 }], { adults: 5, ages: [] })).toBe('adults_too_many');
    const withBed = room({ extra_beds: 1, extra_bed_fils: 10000 });
    expect(stayFitProblem([{ room: withBed, count: 1, extraBeds: 1 }], two)).toBeNull();
    expect(stayFitProblem([{ room: withBed, count: 1, extraBeds: 2 }], two)).toBe('extra_beds_too_many');
    // A baby under 2 sleeps in a free crib where the room has cribs, else counts like everyone.
    expect(
      stayFitProblem([{ room: room({ cribs: true }), count: 1, extraBeds: 0 }], { adults: 2, ages: [1] }),
    ).toBeNull();
    expect(stayFitProblem([{ room: room(), count: 1, extraBeds: 0 }], { adults: 2, ages: [1] })).toBe('beds_too_few');
  });

  it('suggests the cheapest rooms that hold the party, exactly as many as asked (Q231)', () => {
    const nights = stayNights('2026-12-15', 2);
    const option = (r: Room, left: number) => ({
      room: r,
      left,
      stayFils: roomStayFils(r, nights) as number,
      extraBedFils: r.extra_bed_fils === null ? null : r.extra_bed_fils * nights.length,
    });
    const party = { adults: 2, ages: [6] };
    expect(suggestMix([option(room(), 3), option(family, 1)], party, 1)).toEqual({
      picks: [{ room_id: 'familyroom', count: 1, extra_beds: 0 }],
      total_fils: 190000,
    });
    // A double room with an extra bed is cheaper than the family apartment.
    const withBed = room({ extra_beds: 1, extra_bed_fils: 10000 });
    expect(suggestMix([option(withBed, 3), option(family, 1)], party, 1)).toEqual({
      picks: [{ room_id: 'doubleroom', count: 1, extra_beds: 1 }],
      total_fils: 116000,
    });
    expect(suggestMix([option(room(), 3), option(family, 1)], party, 2)?.picks).toEqual([
      { room_id: 'doubleroom', count: 2, extra_beds: 0 },
    ]);
    expect(suggestMix([option(room(), 3), option(family, 0)], { adults: 6, ages: [] }, 1)).toBeNull();
  });
});

describe('a stay’s times (Q106, Q107, Q156)', () => {
  it('starts at check-in from, closes at check-in until (else midnight)', () => {
    expect(stayStartsAt('2026-12-15', answers()).toISOString()).toBe('2026-12-15T11:00:00.000Z');
    expect(checkInClosesAt('2026-12-15', answers()).toISOString()).toBe('2026-12-15T19:00:00.000Z');
    expect(checkInClosesAt('2026-12-15', answers({ check_in_until: null })).toISOString()).toBe(
      '2026-12-15T21:00:00.000Z',
    );
  });

  it('takes bookings until check-in closes, or 6, 24 or 48 hours before check-in', () => {
    expect(stayBookableUntil('2026-12-15', answers(), 0).toISOString()).toBe('2026-12-15T19:00:00.000Z');
    expect(stayBookableUntil('2026-12-15', answers(), 6).toISOString()).toBe('2026-12-15T05:00:00.000Z');
    expect(stayBookableUntil('2026-12-15', answers(), 48).toISOString()).toBe('2026-12-13T11:00:00.000Z');
  });

  it('is answered within 24 hours and before check-in closes', () => {
    expect(stayReplyBy(new Date('2026-12-10T10:00:00Z'), '2026-12-15', answers()).toISOString()).toBe(
      '2026-12-11T10:00:00.000Z',
    );
    expect(stayReplyBy(new Date('2026-12-15T10:00:00Z'), '2026-12-15', answers()).toISOString()).toBe(
      '2026-12-15T19:00:00.000Z',
    );
  });

  it('is free to cancel until 1, 3, 7 or 14 days before check-in, else nothing back', () => {
    expect(stayFreeUntil('free_3d', '2026-12-15', answers())?.toISOString()).toBe('2026-12-12T11:00:00.000Z');
    expect(stayFreeUntil('non_refundable', '2026-12-15', answers())).toBeNull();
    const start = stayStartsAt('2026-12-15', answers());
    expect(freeUntilOf('free_7d', start)?.toISOString()).toBe('2026-12-08T11:00:00.000Z');
    expect(visitorRefundFor('free_3d', start, new Date('2026-12-12T10:59:00Z'))).toBe('full');
    expect(visitorRefundFor('free_3d', start, new Date('2026-12-12T11:01:00Z'))).toBe('none');
    // A tour's rule is unchanged: 24 hours before.
    expect(freeUntilOf('free_24h', start)?.toISOString()).toBe('2026-12-14T11:00:00.000Z');
  });

  it('is checked in on any day of the stay', () => {
    const b = { status: 'confirmed' as const, day: '2026-12-15', stay: { check_out: '2026-12-17' } };
    expect(checkInOutcome(b, new Date('2026-12-16T09:00:00Z'))).toBe('checked_in');
    expect(checkInOutcome(b, new Date('2026-12-18T09:00:00Z'))).toBe('not_today');
    expect(checkInOutcome({ ...b, stay: null }, new Date('2026-12-16T09:00:00Z'))).toBe('not_today');
  });
});

describe('a stay booked (Stage F9)', () => {
  it('lists each room type’s nights at each price, then its extra beds', () => {
    const nights = stayNights('2026-12-19', 2);
    const r = room({
      extra_beds: 1,
      extra_bed_fils: 10000,
      seasons: [{ from: '2026-12-20', to: '2026-12-31', price_fils: 60000 }],
    });
    expect(stayQuote([{ room: r, count: 2, extraBeds: 1 }], nights)).toEqual({
      lines: [
        {
          kind: 'room',
          count: 2,
          price_fils: 48000,
          amount_fils: 96000,
          label: 'Test double room',
          rooms: 2,
          nights: 1,
        },
        {
          kind: 'room',
          count: 2,
          price_fils: 60000,
          amount_fils: 120000,
          label: 'Test double room',
          rooms: 2,
          nights: 1,
        },
        {
          kind: 'extra_bed',
          count: 2,
          price_fils: 10000,
          amount_fils: 20000,
          label: 'Test double room',
          rooms: 1,
          nights: 2,
        },
      ],
      total_fils: 236000,
    });
    expect(stayQuote([{ room: room({ extra_beds: 1 }), count: 1, extraBeds: 1 }], nights)).toBeNull();
  });

  it('is asked with up to 5 rooms, each room type once', () => {
    const ok = StayRequestSchema.parse({ check_out: '2026-12-17', rooms: [{ room_id: 'familyroom', count: 1 }] });
    expect(ok).toMatchObject({ children_ages: [], arrival: null, rooms: [{ extra_beds: 0 }] });
    const many = StayRequestSchema.safeParse({
      check_out: '2026-12-17',
      rooms: [
        { room_id: 'doubleroom', count: 3 },
        { room_id: 'familyroom', count: 3 },
      ],
    });
    expect(many.success).toBe(false);
    const twice = StayRequestSchema.safeParse({
      check_out: '2026-12-17',
      rooms: [
        { room_id: 'doubleroom', count: 1 },
        { room_id: 'doubleroom', count: 1 },
      ],
    });
    expect(twice.success).toBe(false);
  });

  it('reads the search bar as the app sends it', () => {
    expect(
      StaySearchQuerySchema.parse({ check_in: '2026-12-15', nights: '2', rooms: '1', adults: '2', ages: '6,9' }),
    ).toEqual({ check_in: '2026-12-15', nights: 2, rooms: 1, adults: 2, ages: [6, 9] });
    expect(
      StaySearchQuerySchema.parse({ check_in: '2026-12-15', nights: '1', rooms: '1', adults: '1', ages: '' }).ages,
    ).toEqual([]);
    expect(
      StaySearchQuerySchema.safeParse({ check_in: '2026-12-15', nights: '31', rooms: '1', adults: '1' }).success,
    ).toBe(false);
  });

  it('takes bookings with its times and a ready room type; reviews then need a stay', () => {
    expect(stayTakesBookings(answers())).toBe(true);
    expect(stayTakesBookings(answers({ rooms: null }))).toBe(false);
    expect(stayTakesBookings(answers({ check_out_until: null }))).toBe(false);
    expect(stayCancellationOf({ cancellation: 'free_7d' })).toBe('free_7d');
    expect(stayCancellationOf({ cancellation: 'never' })).toBe('free_24h');
    const record = (stay: StayAnswers) => ({
      provider_id: '01HX0000000000000000000001',
      category: 'accommodation',
      details: { stay },
    });
    expect(reviewRuleOf('places', record(answers()))).toBe('booking');
    expect(reviewRuleOf('places', record(answers({ rooms: null })))).toBe('once');
  });
});
