import { describe, expect, it } from 'vitest';
import type { HoursInput } from './content.ts';
import type { Position } from './geo.ts';
import type { PackEdge, PackNode, PackRoute } from './pack.ts';
import { openNow, petraDay, petraTime, periodCovers, todayHours } from './hours.ts';
import { formatDistance, nextPointAfter, positionAt, segmentAt, walkOf } from './walk.ts';

const node = (id: string, type: string, location: Position): PackNode => ({
  id,
  type,
  name: null,
  notes: null,
  location,
  elevation_m: null,
  photo_media_id: null,
});
const edge = (id: string, from: string, to: string, coordinates: Position[]): PackEdge => ({
  id,
  from_node_id: from,
  to_node_id: to,
  geometry: { type: 'LineString', coordinates },
  length_m: null,
  ascent_m: null,
  descent_m: null,
  steps_count: null,
  difficulty: null,
  shade: null,
  stroller_ok: null,
  notes: null,
});

// Two test segments along a line of latitude; the second is stored backwards and walked in reverse.
const A: Position = [35.44, 30.32];
const B: Position = [35.441, 30.32];
const C: Position = [35.442, 30.32];
const route: PackRoute = {
  segments: [
    { edge_id: 'e1', direction: 'forward' },
    { edge_id: 'e2', direction: 'reverse' },
  ],
  edges: [edge('e1', 'a', 'b', [A, B]), edge('e2', 'c', 'b', [C, B])],
  nodes: [node('a', 'junction', A), node('b', 'viewpoint', B), node('c', 'water', C)],
};

describe('the Go test walk', () => {
  it('follows the segments in walking order, turning reversed ones around', () => {
    const walk = walkOf(route);
    expect(walk.line).toEqual([A, B, C]);
    expect(walk.points.map((p) => p.node.id)).toEqual(['a', 'b', 'c']);
    expect(walk.lengthM).toBeGreaterThan(190);
    expect(walk.lengthM).toBeLessThan(194);
    expect(segmentAt(walk, 10)?.edge.id).toBe('e1');
    expect(segmentAt(walk, walk.lengthM - 1)?.edge.id).toBe('e2');
    expect(nextPointAfter(walk, 0)?.node.type).toBe('viewpoint');
    expect(nextPointAfter(walk, 100)?.node.type).toBe('water');
    expect(positionAt(walk, walk.lengthM + 50)).toEqual(C);
  });

  it('writes distances short', () => {
    expect(formatDistance(87.4)).toBe('87 m');
    expect(formatDistance(1430)).toBe('1.4 km');
  });
});

describe("today's opening hours", () => {
  const hours: HoursInput = {
    periods: [
      {
        label: { en: 'Winter' },
        from: '11-01',
        to: '03-31',
        days: {
          mon: { open: '06:00', close: '16:00' },
          tue: 'closed',
          wed: null,
          thu: null,
          fri: null,
          sat: null,
          sun: null,
        },
      },
    ],
    note: null,
  };

  it("are taken in Petra's time zone, in the season that covers today", () => {
    // 22:30 UTC on Sunday 4 January is already Monday 5 January in Petra (UTC+3).
    expect(petraDay(new Date('2026-01-04T22:30:00Z'))).toEqual({ monthDay: '01-05', day: 'mon' });
    expect(todayHours(hours, new Date('2026-01-04T22:30:00Z'))).toMatchObject({ state: 'open', open: '06:00' });
    expect(todayHours(hours, new Date('2026-01-06T09:00:00Z'))).toMatchObject({ state: 'closed' });
    expect(todayHours(hours, new Date('2026-01-07T09:00:00Z'))).toMatchObject({ state: 'unknown' });
    // Summer is not covered by the winter period.
    expect(todayHours(hours, new Date('2026-07-06T09:00:00Z'))).toEqual({ state: 'none' });
    expect(todayHours(null, new Date())).toEqual({ state: 'none' });
  });

  it('cover a season across the new year', () => {
    const period = hours.periods[0] as HoursInput['periods'][number];
    expect(periodCovers(period, '12-15')).toBe(true);
    expect(periodCovers(period, '02-10')).toBe(true);
    expect(periodCovers(period, '06-10')).toBe(false);
  });

  it('say whether it is open now, until when, or when it opens (Petra time)', () => {
    // Monday 5 January 2026, open 06:00–16:00. Petra is UTC+3.
    expect(petraTime(new Date('2026-01-05T07:05:00Z'))).toBe('10:05');
    expect(openNow(hours, new Date('2026-01-05T02:00:00Z'))).toEqual({ state: 'opens_later', opens: '06:00' });
    expect(openNow(hours, new Date('2026-01-05T03:00:00Z'))).toEqual({ state: 'open', closes: '16:00' });
    expect(openNow(hours, new Date('2026-01-05T12:59:00Z'))).toEqual({ state: 'open', closes: '16:00' });
    expect(openNow(hours, new Date('2026-01-05T13:00:00Z'))).toEqual({ state: 'closed_now' });
    expect(openNow(hours, new Date('2026-01-06T09:00:00Z'))).toEqual({ state: 'closed_today' });
    expect(openNow(hours, new Date('2026-01-07T09:00:00Z'))).toEqual({ state: 'unknown' });
    expect(openNow(hours, new Date('2026-07-06T09:00:00Z'))).toEqual({ state: 'none' });
    expect(openNow(null, new Date())).toEqual({ state: 'none' });
  });

  it('run past midnight when they close at or before they open', () => {
    const evenings: HoursInput = {
      periods: [
        {
          label: null,
          from: null,
          to: null,
          days: {
            mon: null,
            tue: null,
            wed: null,
            thu: null,
            fri: { open: '18:00', close: '02:00' },
            sat: null,
            sun: null,
          },
        },
      ],
      note: null,
    };
    // Friday 9 January 2026, 20:00 and 17:00 in Petra; then Saturday 01:00 and 03:00.
    expect(openNow(evenings, new Date('2026-01-09T17:00:00Z'))).toEqual({ state: 'open', closes: '02:00' });
    expect(openNow(evenings, new Date('2026-01-09T14:00:00Z'))).toEqual({ state: 'opens_later', opens: '18:00' });
    expect(openNow(evenings, new Date('2026-01-09T22:00:00Z'))).toEqual({ state: 'open', closes: '02:00' });
    expect(openNow(evenings, new Date('2026-01-10T00:00:00Z'))).toEqual({ state: 'unknown' });
  });
});
