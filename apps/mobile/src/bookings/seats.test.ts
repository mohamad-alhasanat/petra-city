import { describe, expect, it } from 'vitest';
import type { DepartureView } from '@petra-city/shared';
import { bagCapReason, fitSeats, freeSeats, packDeparturesOf, seatBagCaps, seatIcons, seatRule } from './seats';

// Seats on a driver's shared departure, as visitors book them (Stage H3, design board 17). Test values only: a
// departure on Thursday 5 November 2026 at 09:00 in Petra (06:00 UTC), decided 24 hours before, on a car of 7 seats
// with 4 large suitcases and 2 small bags (1 large + 1 small a seat), 2 seats and 2 large suitcases booked.
const departure = (patch: Partial<DepartureView> = {}): DepartureView => ({
  id: 'dtest1',
  route_id: 'rtest1',
  day: '2026-11-05',
  start_time: '09:00',
  starts_at: '2026-11-05T06:00:00.000Z',
  ends_at: '2026-11-05T12:00:00.000Z',
  min_passengers: 3,
  decide_hours: 24,
  decides_at: '2026-11-04T06:00:00.000Z',
  status: 'scheduled',
  cancelled_by: null,
  seats: 7,
  booked: 2,
  paid: 2,
  large_booked: 2,
  small_booked: 0,
  large_left: 2,
  small_left: 2,
  allowance: { large: 1, small: 1 },
  ...patch,
});

describe('seats on a shared departure (Stage H3, design board 17)', () => {
  it('draws the seats booked, the party’s own and those free, never more than the car’s', () => {
    expect(freeSeats(departure())).toBe(5);
    expect(seatIcons(departure({ seats: 4 }), 1)).toEqual(['booked', 'booked', 'mine', 'free']);
    expect(seatIcons(departure({ seats: 4 }), 5)).toEqual(['booked', 'booked', 'mine', 'mine']);
    expect(freeSeats(departure({ seats: 4, booked: 6 }))).toBe(0);
  });

  it('keeps the party within the seats left, with at least one passenger', () => {
    expect(fitSeats(departure(), 3, 1)).toEqual({ passengers: 3, luggageSeats: 1 });
    expect(fitSeats(departure(), 6, 1)).toEqual({ passengers: 5, luggageSeats: 0 });
    expect(fitSeats(departure(), 4, 3)).toEqual({ passengers: 4, luggageSeats: 1 });
    expect(fitSeats(departure({ booked: 7 }), 2, 0)).toEqual({ passengers: 1, luggageSeats: 0 });
  });

  it('lets each seat bring its share of the bags while the departure has them, and says why not (Q325 A)', () => {
    expect(seatBagCaps(departure(), 1)).toEqual({ large: 1, small: 1 });
    expect(seatBagCaps(departure(), 3)).toEqual({ large: 2, small: 2 });
    expect(bagCapReason(departure(), 'large', 1)).toEqual({ kind: 'allowance', cap: 1, extraSeat: true });
    expect(bagCapReason(departure(), 'large', 3)).toEqual({ kind: 'only_left', left: 2 });
    expect(bagCapReason(departure({ large_left: 0 }), 'large', 1)).toEqual({ kind: 'none_left' });
    // No seat is free for a seat for luggage.
    expect(bagCapReason(departure({ booked: 6 }), 'small', 1)).toEqual({ kind: 'allowance', cap: 1, extraSeat: false });
  });

  it('says whether it runs, runs with the party’s seats, or needs more by its deadline (Q312 A)', () => {
    expect(seatRule(departure({ booked: 3 }), 1)).toEqual({ kind: 'runs', min: 3 });
    expect(seatRule(departure({ status: 'runs', booked: 1 }), 1)).toEqual({ kind: 'runs', min: 3 });
    expect(seatRule(departure(), 1)).toEqual({ kind: 'reaches', min: 3 });
    expect(seatRule(departure({ booked: 0 }), 2)).toEqual({
      kind: 'needs',
      min: 3,
      count: 2,
      deadline: '2026-11-04T06:00:00.000Z',
    });
  });

  it('lists a route’s departures in the content pack that take seats now, soonest first', () => {
    const at = new Date('2026-11-03T10:00:00.000Z');
    const sooner = departure({ id: 'a' });
    const later = departure({
      id: 'b',
      day: '2026-11-06',
      starts_at: '2026-11-06T06:00:00.000Z',
      decides_at: '2026-11-05T06:00:00.000Z',
    });
    // Its deadline has passed without its passengers; and one on another route.
    const decided = departure({ id: 'c', decides_at: '2026-11-03T09:00:00.000Z' });
    const other = departure({ id: 'd', route_id: 'rtest2' });
    const record = { id: 'ltest1', departures: [later, sooner, decided, other] };
    expect(packDeparturesOf(record, 'rtest1', at).map((d) => d.id)).toEqual(['a', 'b']);
    expect(packDeparturesOf(null, 'rtest1', at)).toEqual([]);
  });
});
