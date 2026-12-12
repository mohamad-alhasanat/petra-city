// Changing a trip plan (Stage G1; Mohamad, 2026-12-11, Q296): Swap, Move, Remove and Add each give the new plan, or why
// the change does not fit, and then nothing is changed. Booked times never move; the stay, the transfers and the
// visitor's own bookings stay where they are.
import { PACES } from '../settings.ts';
import { catalogOf, fitsNeeds, hasLength } from './catalog.ts';
import type { Candidate, Catalog, PlanRecord, PlanRef, PlannerData } from './catalog.ts';
import { placeChecked, positionsFor, timeDay } from './day.ts';
import type { DayContext, PlanItem, PlanSlot, Why } from './day.ts';
import { VERIFY_POSITIONS, droppable, estimateWalk, planRefs, planTotal, slotOf } from './plan.ts';
import type { Plan, PlanDay } from './plan.ts';
import type { WalkFn } from './timing.ts';

export interface EditInput {
  readonly data: PlannerData;
  /** The real walks (the app's paths, as Go), remembered between edits. */
  readonly walk: WalkFn;
  readonly now: Date;
}

export type Edited = { readonly ok: true; readonly plan: Plan } | { readonly ok: false; readonly why: Why };

/** Swap shows the next 3 that fit (canvas: "Swap for another"). */
export const SWAP_OPTIONS = 3;

interface Found {
  readonly index: number;
  readonly day: PlanDay;
  /** The item's place in its day. */
  readonly at: number;
  readonly item: PlanItem;
}

function locate(plan: Plan, itemId: string): Found | null {
  for (const [index, day] of plan.days.entries()) {
    const at = day.items.findIndex((i) => i.id === itemId);
    const item = day.items[at];
    if (item) return { index, day, at, item };
  }
  return null;
}

const keyOf = (ref: PlanRef): string => `${ref.type}:${ref.id}`;

function dayContext(plan: Plan, day: PlanDay, data: PlannerData, walk: WalkFn): DayContext {
  return { walk, pace: plan.choices.pace, settings: data.settings, open: day.open };
}

/** The plan with some days in new times; "didn't fit" keeps only what is still out of the plan. */
function withDays(
  plan: Plan,
  changed: ReadonlyMap<number, { readonly items: readonly PlanItem[]; readonly walk_m: number }>,
): Plan {
  const days = plan.days.map((d, i) => {
    const day = changed.get(i);
    return day ? { ...d, items: day.items, walk_m: day.walk_m } : d;
  });
  const refs = planRefs({ days });
  return { ...plan, days, left_out: plan.left_out.filter((l) => !refs.has(keyOf(l.ref))) };
}

/** Swap offers the same kind of stop: a tour for a tour, a Things To Do listing for another, a restaurant for a meal. */
function sameKind(item: Pick<PlanSlot, 'group' | 'variety'>, candidate: Candidate): boolean {
  if (item.group !== candidate.group) return false;
  if (item.group === 'activity') return (item.variety === 'tour_guides') === (candidate.variety === 'tour_guides');
  return true;
}

// ── Remove ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Takes a stop, meal or event out of its day (Q296: refused when the day would no longer keep its times). */
export function removeItem(plan: Plan, input: EditInput, itemId: string): Edited {
  const found = locate(plan, itemId);
  if (!found) return { ok: false, why: { kind: 'gone' } };
  if (!droppable(found.item)) return { ok: false, why: { kind: 'fixed' } };
  const slots = found.day.items.filter((i) => i.id !== itemId);
  const timed = timeDay(slots, dayContext(plan, found.day, input.data, input.walk));
  if (!timed.ok) return { ok: false, why: timed.why };
  return { ok: true, plan: withDays(plan, new Map([[found.index, timed]])) };
}

// ── Swap ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface SwapOption {
  readonly key: string;
  readonly ref: PlanRef;
  readonly name: string;
  /** The new item in time. */
  readonly item: PlanItem;
  readonly plan: Plan;
  /** Its price for the group minus the old one's, in fils; null when neither has one. */
  readonly diff_fils: number | null;
  /** How far the day's later items move, in minutes (canvas: "Your later stops move 30 min later"). */
  readonly shift: number;
  /** When the visitor is back, when that changes. */
  readonly back: number | null;
}

type SwapTry = { readonly ok: true; readonly option: SwapOption } | { readonly ok: false; readonly why: Why };

