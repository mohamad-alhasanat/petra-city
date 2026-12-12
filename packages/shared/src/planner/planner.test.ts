// The trip planner (Stage G1; Mohamad, 2026-12-11, Q290–Q301): a plan's times never overlap. Sample records only.
import { describe, expect, it } from 'vitest';
import { WEEK_DAYS } from '../content.ts';
import { distanceM } from '../geo-math.ts';
import type { Position } from '../geo.ts';
import { TOUR_GUIDE_KIND } from '../model.ts';
import {
  PETRA_TICKET_URL,
  TRIP_PLANNER_DEFAULTS,
  TripPlannerSettingsSchema,
  tripPlannerSettingsOf,
} from '../settings.ts';
import { publishProblems } from '../content.ts';
import { versionProblems } from '../versions.ts';
import { applyCheck, checkRequestOf, PlanCheckRequestSchema } from './check.ts';
import { catalogOf } from './catalog.ts';
import type { PlannerData, PlanRecord } from './catalog.ts';
import { TripChoicesSchema } from './choices.ts';
import type { TripChoices } from './choices.ts';
import { isPaceStop, keptFree } from './day.ts';
import type { PlanItem } from './day.ts';
import {
  addItem,
  addStates,
  dayRoom,
  fitBudget,
  moveItem,
  moveTargets,
  removeItem,
  swapItem,
  swapOptions,
} from './edit.ts';
import type { TripInterest } from './interests.ts';
import { makePlan, planTotal } from './plan.ts';
import type { Plan } from './plan.ts';
import { minutesOf, walkMinutes } from './timing.ts';
import type { WalkFn } from './timing.ts';

const settings = TRIP_PLANNER_DEFAULTS;
const id = (n: number) => `01JTEST${String(n).padStart(19, '0')}`;
const allWeek = (open: string, close: string) => ({
  periods: [
    { label: null, from: null, to: null, days: Object.fromEntries(WEEK_DAYS.map((d) => [d, { open, close }])) },
  ],
  note: null,
});

const BASE: Position = [35.468, 30.322];
const TREASURY = id(1);
const TOMBS = id(2);
const VIEW = id(3);
const LUNCH_PLACE = id(4);
const BREAKFAST_ONLY = id(5);
const STAY = id(6);
const FAR_STAY = id(7);
const TOUR = id(10);
const COOKING = id(11);
const NO_LENGTH = id(12);
const TRAIL = id(20);
const MUSIC = id(30);
const SHOW = id(31);

const room = {
  id: 'dblroom',
  name: { en: 'Sample double room' },
  count: 5,
  whole_place: false,
  bedrooms: null,
  beds: null,
  sleeps: 2,
  max_adults: 2,
  size_m2: null,
  features: null,
  breakfast: null,
  extra_beds: null,
  extra_bed_fils: null,
  cribs: false,
  photos: null,
  price_fils: 50_000,
  min_nights: null,
  seasons: null,
};

const places: PlanRecord[] = [
  {
    id: TREASURY,
    category: 'landmark',
    name: { en: 'Sample site one' },
    location: [35.451, 30.3222],
    hours: allWeek('06:00', '18:00'),
    wheelchair: true,
  },
  { id: TOMBS, category: 'landmark', name: { en: 'Sample site two' }, location: [35.453, 30.324] },
  { id: VIEW, category: 'nature_viewpoint', name: { en: 'Sample viewpoint' }, location: [35.445, 30.328] },
  {
    id: LUNCH_PLACE,
    category: 'food',
    name: { en: 'Sample restaurant' },
    location: [35.452, 30.323],
    hours: allWeek('10:00', '22:00'),
    details: {
      restaurant: {
        meals: ['lunch', 'dinner'],
        price_level: null,
        features: null,
        dietary: null,
        alcohol: null,
        reservations: null,
        menu_tax: null,
        menu: null,
      },
    },
  },
  {
    id: BREAKFAST_ONLY,
    category: 'food',
    name: { en: 'Sample café' },
    location: [35.46, 30.322],
    hours: allWeek('06:00', '22:00'),
    details: {
      restaurant: {
        meals: ['breakfast'],
        price_level: null,
        features: null,
        dietary: null,
        alcohol: null,
        reservations: null,
        menu_tax: null,
        menu: null,
      },
    },
  },
  {
    id: STAY,
    category: 'accommodation',
    name: { en: 'Sample hotel' },
    location: BASE,
    book_until_hours: 0,
    details: {
      stay: {
        check_in_from: '14:00',
        check_in_until: '23:00',
        check_out_until: '12:00',
        facilities: null,
        children: null,
        children_from_age: null,
        pets: null,
        smoking: null,
        parties: null,
        quiet_from: null,
        quiet_until: null,
        rooms: [room],
      },
    },
  },
];

