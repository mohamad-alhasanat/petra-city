// "Check times and prices" (Stage G1): a plan's bookings sent in one request, POST /plans/check (no account needed,
// Q280; one request, as the host's bot check blocked many before, docs/HOSTING.md), answered with the same rules as
// booking them. The phone then times the plan again with what is free: a tour whose time is full moves to its next free
// time when the day still fits; otherwise the card says so and nothing is booked.
import { z } from 'zod';
import { MAX_CHILD_AGE, MAX_GUESTS, START_TIME_PATTERN, VERSION_ID_PATTERN } from '../booking.ts';
import type { BookingTime } from '../bookings.ts';
import { DateSchema, IdSchema, MAX_STAY_NIGHTS, MAX_STAY_ROOMS } from '../model.ts';
import type { StayOffer } from '../questions/stayBooking.ts';
import { partyFor } from './catalog.ts';
import type { PlannerData } from './catalog.ts';
import { guestsOf } from './choices.ts';
import { timeDay } from './day.ts';
import type { PlanItem, PlanSlot, SlotCheck } from './day.ts';
import type { Plan, PlanDay } from './plan.ts';
import { clockOf, minutesOf } from './timing.ts';
import type { WalkFn } from './timing.ts';

/** The most bookings one check takes: 7 days of the fullest pace, a stay and two transfers, with room to spare. */
export const MAX_CHECK_ITEMS = 60;

const versionId = z.string().regex(VERSION_ID_PATTERN, 'value_invalid');
const people = z.int().min(0).max(MAX_GUESTS);

export const PlanCheckItemSchema = z.discriminatedUnion('kind', [
  /** A tour or Things To Do listing: its version on a day, for the party as the listing counts it. */
  z.strictObject({
    kind: z.literal('activity'),
    id: IdSchema,
    version_id: versionId.nullable(),
    day: DateSchema,
    adults: people,
    children: people,
    infants: people,
  }),
  /** A transfer: its vehicle at the visitor's pickup time. */
  z.strictObject({
    kind: z.literal('transfer'),
    id: IdSchema,
    vehicle_id: versionId,
    day: DateSchema,
    time: z.string().regex(START_TIME_PATTERN, 'time_invalid'),
    guests: z.int().min(1).max(MAX_GUESTS),
  }),
  /** A place to stay: its nights, rooms and party (as GET /stays/availability). */
  z.strictObject({
    kind: z.literal('stay'),
    id: IdSchema,
    check_in: DateSchema,
    nights: z.int().min(1).max(MAX_STAY_NIGHTS),
    rooms: z.int().min(1).max(MAX_STAY_ROOMS),
    adults: z.int().min(1).max(MAX_GUESTS),
    ages: z.array(z.int().min(0).max(MAX_CHILD_AGE)).max(MAX_GUESTS),
  }),
]);
export type PlanCheckItem = z.infer<typeof PlanCheckItemSchema>;

export const PlanCheckRequestSchema = z.strictObject({
  items: z.array(PlanCheckItemSchema).min(1).max(MAX_CHECK_ITEMS),
});
export type PlanCheckRequest = z.infer<typeof PlanCheckRequestSchema>;

/** What the API found for one booking of the plan, in the request's order. */
export type PlanCheckAnswer =
  /** No longer on Petra City, not taking bookings, or its version, vehicle or the group no longer fits. */
  | { readonly kind: 'gone' }
  /** The day is marked sold out or not operating, or can no longer be booked. */
  | { readonly kind: 'closed' }
  /**
   * A tour, Things To Do listing or transfer: its times that day with the places (or vehicles) left at each, how many
   * this group uses, and its price for the group.
   */
  | {
      readonly kind: 'times';
      readonly times: readonly BookingTime[];
      readonly places: number;
      readonly price_fils: number | null;
    }
  /** A place to stay on the dates. */
  | { readonly kind: 'stay'; readonly offer: StayOffer };

export interface PlanCheckView {
  readonly checked_at: string;
  readonly items: readonly PlanCheckAnswer[];
}

/** The plan's bookings to check, in order, with the item each one is; null when it has none. */
export function checkRequestOf(
  plan: Plan,
  data: Pick<PlannerData, 'activities'>,
): { readonly request: PlanCheckRequest; readonly ids: readonly string[] } | null {
  const items: PlanCheckItem[] = [];
  const ids: string[] = [];
  const { choices } = plan;
  for (const day of plan.days) {
    for (const item of day.items) {
      if (!item.booked || !item.ref) continue;
      if (item.kind === 'check_in' && item.rooms && item.nights) {
        items.push({
          kind: 'stay',
          id: item.ref.id,
          check_in: day.date,
          nights: item.nights,
          rooms: item.rooms.reduce((sum, r) => sum + r.count, 0),
          adults: choices.adults,
          ages: [...choices.children],
        });
      } else if ((item.kind === 'transfer_in' || item.kind === 'transfer_out') && item.version_id) {
        items.push({
          kind: 'transfer',
          id: item.ref.id,
          vehicle_id: item.version_id,
          day: day.date,
          time: clockOf(item.start),
          guests: guestsOf(choices),
        });
      } else if (item.kind === 'stop' && item.ref.type === 'activities') {
        const record = data.activities.find((a) => a.id === item.ref?.id);
        if (!record) continue;
        const { party } = partyFor(record, choices);
        items.push({ kind: 'activity', id: item.ref.id, version_id: item.version_id, day: day.date, ...party });
      } else continue;
      ids.push(item.id);
    }
  }
  return items.length > 0 ? { request: { items }, ids } : null;
}