/** One record in an item's place, at the first of its times and versions that keeps the day's times. */
function swapWith(
  plan: Plan,
  found: Found,
  candidate: Candidate,
  guess: DayContext,
  real: DayContext,
  below: number | null,
): SwapTry {
  const { index, day, at, item } = found;
  const offers = candidate.offers(day.date, item.meal ?? undefined);
  let why: Why = { kind: 'closed' };
  for (const offer of offers) {
    if (below !== null && (offer.price_fils ?? 0) >= below) continue;
    const slots = day.items.map((s, i): PlanSlot => (i === at ? slotOf(candidate, offer, day.date, item.meal) : s));
    const guessed = timeDay(slots, guess);
    const timed = guessed.ok ? timeDay(slots, real) : guessed;
    if (!timed.ok) {
      why = timed.why;
      continue;
    }
    const placed = timed.items[at] as PlanItem;
    const later = timed.items.slice(at + 1).map((t, i) => t.start - (day.items[at + 1 + i]?.start ?? t.start));
    const oldBack = day.items.find((i) => i.kind === 'back')?.start ?? null;
    const newBack = timed.items.find((i) => i.kind === 'back')?.start ?? null;
    return {
      ok: true,
      option: {
        key: candidate.key,
        ref: candidate.ref,
        name: candidate.name,
        item: placed,
        plan: withDays(plan, new Map([[index, timed]])),
        diff_fils:
          placed.price_fils === null && item.price_fils === null
            ? null
            : (placed.price_fils ?? 0) - (item.price_fils ?? 0),
        shift: Math.max(0, ...later),
        back: newBack !== null && newBack !== oldBack ? newBack : null,
      },
    };
  }
  return { ok: false, why };
}

/** What may take an item's place, in the order of choice. */
function swapPool(plan: Plan, found: Found, catalog: Catalog): Candidate[] {
  const inPlan = planRefs(plan);
  const own = found.item.ref ? keyOf(found.item.ref) : '';
  const pool = found.item.kind === 'meal' ? catalog.restaurants : catalog.candidates;
  // A restaurant may serve another meal of the plan too; a stop is never planned twice.
  return pool.filter(
    (c) => c.key !== own && sameKind(found.item, c) && (found.item.kind === 'meal' || !inPlan.has(c.key)),
  );
}

/**
 * Swap (canvas "Swap for another"): the next records that fit the item's place in its day, its group and the visitor's
 * interests, in the order of choice; and how many more would take too long for the day.
 */
export function swapOptions(
  plan: Plan,
  input: EditInput,
  itemId: string,
  limit = SWAP_OPTIONS,
  below: number | null = null,
): { readonly options: SwapOption[]; readonly too_long: number } {
  const found = locate(plan, itemId);
  if (!found || !droppable(found.item)) return { options: [], too_long: 0 };
  const catalog = catalogOf(input.data, plan.choices, input.now);
  const guess = dayContext(plan, found.day, input.data, estimateWalk);
  const real = dayContext(plan, found.day, input.data, input.walk);
  const options: SwapOption[] = [];
  let tooLong = 0;
  for (const candidate of swapPool(plan, found, catalog)) {
    // Once the options are found, the rest are only guessed, to count those without time for the day.
    const tried = swapWith(plan, found, candidate, guess, options.length < limit ? real : guess, below);
    if (tried.ok) {
      if (options.length < limit) options.push(tried.option);
    } else if (tried.why.kind !== 'closed' && tried.why.kind !== 'open_end') {
      tooLong += 1;
    }
  }
  return { options, too_long: tooLong };
}

/** Swaps an item for a record (one of its Swap options). */
export function swapItem(plan: Plan, input: EditInput, itemId: string, key: string): Edited {
  const found = locate(plan, itemId);
  if (!found) return { ok: false, why: { kind: 'gone' } };
  if (!droppable(found.item)) return { ok: false, why: { kind: 'fixed' } };
  const candidate = swapPool(plan, found, catalogOf(input.data, plan.choices, input.now)).find((c) => c.key === key);
  if (!candidate) return { ok: false, why: { kind: 'gone' } };
  const tried = swapWith(
    plan,
    found,
    candidate,
    dayContext(plan, found.day, input.data, estimateWalk),
    dayContext(plan, found.day, input.data, input.walk),
    null,
  );
  return tried.ok ? { ok: true, plan: tried.option.plan } : tried;
}