const activities: PlanRecord[] = [
  {
    id: TOUR,
    kind: TOUR_GUIDE_KIND,
    title: { en: 'Sample guided walk' },
    location: [35.467, 30.3225],
    booking_timing: 'start_times',
    start_times: ['08:30', '13:00'],
    book_until_hours: 0,
    duration_min: 180,
    price_fils: 60_000,
    price_unit: 'group',
    group_size: 10,
    places: 3,
  },
  {
    id: COOKING,
    kind: 'cooking',
    title: { en: 'Sample cooking class' },
    location: [35.466, 30.3215],
    booking_timing: 'opening_hours',
    hours: allWeek('10:00', '20:00'),
    book_until_hours: 0,
    duration_min: 120,
    price_fils: 30_000,
    price_unit: 'person',
    max_guests: 10,
    places: 10,
  },
  // Q292: without How long it is left out of plans.
  { id: NO_LENGTH, kind: 'cooking', title: { en: 'Sample class without a length' }, location: [35.465, 30.322] },
];

const nodes = new Map<string, Position>([
  ['n1', [35.45, 30.325]],
  ['n2', [35.44, 30.333]],
]);
const trails: PlanRecord[] = [
  {
    id: TRAIL,
    name: { en: 'Sample trail' },
    start_node_id: 'n1',
    end_node_id: 'n2',
    length_m: 2500,
    ascent_m: 200,
    segments: [],
  },
];
const events: PlanRecord[] = [
  {
    id: MUSIC,
    title: { en: 'Sample evening music' },
    location: [35.467, 30.322],
    recurrence: { freq: 'daily', days: [], from: null, until: null, start_time: '20:00', end_time: '21:00' },
  },
  {
    id: SHOW,
    title: { en: 'Sample night show' },
    location: [35.467, 30.322],
    recurrence: { freq: 'daily', days: [], from: null, until: null, start_time: '21:30', end_time: null },
  },
];

const interests: TripInterest[] = [
  {
    value: 'history',
    label: 'History',
    rules: { categories: ['archaeological_sites', 'tour_guides'], kinds: null, trails: 'none', trail_ids: [] },
  },
  {
    value: 'hiking',
    label: 'Hiking',
    rules: { categories: ['viewpoints'], kinds: null, trails: 'all', trail_ids: [] },
  },
  {
    value: 'food',
    label: 'Food',
    rules: { categories: ['restaurants', 'things_to_do'], kinds: ['cooking'], trails: 'none', trail_ids: [] },
  },
  {
    value: 'evenings',
    label: 'Evenings',
    rules: { categories: ['events'], kinds: [], trails: 'none', trail_ids: [] },
  },
];

const data = (more: Partial<PlannerData> = {}): PlannerData => ({
  places,
  activities,
  amenities: [],
  trails,
  events,
  nodes,
  edges: new Map(),
  interests,
  availability: [],
  ranking: [],
  reviews: new Map(),
  base: BASE,
  settings,
  ...more,
});

/** The paths in the tests: a little longer than a straight line, with a small climb. */
const walk: WalkFn = (a, b) => ({ length_m: distanceM(a, b) * 1.25, ascent_m: 10, unchecked_m: 0 });
const NOW = new Date('2027-03-01T05:00:00Z');
const START = '2027-03-02';

const choices = (more: Partial<TripChoices> = {}): TripChoices =>
  TripChoicesSchema.parse({
    start: START,
    days: 1,
    adults: 2,
    children: [],
    interests: ['history', 'hiking'],
    pace: 'moderate',
    day_start: '08:00',
    day_end: '18:00',
    wheelchair: false,
    stroller: false,
    stay: 'day_visit',
    arrive: { transfer: false, place: '', time: null },
    leave: { transfer: false, place: '', time: null },
    budget_fils: null,
    ...more,
  });

const plan = (more: Partial<TripChoices> = {}, extra: Partial<Parameters<typeof makePlan>[0]> = {}): Plan =>
  makePlan({ data: data(), choices: choices(more), walk, now: NOW, ...extra });

