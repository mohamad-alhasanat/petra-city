import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import type { BookingView, PlanRecord } from '@petra-city/shared';
import { ownBookingsFor } from './own.ts';
import { lengthWords, legWords, normalTime, timeRange, whyWords } from './words.ts';

/** The key and its values, so a test sees which words were asked for. */
const t = ((key: string, values?: Record<string, unknown>) =>
  values ? `${key} ${JSON.stringify(values)}` : key) as unknown as TFunction;

describe('typed times', () => {
  it('tidies what a visitor types', () => {
    expect(normalTime('8')).toBe('08:00');
    expect(normalTime('830')).toBe('08:30');
    expect(normalTime('8:30')).toBe('08:30');
    expect(normalTime('08.30')).toBe('08:30');
    expect(normalTime(' 17:05 ')).toBe('17:05');
  });

  it('refuses what is not a time of day', () => {
    expect(normalTime('')).toBeNull();
    expect(normalTime('24:00')).toBeNull();
    expect(normalTime('8:75')).toBeNull();
    expect(normalTime('soon')).toBeNull();
  });
});

describe('a plan in words', () => {
  it('says lengths as on the canvas', () => {
    expect(lengthWords(45, t)).toBe('plan.min {"m":45}');
    expect(lengthWords(180, t)).toBe('plan.hours {"h":3}');
    expect(lengthWords(65, t)).toBe('plan.hoursMinutes {"h":1,"m":"05"}');
  });

  it('keeps an open-ended event to its start', () => {
    expect(timeRange({ start: 8 * 60 + 30, end: 11 * 60 + 30, open_end: false })).toBe('08:30–11:30');
    expect(timeRange({ start: 21 * 60, end: 21 * 60, open_end: true })).toBe('21:00');
  });

  it('gives a walk its minutes, distance and climb, and leaves out a climb under 5 m', () => {
    const leg = { minutes: 15, length_m: 1000, ascent_m: 10, unchecked_m: 0 };
    expect(legWords(leg, t)).toBe('plan.about {"time":"plan.min {\\"m\\":15}"} · 1.0 km · plan.up {"m":10}');
    expect(legWords({ ...leg, ascent_m: 2 }, t)).toBe('plan.about {"time":"plan.min {\\"m\\":15}"} · 1.0 km');
    expect(legWords({ ...leg, ascent_m: null }, t)).toBe('plan.about {"time":"plan.min {\\"m\\":15}"} · 1.0 km');
  });

  it('says why a change does not fit, with its times', () => {
    const item = { id: 'x', kind: 'stop' as const, name: 'Royal Tombs', meal: null };
    expect(whyWords({ kind: 'late', item, ready: 18 * 60 + 45, latest: 18 * 60 }, t)).toBe(
      'plan.why.late {"name":"Royal Tombs","ready":"18:45","latest":"18:00"}',
    );
    expect(whyWords({ kind: 'closed' }, t)).toBe('plan.why.closed');
  });
});

describe("the visitor's own bookings in a plan (Q297)", () => {
  const listing: PlanRecord = { id: 'act1', duration_min: 90, version_name: null, versions: null };
  const booking = (over: Partial<BookingView>): BookingView =>
    ({
      id: 'b1',
      code: 'PC-ABC123',
      status: 'confirmed',
      listing_id: 'act1',
      listing_name: 'Sample cooking class',
      version_name: null,
      day: '2026-12-13',
      start_time: '10:00',
      lng: 35.44,
      lat: 30.33,
      stay: null,
      ...over,
    }) as unknown as BookingView;
  const choices = { start: '2026-12-12', days: 3 };

  it('keeps a live booking on a plan day as a fixed stop, ending after its length', () => {
    expect(ownBookingsFor([booking({})], { activities: [listing] }, choices)).toEqual([
      {
        code: 'PC-ABC123',
        name: 'Sample cooking class',
        ref: { type: 'activities', id: 'act1' },
        date: '2026-12-13',
        start: '10:00',
        end: '11:30',
        at: [35.44, 30.33],
      },
    ]);
  });

  it('leaves out cancelled bookings, stays and other days', () => {
    const list = [
      booking({ status: 'cancelled' }),
      booking({ day: '2026-12-20' }),
      booking({ stay: {} as BookingView['stay'] }),
    ];
    expect(ownBookingsFor(list, { activities: [listing] }, choices)).toEqual([]);
    expect(ownBookingsFor(null, { activities: [listing] }, choices)).toEqual([]);
  });

  it('keeps only the start when its length is not known', () => {
    const [own] = ownBookingsFor([booking({ listing_id: null })], { activities: [] }, choices);
    expect(own).toMatchObject({ ref: null, start: '10:00', end: null });
  });
});