// ── Move and Add ───────────────────────────────────────────────────────────────────────────────────────────────────

/** A record that can be a stop of a plan: a site, viewpoint, trail, tour, Things To Do listing or event. */
function plannable(data: PlannerData, ref: PlanRef): boolean {
  if (ref.type === 'activities' || ref.type === 'trails' || ref.type === 'events') return true;
  if (ref.type !== 'places') return false;
  const place = data.places.find((p) => p.id === ref.id);
  return place?.category === 'landmark' || place?.category === 'nature_viewpoint';
}

/** A record put in a day where it fits, at the first of its times and versions that does. */
function putIn(
  plan: Plan,
  input: EditInput,
  index: number,
  slots: readonly PlanSlot[],
  candidate: Candidate,
  real: WalkFn,
):
  | { readonly ok: true; readonly items: PlanItem[]; readonly walk_m: number }
  | { readonly ok: false; readonly why: Why } {
  const day = plan.days[index] as PlanDay;
  const offers = candidate.offers(day.date);
  let why: Why = { kind: 'closed' };
  for (const offer of offers) {
    const placed = placeChecked(
      slots,
      slotOf(candidate, offer, day.date),
      dayContext(plan, day, input.data, estimateWalk),
      dayContext(plan, day, input.data, real),
      VERIFY_POSITIONS,
    );
    if (placed.ok) return { ok: true, items: placed.fit.items, walk_m: placed.fit.walk_m };
    why = placed.why;
  }
  return { ok: false, why };
}

/** Finds a record for Move and Add, whatever the interests; why not when it cannot be a stop that day. */
function candidateFor(plan: Plan, input: EditInput, ref: PlanRef): Candidate | Why {
  if (!plannable(input.data, ref)) return { kind: 'gone' };
  const key = keyOf(ref);
  const candidate = catalogOf(input.data, plan.choices, input.now, { anyInterest: true }).candidates.find(
    (c) => c.key === key,
  );
  if (candidate) return candidate;
  // In the pack but not planned: a listing that does not say how long it takes (Q292), or not for this group or these
  // needs; otherwise gone.
  const tables: Record<PlanRef['type'], readonly PlanRecord[]> = {
    places: input.data.places,
    activities: input.data.activities,
    amenities: input.data.amenities,
    trails: input.data.trails,
    events: input.data.events,
  };
  const record = tables[ref.type].find((r) => r.id === ref.id);
  if (!record) return { kind: 'gone' };
  if (ref.type === 'activities' && fitsNeeds(plan.choices, record) && !hasLength(record)) return { kind: 'no_length' };
  return { kind: 'needs' };
}

export type MoveTarget =
  | { readonly date: string; readonly ok: true; readonly plan: Plan }
  | { readonly date: string; readonly ok: false; readonly why: Why };

function moveTo(plan: Plan, input: EditInput, found: Found, target: number): Edited {
  const { item } = found;
  if (item.fixed || (item.kind !== 'stop' && item.kind !== 'event') || !item.ref) {
    return { ok: false, why: { kind: 'fixed' } };
  }
  const left = timeDay(
    found.day.items.filter((i) => i.id !== item.id),
    dayContext(plan, found.day, input.data, input.walk),
  );
  if (!left.ok) return { ok: false, why: left.why };
  const candidate = candidateFor(plan, input, item.ref);
  if (!('key' in candidate)) return { ok: false, why: candidate };
  const into = putIn(plan, input, target, plan.days[target]?.items ?? [], candidate, input.walk);
  if (!into.ok) return { ok: false, why: into.why };
  return {
    ok: true,
    plan: withDays(
      plan,
      new Map([
        [found.index, left],
        [target, into],
      ]),
    ),
  };
}

/** Move (canvas "Move to another day"): each other day, with the plan it would make or why it has no time. */
export function moveTargets(plan: Plan, input: EditInput, itemId: string): MoveTarget[] {
  const found = locate(plan, itemId);
  if (!found) return [];
  return plan.days.flatMap((day, index): MoveTarget[] => {
    if (index === found.index) return [];
    const moved = moveTo(plan, input, found, index);
    return [moved.ok ? { date: day.date, ok: true, plan: moved.plan } : { date: day.date, ok: false, why: moved.why }];
  });
}