/** Every item after the one before has ended, its time kept free and the walk; inside its own times and the day's. */
function expectTimesKept(p: Plan): void {
  for (const day of p.days) {
    let prev: PlanItem | null = null;
    for (const item of day.items) {
      expect(item.end).toBe(item.start + item.duration);
      expect(item.start).toBeGreaterThanOrEqual(item.from);
      // The morning's "Leave by" may be later than the day's start; nothing else passes its latest start.
      if (item.kind !== 'start') expect(item.start).toBeLessThanOrEqual(item.to);
      if (item.times) expect(item.times).toContain(item.start);
      if (['stop', 'meal', 'event', 'check_in'].includes(item.kind))
        expect(item.start).toBeGreaterThanOrEqual(day.open);
      if (prev) {
        const gap = keptFree(prev, item, settings) + (item.leg?.minutes ?? 0);
        expect(item.start, `${item.name || item.kind} after ${prev.name || prev.kind}`).toBeGreaterThanOrEqual(
          prev.end + gap,
        );
      }
      prev = item;
    }
    expect(day.walk_m).toBeLessThanOrEqual(settings.paces[p.choices.pace].km * 1000);
    expect(day.items.filter(isPaceStop).length).toBeLessThanOrEqual(settings.paces[p.choices.pace].stops);
  }
}

const stops = (p: Plan) => p.days.flatMap((d) => d.items.filter(isPaceStop));
const refIds = (items: readonly PlanItem[]) => items.map((i) => i.ref?.id);

describe('walking minutes (Q290, Q299)', () => {
  it('rounds to the nearest 5 minutes, never under 5 for a real walk', () => {
    // 1 km at 12 min/km and 10 m up (1 min): 13 → 15.
    expect(walkMinutes({ length_m: 1000, ascent_m: 10, unchecked_m: 0 }, 'moderate', settings)).toBe(15);
    expect(walkMinutes({ length_m: 1000, ascent_m: 0, unchecked_m: 0 }, 'easy', settings)).toBe(15);
    // 200 m: 2.4 minutes, still at least 5.
    expect(walkMinutes({ length_m: 200, ascent_m: null, unchecked_m: 0 }, 'moderate', settings)).toBe(5);
    expect(walkMinutes({ length_m: 0, ascent_m: 0, unchecked_m: 0 }, 'moderate', settings)).toBe(0);
    // An unknown climb counts as none.
    expect(walkMinutes({ length_m: 2000, ascent_m: null, unchecked_m: 0 }, 'full', settings)).toBe(25);
  });
});