const checked = (at: string, state: SlotCheck['state'], extra: Partial<SlotCheck> = {}): SlotCheck => ({
  at,
  state,
  left: null,
  next: null,
  moved_from: null,
  ...extra,
});

/** The free times of an answer, in minutes: not too late, with the places this group needs. */
const freeTimes = (answer: Extract<PlanCheckAnswer, { kind: 'times' }>): number[] =>
  answer.times.filter((t) => t.closed === null && t.left >= Math.max(1, answer.places)).map((t) => minutesOf(t.time));

/**
 * The plan after a check: each booking's price, places left and state; a tour whose time is full takes its next free
 * time when the day still keeps every time (the card says it moved), otherwise it stays as it was, marked full.
 */
export function applyCheck(
  plan: Plan,
  input: { readonly data: Pick<PlannerData, 'settings'>; readonly walk: WalkFn },
  ids: readonly string[],
  view: PlanCheckView,
): Plan {
  const answers = new Map(ids.map((id, i) => [id, view.items[i]]));
  const at = view.checked_at;
  const days = plan.days.map((day): PlanDay => {
    const ctx = { walk: input.walk, pace: plan.choices.pace, settings: input.data.settings, open: day.open };
    /** Items whose time is now full but have other free times: each tries its next free time. */
    const movers: { readonly id: string; readonly times: number[] }[] = [];
    let slots: PlanSlot[] = day.items.map((item): PlanSlot => {
      const answer = answers.get(item.id);
      if (!answer) return item;
      if (answer.kind === 'gone' || answer.kind === 'closed') return { ...item, check: checked(at, 'gone') };
      if (answer.kind === 'stay') {
        const offer = answer.offer;
        if (offer.fits && offer.mix && offer.total_fils !== null) {
          return { ...item, rooms: offer.mix, price_fils: offer.total_fils, check: checked(at, 'ok') };
        }
        return { ...item, check: checked(at, offer.reason === 'full' ? 'full' : 'gone') };
      }
      const free = freeTimes(answer);
      const price = answer.price_fils ?? item.price_fils;
      const leftAt = (time: number) => answer.times.find((t) => minutesOf(t.time) === time)?.left ?? null;
      if (free.includes(item.start)) {
        return {
          ...item,
          price_fils: price,
          times: [item.start],
          check: checked(at, 'ok', { left: leftAt(item.start) }),
        };
      }
      const next = free.find((t) => t > item.start) ?? null;
      // A transfer keeps the visitor's pickup time; a tour may take another free time that day.
      if (!item.fixed && free.length > 0) movers.push({ id: item.id, times: free });
      return { ...item, price_fils: price, times: [item.start], check: checked(at, 'full', { next }) };
    });
    for (const mover of movers) {
      const old = slots.find((s) => s.id === mover.id) as PlanItem;
      const trial = slots.map((s) => (s.id === mover.id ? { ...s, times: mover.times } : s));
      const timed = timeDay(trial, ctx);
      const moved = timed.ok ? timed.items.find((i) => i.id === mover.id) : undefined;
      if (!timed.ok || !moved) continue;
      const answer = answers.get(mover.id);
      const left =
        answer?.kind === 'times' ? (answer.times.find((t) => minutesOf(t.time) === moved.start)?.left ?? null) : null;
      slots = trial.map((s) =>
        s.id === mover.id
          ? { ...s, times: [moved.start], check: checked(at, 'ok', { left, moved_from: old.start }) }
          : s,
      );
    }
    const timed = timeDay(slots, ctx);
    if (timed.ok) return { ...day, items: timed.items, walk_m: timed.walk_m };
    // The day's walks could not be timed again (the paths changed): its items keep their times, with what was found.
    return { ...day, items: day.items.map((item, i) => ({ ...item, ...slots[i], start: item.start, end: item.end })) };
  });
  return { ...plan, days, checked_at: at };
}

/** A booking of the plan that cannot be booked as it is: gone, or its time full. */
export const checkProblems = (plan: Pick<Plan, 'days'>): PlanItem[] =>
  plan.days.flatMap((d) => d.items.filter((i) => i.check !== undefined && i.check.state !== 'ok'));