/** Moves a stop or event to another day, where its walk and its time fit. */
export function moveItem(plan: Plan, input: EditInput, itemId: string, date: string): Edited {
  const found = locate(plan, itemId);
  const target = plan.days.findIndex((d) => d.date === date);
  if (!found || target < 0) return { ok: false, why: { kind: 'gone' } };
  if (target === found.index) return { ok: true, plan };
  return moveTo(plan, input, found, target);
}

/** The day a record is on in the plan: the day asked about when it is on it (a restaurant may be on two), else the first. */
function dateIn(plan: Plan, key: string, day: string): string | null {
  let first: string | null = null;
  for (const d of plan.days) {
    if (!d.items.some((i) => i.ref && keyOf(i.ref) === key)) continue;
    if (d.date === day) return day;
    first ??= d.date;
  }
  return first;
}

/** What a saved place would be on a day (the Add sheet): in the plan, fits (when), why not, or not a stop. */
export type AddState =
  | { readonly state: 'in_plan'; readonly date: string }
  | { readonly state: 'fits'; readonly start: number; readonly end: number }
  | { readonly state: 'no'; readonly why: Why; readonly duration: number | null }
  | { readonly state: 'not_stop' };

/**
 * The Add sheet's rows, quickly (the walks guessed, for a list): Add itself confirms on the real paths and may still say
 * "Not enough time".
 */
export function addStates(plan: Plan, input: EditInput, date: string, refs: readonly PlanRef[]): Map<string, AddState> {
  const states = new Map<string, AddState>();
  const index = plan.days.findIndex((d) => d.date === date);
  for (const ref of refs) {
    const key = keyOf(ref);
    const on = dateIn(plan, key, date);
    if (on) {
      states.set(key, { state: 'in_plan', date: on });
      continue;
    }
    if (index < 0 || !plannable(input.data, ref)) {
      states.set(key, { state: 'not_stop' });
      continue;
    }
    const candidate = candidateFor(plan, input, ref);
    if (!('key' in candidate)) {
      states.set(key, { state: 'no', why: candidate, duration: null });
      continue;
    }
    const day = plan.days[index] as PlanDay;
    const into = putIn(plan, input, index, day.items, candidate, estimateWalk);
    const placed = into.ok ? into.items.find((i) => i.ref && keyOf(i.ref) === key) : undefined;
    states.set(
      key,
      placed
        ? { state: 'fits', start: placed.start, end: placed.end }
        : {
            state: 'no',
            why: into.ok ? { kind: 'closed' } : into.why,
            duration: candidate.offers(date)[0]?.duration ?? null,
          },
    );
  }
  return states;
}

/** Adds a saved place or a found record to a day, where it fits. */
export function addItem(plan: Plan, input: EditInput, date: string, ref: PlanRef): Edited {
  const index = plan.days.findIndex((d) => d.date === date);
  const on = dateIn(plan, keyOf(ref), date);
  if (on) return { ok: false, why: { kind: 'in_plan', date: on } };
  if (index < 0) return { ok: false, why: { kind: 'gone' } };
  const candidate = candidateFor(plan, input, ref);
  if (!('key' in candidate)) return { ok: false, why: candidate };
  const into = putIn(plan, input, index, plan.days[index]?.items ?? [], candidate, input.walk);
  if (!into.ok) return { ok: false, why: into.why };
  return { ok: true, plan: withDays(plan, new Map([[index, into]])) };
}

/**
 * Whether a day has room for one more stop that matches the visitor's interests (the plan's "Nothing else fits this
 * day"), and if not, what would make room:
 * - room: one fits;
 * - time: one would fit with more time (its walk is within the pace);
 * - pace: one would fit with a pace that walks more (`walk_m`: the least the day would then walk; `limit_m`: this
 *   pace's);
 * - walked: with the day's other stops, any one would walk more than every pace (`limit_m`: the most any pace walks),
 *   though one alone would not: moving or removing a stop makes room;
 * - far: every one left is further than any pace walks in a day, there and back, even alone;
 * - closed: none left is open or in reach that day;
 * - none: everything that matches is in the plan already.
 */
export type DayRoom =
  | { readonly state: 'room' }
  | { readonly state: 'time' }
  | { readonly state: 'pace'; readonly walk_m: number; readonly limit_m: number }
  | { readonly state: 'walked'; readonly walk_m: number; readonly limit_m: number }
  | { readonly state: 'far' }
  | { readonly state: 'closed' }
  | { readonly state: 'none' };