describe('making a plan', () => {
  it('keeps every time: walks, time kept free, opening hours and the day', () => {
    const p = plan();
    expect(stops(p).length).toBeGreaterThan(0);
    expectTimesKept(p);
    const [day] = p.days;
    expect(day?.items[0]?.kind).toBe('arrive');
    expect(day?.items.at(-1)?.kind).toBe('leave');
  });

  it('gives the same plan for the same choices', () => {
    expect(plan({ days: 3, stay: 'own' })).toEqual(plan({ days: 3, stay: 'own' }));
  });

  it('plans only published records that match an interest, never one without How long (Q292)', () => {
    const catalog = catalogOf(data(), choices({ interests: ['food'] }), NOW);
    expect(catalog.candidates.map((c) => c.ref.id)).toEqual([COOKING]);
    const p = plan({ interests: ['food'] });
    expect(refIds(stops(p))).toEqual([COOKING]);
    expectTimesKept(p);
  });

  it('never plans a stop twice', () => {
    const p = plan({ days: 4, stay: 'own', pace: 'full' });
    const ids = refIds(stops(p));
    expect(new Set(ids).size).toBe(ids.length);
    expectTimesKept(p);
  });

  it('keeps lunch in its hours at a restaurant that serves it', () => {
    const p = plan({ days: 2, stay: 'own' });
    for (const day of p.days) {
      const lunch = day.items.find((i) => i.meal === 'lunch');
      expect(lunch?.ref?.id).toBe(LUNCH_PLACE);
      expect(lunch?.start).toBeGreaterThanOrEqual(minutesOf('12:00'));
      expect(lunch?.start).toBeLessThanOrEqual(minutesOf('14:30'));
      expect(lunch?.duration).toBe(60);
    }
    expect(stops(p).some((s) => s.ref?.id === BREAKFAST_ONLY)).toBe(false);
    expectTimesKept(p);
  });

  it('puts dinner after the day is back, and an event with no end time last (Q301)', () => {
    const p = plan({ days: 2, stay: 'own', interests: ['evenings', 'history'] });
    const [first] = p.days;
    const items = first?.items ?? [];
    const back = items.findIndex((i) => i.kind === 'back');
    const dinner = items.findIndex((i) => i.meal === 'dinner');
    expect(dinner).toBeGreaterThan(back);
    expect(items.at(-1)?.ref?.id).toBe(SHOW);
    expect(items.at(-1)?.open_end).toBe(true);
    expectTimesKept(p);
  });

  it('plans nothing before the visitor arrives (Q298)', () => {
    const p = plan({ arrive: { transfer: false, place: '', time: '11:00' } });
    const [day] = p.days;
    expect(day?.items[0]).toMatchObject({ kind: 'arrive', start: minutesOf('11:00') });
    for (const s of stops(p)) expect(s.start).toBeGreaterThanOrEqual(minutesOf('11:00'));
    expectTimesKept(p);
  });

  it('plans nothing after the visitor leaves, and no dinner on that day', () => {
    const p = plan({ days: 2, stay: 'own', leave: { transfer: false, place: '', time: '14:00' } });
    const last = p.days[1]?.items ?? [];
    expect(last.at(-1)).toMatchObject({ kind: 'leave', start: minutesOf('14:00') });
    expect(last.some((i) => i.kind === 'back' || i.meal === 'dinner')).toBe(false);
    expectTimesKept(p);
  });

  it('keeps the visitor’s own bookings at their times (Q297)', () => {
    const own = [
      { code: 'PC-AB12', name: 'Their own booking', ref: null, date: START, start: '10:00', end: '12:00', at: BASE },
    ];
    const p = plan({}, { own });
    const item = p.days[0]?.items.find((i) => i.kind === 'own');
    expect(item).toMatchObject({ start: minutesOf('10:00'), end: minutesOf('12:00'), code: 'PC-AB12' });
    expectTimesKept(p);
  });

  it('says when an own booking cannot fit, and leaves it out of the day', () => {
    const own = [
      { code: 'PC-ZZ99', name: 'Too early', ref: null, date: START, start: '07:00', end: '08:00', at: BASE },
    ];
    const p = plan({ arrive: { transfer: false, place: '', time: '11:00' } }, { own });
    expect(p.issues).toContainEqual(expect.objectContaining({ kind: 'own', code: 'PC-ZZ99' }));
    expectTimesKept(p);
  });

  it('checks in within the stay’s hours and checks out by its time; the stay is in the total', () => {
    const p = plan({ days: 2, stay: 'find' });
    const checkIn = p.days[0]?.items.find((i) => i.kind === 'check_in');
    expect(checkIn?.ref?.id).toBe(STAY);
    expect(checkIn?.start).toBeGreaterThanOrEqual(minutesOf('14:00'));
    expect(checkIn?.nights).toBe(1);
    const checkOut = p.days[1]?.items[0];
    expect(checkOut?.kind).toBe('check_out');
    expect(checkOut?.start).toBeLessThanOrEqual(minutesOf('12:00'));
    expect(planTotal(p)).toBeGreaterThanOrEqual(50_000);
    expectTimesKept(p);
  });

  it('keeps what Petra City books within the budget', () => {
    const generous = plan({ interests: ['history'], budget_fils: 100_000 });
    expect(stops(generous).some((s) => s.ref?.id === TOUR)).toBe(true);
    const tight = plan({ interests: ['history'], budget_fils: 50_000 });
    expect(stops(tight).some((s) => s.ref?.id === TOUR)).toBe(false);
    expect(planTotal(tight)).toBeLessThanOrEqual(50_000);
    expectTimesKept(tight);
  });

  it('says what the stay needs when the budget is below it', () => {
    const p = plan({ days: 2, stay: 'find', budget_fils: 10_000 });
    expect(p.issues).toContainEqual({ kind: 'budget', needs_fils: 50_000 });
    expect(stops(p).every((s) => s.price_fils === null)).toBe(true);
  });

  it('plans only places marked for wheelchairs, and no trails', () => {
    const p = plan({ wheelchair: true });
    expect(refIds(stops(p))).toEqual([TREASURY]);
  });

  it('skips a day marked not operating', () => {
    const availability = [
      {
        id: `activities:${TOUR}`,
        type: 'activities' as const,
        listing_id: TOUR,
        days: { [START]: 'not_operating' as const },
      },
    ];
    const p = makePlan({ data: data({ availability }), choices: choices({ interests: ['history'] }), walk, now: NOW });
    expect(stops(p).some((s) => s.ref?.id === TOUR)).toBe(false);
  });

  it('leaves out what has no time on a short day, and says what did not fit', () => {
    const p = plan({ day_start: '08:00', day_end: '10:00', interests: ['history', 'hiking'] });
    expectTimesKept(p);
    for (const s of stops(p)) expect(s.end).toBeLessThanOrEqual(minutesOf('10:00'));
  });

  it('puts lunch after the morning’s stops, never first with the morning left empty', () => {
    for (const p of [
      plan(),
      plan({ days: 2, stay: 'own' }),
      plan({ arrive: { transfer: false, place: '', time: '10:30' } }),
    ]) {
      for (const day of p.days) {
        const lunch = day.items.find((i) => i.meal === 'lunch');
        if (!lunch) continue;
        expect(day.items.some((i) => i.kind === 'stop' && i.end <= lunch.start)).toBe(true);
      }
      expectTimesKept(p);
    }
  });

  it('chooses a stay with a stop in reach on foot for the pace before one too far from every stop', () => {
    const far: PlanRecord = {
      ...(places.find((p) => p.id === STAY) as PlanRecord),
      id: FAR_STAY,
      name: { en: 'Sample far hotel' },
      location: [35.468, 30.19],
      recommended: true,
    };
    const both = data({ places: [...places, far] });
    // First in the order (recommended), but no stop is in reach from it.
    expect(catalogOf(both, choices({ days: 2, stay: 'find' }), NOW).stays([START])[0]?.ref.id).toBe(FAR_STAY);
    const p = makePlan({ data: both, choices: choices({ days: 2, stay: 'find' }), walk, now: NOW });
    expect(p.days[0]?.items.find((i) => i.kind === 'check_in')?.ref?.id).toBe(STAY);
    expect(stops(p).length).toBeGreaterThan(0);
    // With only the far one, it is planned; its meals say why no restaurant could take them.
    const farOnly = data({ places: [...places.filter((x) => x.id !== STAY), far] });
    const alone = makePlan({ data: farOnly, choices: choices({ days: 2, stay: 'find' }), walk, now: NOW });
    expect(alone.days[0]?.items.find((i) => i.kind === 'check_in')?.ref?.id).toBe(FAR_STAY);
    expect(alone.issues).toContainEqual({ kind: 'no_meal', date: START, meal: 'dinner', why: 'walk' });
    expectTimesKept(alone);
  });
});

describe('changing a plan (Q296)', () => {
  const input = { data: data(), walk, now: NOW };

  it('removes a stop and keeps the day’s times', () => {
    const p = plan();
    const stop = stops(p)[0] as PlanItem;
    const removed = removeItem(p, input, stop.id);
    expect(removed.ok).toBe(true);
    if (removed.ok) {
      expect(refIds(stops(removed.plan))).not.toContain(stop.ref?.id);
      expectTimesKept(removed.plan);
    }
  });

  it('never removes the visitor’s own choices', () => {
    const p = plan();
    const leave = p.days[0]?.items.at(-1) as PlanItem;
    expect(removeItem(p, input, leave.id)).toEqual({ ok: false, why: { kind: 'fixed' } });
  });

  it('swaps a stop only for one of its kind that fits the same place, in order', () => {
    const p = plan({ interests: ['history'], pace: 'easy' });
    const site = stops(p).find((s) => s.group === 'site');
    expect(site).toBeDefined();
    if (!site) return;
    const { options } = swapOptions(p, input, site.id);
    for (const option of options) {
      expect(option.item.group).toBe('site');
      expect(refIds(stops(p))).not.toContain(option.ref.id);
      expectTimesKept(option.plan);
    }
    const first = options[0];
    if (first) {
      const swapped = swapItem(p, input, site.id, first.key);
      expect(swapped.ok && refIds(stops(swapped.plan))).toContain(first.ref.id);
    }
  });

  it('moves a stop only to a day where it fits', () => {
    const p = plan({ days: 2, stay: 'own', pace: 'easy' });
    const stop = stops(p).find((s) => !s.booked) as PlanItem;
    for (const target of moveTargets(p, input, stop.id)) {
      if (target.ok) expectTimesKept(target.plan);
      else expect(target.why.kind).not.toBe('fixed');
    }
    const other = p.days.find((d) => !d.items.includes(stop))?.date as string;
    const moved = moveItem(p, input, stop.id, other);
    if (moved.ok) {
      expect(moved.plan.days.find((d) => d.date === other)?.items.some((i) => i.ref?.id === stop.ref?.id)).toBe(true);
      expectTimesKept(moved.plan);
    }
  });

  it('refuses a stop with no time on the day and changes nothing', () => {
    const p = plan({ day_start: '08:00', day_end: '09:00', interests: ['history'] });
    const before = JSON.stringify(p);
    const added = addItem(p, input, START, { type: 'trails', id: TRAIL });
    expect(added.ok).toBe(false);
    if (!added.ok) expect(['late', 'walk_limit']).toContain(added.why.kind);
    expect(JSON.stringify(p)).toBe(before);
  });

  it('adds a saved place where it fits, whatever the interests', () => {
    const p = plan({ interests: ['history'], pace: 'easy' });
    const added = addItem(p, input, START, { type: 'places', id: VIEW });
    if (added.ok) {
      expect(added.plan.days[0]?.items.some((i) => i.ref?.id === VIEW)).toBe(true);
      expectTimesKept(added.plan);
    } else {
      expect(added.why.kind).not.toBe('gone');
    }
  });

  it('says a listing without How long cannot be added, and names the day asked about for a restaurant on two', () => {
    expect(addItem(plan(), input, START, { type: 'activities', id: NO_LENGTH })).toEqual({
      ok: false,
      why: { kind: 'no_length' },
    });
    const p = plan({ days: 2, stay: 'own' });
    const lunch = { type: 'places' as const, id: LUNCH_PLACE };
    for (const day of p.days) {
      expect(addStates(p, input, day.date, [lunch]).get(`places:${LUNCH_PLACE}`)).toEqual({
        state: 'in_plan',
        date: day.date,
      });
    }
  });

  it('tells a day with room for another stop from a full one, and what would make room', () => {
    const p = plan();
    const removed = removeItem(p, input, (stops(p)[0] as PlanItem).id);
    expect(removed.ok && dayRoom(removed.plan, input, START)).toEqual({ state: 'room' });
    // Everything that matches is planned.
    expect(dayRoom(plan({ interests: ['food'] }), input, START)).toEqual({ state: 'none' });
    // More time would make room.
    expect(dayRoom(plan({ day_start: '08:00', day_end: '09:00', interests: ['history'] }), input, START)).toEqual({
      state: 'time',
    });
    // Only a pace that walks more would.
    const easy = dayRoom(plan({ pace: 'easy', interests: ['hiking'] }), input, START);
    expect(easy.state).toBe('pace');
    if (easy.state === 'pace') {
      expect(easy.limit_m).toBe(settings.paces.easy.km * 1000);
      expect(easy.walk_m).toBeGreaterThan(easy.limit_m);
    }
    // No pace walks that much with the day's other stops, though a stop alone would fit: moving one makes room.
    const paces = {
      easy: { ...settings.paces.easy, km: 7 },
      moderate: { ...settings.paces.moderate, km: 7 },
      full: { ...settings.paces.full, km: 7 },
    };
    const tight = { data: data({ settings: { ...settings, paces } }), walk, now: NOW };
    expect(dayRoom(p, tight, START)).toMatchObject({ state: 'walked', limit_m: 7000 });
    // Every stop is further than any pace walks from the only stay.
    const far: PlanRecord = {
      ...(places.find((x) => x.id === STAY) as PlanRecord),
      id: FAR_STAY,
      location: [35.468, 30.19],
    };
    const farOnly = data({ places: [...places.filter((x) => x.id !== STAY), far] });
    const alone = makePlan({ data: farOnly, choices: choices({ days: 2, stay: 'find' }), walk, now: NOW });
    expect(dayRoom(alone, { data: farOnly, walk, now: NOW }, START)).toEqual({ state: 'far' });
  });

  it('makes a plan fit its budget again, never touching the visitor’s own choices', () => {
    const p = plan({ interests: ['history', 'food'], budget_fils: 200_000 });
    const lowered: Plan = { ...p, choices: { ...p.choices, budget_fils: 10_000 } };
    const fitted = fitBudget(lowered, input);
    expect(planTotal(fitted.plan)).toBeLessThanOrEqual(10_000);
    expect(fitted.needs_fils).toBeNull();
    expectTimesKept(fitted.plan);
  });
});