/** The least walking a stop would add to a day, at any of its places in it (the walks guessed, as while choosing). */
function addedWalk(items: readonly PlanItem[], candidate: Candidate): number {
  let least = Number.POSITIVE_INFINITY;
  for (const index of positionsFor(items, { region: 'day', open_end: false })) {
    const before = items
      .slice(0, index)
      .reverse()
      .find((i) => i.end_at)?.end_at;
    const after = items.slice(index).find((i) => i.at)?.at;
    const there = before ? estimateWalk(before, candidate.at).length_m : 0;
    const on = after ? estimateWalk(candidate.endAt, after).length_m : 0;
    const was = before && after ? estimateWalk(before, after).length_m : 0;
    least = Math.min(least, there + candidate.walkM + on - was);
  }
  return least;
}

/** A stop's walk from where the day starts and back to where it ends, as the day's only stop (guessed). */
function aloneWalk(items: readonly PlanItem[], candidate: Candidate): number {
  const from = items.find((i) => i.end_at)?.end_at;
  const to = [...items].reverse().find((i) => i.at)?.at;
  const there = from ? estimateWalk(from, candidate.at).length_m : 0;
  const back = to ? estimateWalk(candidate.endAt, to).length_m : 0;
  return there + candidate.walkM + back;
}

export function dayRoom(plan: Plan, input: EditInput, date: string): DayRoom {
  const index = plan.days.findIndex((d) => d.date === date);
  const day = plan.days[index];
  if (!day) return { state: 'none' };
  const settings = input.data.settings;
  const limitM = settings.paces[plan.choices.pace].km * 1000;
  const longest = Math.max(...PACES.map((pace) => settings.paces[pace].km)) * 1000;
  const inPlan = planRefs(plan);
  let left = false;
  let open = false;
  let late = false;
  let alone = false;
  let leastWalk = Number.POSITIVE_INFINITY;
  for (const candidate of catalogOf(input.data, plan.choices, input.now).candidates) {
    if (candidate.group === 'event' || inPlan.has(candidate.key)) continue;
    left = true;
    // Tried as Add tries it: the walks guessed first, the real paths only where the guess fits.
    const into = putIn(plan, input, index, day.items, candidate, input.walk);
    if (into.ok) return { state: 'room' };
    if (into.why.kind === 'closed' || into.why.kind === 'no_path' || into.why.kind === 'open_end') continue;
    open = true;
    const walkM = Math.max(
      day.walk_m + addedWalk(day.items, candidate),
      into.why.kind === 'walk_limit' ? into.why.walk_m : 0,
    );
    if (walkM <= limitM) late = true;
    else leastWalk = Math.min(leastWalk, walkM);
    if (aloneWalk(day.items, candidate) <= longest) alone = true;
  }
  if (!left) return { state: 'none' };
  if (late) return { state: 'time' };
  if (!open) return { state: 'closed' };
  const walk_m = Math.round(leastWalk);
  if (leastWalk <= longest) return { state: 'pace', walk_m, limit_m: limitM };
  return alone ? { state: 'walked', walk_m, limit_m: longest } : { state: 'far' };
}

// ── The budget ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * "Make it fit my budget" (Q286): the dearest booking the planner chose is swapped for the next that fits the same time
 * and costs less, or left out when none does, until the plan fits. The stay, the transfers and the visitor's own
 * bookings stay. `needs_fils`: what the plan still comes to when it cannot fit.
 */
export function fitBudget(plan: Plan, input: EditInput): { readonly plan: Plan; readonly needs_fils: number | null } {
  const budget = plan.choices.budget_fils;
  if (budget === null) return { plan, needs_fils: null };
  let current = plan;
  const stuck = new Set<string>();
  for (;;) {
    const total = planTotal(current);
    if (total <= budget) return { plan: current, needs_fils: null };
    const dearest = current.days
      .flatMap((d) => d.items.filter((i) => i.booked && droppable(i) && !stuck.has(i.id)))
      .sort((a, b) => (b.price_fils ?? 0) - (a.price_fils ?? 0))[0];
    if (!dearest) return { plan: current, needs_fils: total };
    const swap = swapOptions(current, input, dearest.id, 1, dearest.price_fils ?? 0).options[0];
    if (swap) {
      current = swap.plan;
      continue;
    }
    const removed = removeItem(current, input, dearest.id);
    if (removed.ok) current = removed.plan;
    else stuck.add(dearest.id);
  }
}