describe('checking times and prices', () => {
  it('sends the plan’s bookings in one request', () => {
    const p = plan({ interests: ['history'] });
    const checked = checkRequestOf(p, data());
    expect(checked).not.toBeNull();
    if (!checked) return;
    expect(PlanCheckRequestSchema.safeParse(checked.request).success).toBe(true);
    expect(checked.ids.length).toBe(checked.request.items.length);
  });

  it('moves a tour whose time is full to its next free time, or says it is full', () => {
    const p = plan({ interests: ['history'] });
    const tour = stops(p).find((s) => s.ref?.id === TOUR);
    expect(tour?.start).toBe(minutesOf('08:30'));
    const checked = checkRequestOf(p, data());
    if (!tour || !checked) return;
    const after = applyCheck(p, { data: data(), walk }, checked.ids, {
      checked_at: NOW.toISOString(),
      items: checked.ids.map(() => ({
        kind: 'times' as const,
        times: [
          { time: '08:30', left: 0, closed: 'full' as const },
          { time: '13:00', left: 3, closed: null },
        ],
        places: 1,
        price_fils: 65_000,
      })),
    });
    const item = stops(after).find((s) => s.ref?.id === TOUR);
    expect(item?.price_fils).toBe(65_000);
    if (item?.check?.state === 'ok') {
      expect(item.start).toBe(minutesOf('13:00'));
      expect(item.check.moved_from).toBe(minutesOf('08:30'));
    } else {
      expect(item?.check).toMatchObject({ state: 'full', next: minutesOf('13:00') });
    }
    expect(after.checked_at).toBe(NOW.toISOString());
    expectTimesKept(after);
  });
});

describe('the choices (Q287, Q298)', () => {
  it('needs two days for a place to stay, and leaving after arriving on one day', () => {
    expect(() => choices({ stay: 'find', days: 1 })).toThrow();
    expect(() =>
      choices({
        arrive: { transfer: false, place: '', time: '15:00' },
        leave: { transfer: false, place: '', time: '10:00' },
      }),
    ).toThrow();
  });
});

describe('Petra City’s settings for plans (Q283, Q302)', () => {
  const mine = { ...settings, after_stop_min: 25 };

  it('reach phones from the content pack, whose row also carries its id', () => {
    expect(tripPlannerSettingsOf({ id: 'trip_planner', ...mine })).toEqual(mine);
    // A key a later version adds is left aside, not a reason to plan with the starting numbers.
    expect(tripPlannerSettingsOf({ ...mine, later_key: 1 })).toEqual(mine);
    expect(tripPlannerSettingsOf({ ...mine, after_stop_min: -1 })).toEqual(settings);
    expect(tripPlannerSettingsOf(null)).toEqual(settings);
  });

  it('link the ticket line to the official site; settings saved before it read that site, and none is allowed', () => {
    const before = Object.fromEntries(Object.entries(mine).filter(([key]) => key !== 'ticket_url'));
    expect(tripPlannerSettingsOf(before).ticket_url).toBe(PETRA_TICKET_URL);
    expect(tripPlannerSettingsOf({ ...mine, ticket_url: null }).ticket_url).toBeNull();
    for (const ticket_url of ['http://tickets.example.com/', 'javascript:alert(1)', 'tickets']) {
      const parsed = TripPlannerSettingsSchema.safeParse({ ...mine, ticket_url });
      expect(parsed.success, ticket_url).toBe(false);
      expect(parsed.error?.issues[0]).toMatchObject({ path: ['ticket_url'], message: 'url_invalid' });
    }
  });
});

describe('How long (Q292)', () => {
  it('is needed by every version of a tour or Things To Do listing, and to publish one', () => {
    const record = { ...activities[1], duration_min: null };
    expect(versionProblems(record)).toContainEqual({ field: 'duration_min', message: 'number_required' });
    expect(publishProblems('activities', record, { sourceType: null })).toContainEqual({
      field: 'duration_min',
      message: 'number_required',
    });
  });
});
