// Making a trip plan (Stage G1; Mohamad, 2026-12-10/11, Q283–Q301): our own rules, on the phone, offline (Q279). Only
// published records that fit; the order of choice is interest match, then the Petra City order (Q286, never paid). Each
// day keeps its times: the walks, the time kept free, opening hours, meal hours and the visitor's hours (Q290–Q299).
//
// How a plan is made, in order:
// 1. The stay and the transfers asked for, in the Petra City order, within the budget when it allows (Q286); a stay with
//    a stop in reach on foot for the pace first.
// 2. Each day's fixed items: arriving or the transfer, check-in, the visitor's own bookings (Q297), leaving.
// 3. Lunch's time kept, then the stops, day by day in turns (the best spread over the days, and two of one type not on
//    one day while others fit), within each day's stops and walking for the pace (Q283).
// 4. Lunch and dinner at the restaurant that serves the meal and adds the least walking and waiting for its hours (an
//    unused one first), and an event.
// 5. Walks are estimated while choosing (a straight line, made longer for the paths' turns); then every day is timed on
//    the real paths: when a day no longer fits, its lowest stop is left out, and a stop that now fits may take its place.
import { distanceM } from '../geo-math.ts';
import type { Position } from '../geo.ts';
import { catalogOf } from './catalog.ts';
import type { Candidate, Meal, PlanOffer, PlanRef, PlannerData, StayOption, TransferOption } from './catalog.ts';
import { planDates, planNights } from './choices.ts';
import type { TripChoices } from './choices.ts';
import { fitsInDay, isPaceStop, keptFree, placeChecked, placeInDay, timeDay } from './day.ts';
import type { DayContext, PlanItem, PlanSlot, Why } from './day.ts';
import { MIDNIGHT, NO_WALK, minutesOf } from './timing.ts';
import type { WalkEstimate, WalkFn } from './timing.ts';

export const PLAN_VERSION = 1;

/** A day of the plan, in time. */
export interface PlanDay {
  readonly date: string;
  /** No stop starts before this (the visitor's Start, or later once they arrive). */
  readonly open: number;
  readonly items: readonly PlanItem[];
  /** Metres on foot: the walks between items and the trails walked. */
  readonly walk_m: number;
}

/** Something the visitor should know about their plan. */
export type PlanIssue =
  /** No place to stay fits the group, the nights, the needs and the time they arrive. */
  | { readonly kind: 'no_stay' }
  /** No listed transfer from (or to) the typed place takes the pickup time and the group: the day is planned from it. */
  | { readonly kind: 'no_transfer'; readonly end: 'arrive' | 'leave' }
  /** Even the cheapest stay and transfers that fit cost more than the budget (Q286). */
  | { readonly kind: 'budget'; readonly needs_fils: number }
  /**
   * A day has time for a meal, but no restaurant that serves it is open then; or (`why`) one is, but going there would
   * walk more than the pace allows, or not keep the day's times.
   */
  | { readonly kind: 'no_meal'; readonly date: string; readonly meal: Meal; readonly why?: 'walk' | 'time' }
  /** One of the visitor's own bookings does not fit with their arrival, leaving or another booking. */
  | { readonly kind: 'own'; readonly code: string; readonly name: string; readonly why: Why }
  /** Some walks of a day could not be timed on the paths (the visitor's own times are kept as they are). */
  | { readonly kind: 'walks'; readonly date: string };

export interface Plan {
  readonly version: typeof PLAN_VERSION;
  readonly choices: TripChoices;
  /** When it was made (ISO). */
  readonly made_at: string;
  readonly days: readonly PlanDay[];
  /** Stops that match the visitor's interests but no day had time for (canvas: "… didn't fit"). */
  readonly left_out: readonly { readonly ref: PlanRef; readonly name: string }[];
  readonly issues: readonly PlanIssue[];
  /** When times, places left and prices were last checked online (ISO); null: not yet. */
  readonly checked_at: string | null;
}

/** A booking the visitor already has (Q297), as a fixed stop on its day. */
export interface OwnBooking {
  readonly code: string;
  readonly name: string;
  readonly ref: PlanRef | null;
  readonly date: string;
  readonly start: string;
  /** Null when it is not known when it ends: it then keeps its start only. */
  readonly end: string | null;
  readonly at: Position | null;
}

export interface PlanInput {
  readonly data: PlannerData;
  readonly choices: TripChoices;
  /** The real walk between two points (the app's paths, as Go): asked only to time the plan's final days. */
  readonly walk: WalkFn;
  readonly now: Date;
  readonly own?: readonly OwnBooking[];
}

/** Straight lines are shorter than paths: while choosing, a walk is guessed this much longer. */
export const PATH_FACTOR = 1.35;
/** The walk guessed while choosing; the real paths time the plan afterwards. */
export const estimateWalk = (from: Position, to: Position): WalkEstimate => ({
  length_m: distanceM(from, to) * PATH_FACTOR,
  ascent_m: null,
  unchecked_m: 0,
});

/** A walk function that asks for each pair of points once. */
export function rememberWalks(walk: WalkFn): WalkFn {
  const known = new Map<string, WalkEstimate | null>();
  return (from, to) => {
    const key = `${from[0]},${from[1]}>${to[0]},${to[1]}`;
    if (!known.has(key)) known.set(key, walk(from, to));
    return known.get(key) ?? null;
  };
}

/** How many positions found with the guessed walks are tried on the real paths, best first. */
export const VERIFY_POSITIONS = 3;
/** How many unused stops a day tries on the real paths after one was left out. */
const REFILL_TRIES = 4;

/** An item of the visitor's own choosing or timing: the start, arriving, leaving, the stay, "back". */
export function anchorSlot(
  id: string,
  kind: PlanSlot['kind'],
  at: Position | null,
  from: number,
  to: number,
  region: PlanSlot['region'],
  extra: Partial<PlanSlot> = {},
): PlanSlot {
  return {
    id,
    kind,
    ref: null,
    name: '',
    group: null,
    variety: null,
    at,
    end_at: at,
    duration: 0,
    from,
    to,
    times: null,
    region,
    booking: false,
    booked: false,
    price_fils: null,
    version_id: null,
    meal: null,
    open_end: false,
    interests: [],
    walk_m: 0,
    fixed: true,
    rank: 0,
    ...extra,
  };
}

/** The slot of a candidate's offer on a day. */
export function slotOf(candidate: Candidate, offer: PlanOffer, date: string, meal: Meal | null = null): PlanSlot {
  return {
    id: `${date}:${candidate.key}${meal ? `:${meal}` : ''}`,
    kind: meal ? 'meal' : candidate.group === 'event' ? 'event' : 'stop',
    ref: candidate.ref,
    name: candidate.name,
    group: candidate.group,
    variety: candidate.variety,
    at: candidate.at,
    end_at: candidate.endAt,
    duration: offer.duration,
    from: offer.from,
    to: offer.to,
    times: offer.times,
    region: meal === 'dinner' ? 'evening' : candidate.group === 'event' ? 'any' : 'day',
    booking: candidate.booked,
    booked: candidate.booked,
    price_fils: offer.price_fils,
    version_id: offer.version_id,
    meal,
    open_end: offer.open_end,
    interests: candidate.interests,
    walk_m: candidate.walkM,
    fixed: false,
    rank: candidate.rank,
  };
}

/** Items a too-full day may leave out: stops, events and meals the planner chose. */
export const droppable = (slot: PlanSlot): boolean =>
  !slot.fixed && (slot.kind === 'stop' || slot.kind === 'event' || slot.kind === 'meal');

/** The order a too-full day leaves items out in: the lowest stops first, then events, then lunch, dinner last. */
function dropScore(slot: PlanSlot, order: ReadonlyMap<string, number>): number {
  const place = slot.ref ? (order.get(`${slot.ref.type}:${slot.ref.id}`) ?? 0) : 0;
  if (slot.kind === 'stop') return 3_000_000 + place;
  if (slot.kind === 'event') return 2_000_000 + place;
  return slot.meal === 'lunch' ? 1_000_000 : 500_000;
}

/** The item to leave out of a day that no longer keeps its times: the stop that cannot, else the lowest. */
function toDrop(slots: readonly PlanSlot[], why: Why, order: ReadonlyMap<string, number>): PlanSlot | null {
  const named =
    why.kind === 'late' ? [why.item.id] : why.kind === 'no_path' ? [why.to.id, why.from.id] : ([] as string[]);
  for (const id of named) {
    const slot = slots.find((s) => s.id === id);
    if (slot && droppable(slot) && slot.kind !== 'meal') return slot;
  }
  const ranked = slots.filter(droppable).sort((a, b) => dropScore(b, order) - dropScore(a, order));
  return ranked[0] ?? null;
}

/** A day being made. */
interface Draft {
  readonly date: string;
  readonly open: number;
  slots: PlanSlot[];
  /** Candidates that did not fit this day (a day only fills up, so they will not fit later either). */
  readonly tried: Set<string>;
}

/** Make a plan from the visitor's choices. */
export function makePlan(input: PlanInput): Plan {
  const { data, choices, now } = input;
  const settings = data.settings;
  const pace = choices.pace;
  const paceStops = settings.paces[pace].stops;
  const realWalk = rememberWalks(input.walk);
  const catalog = catalogOf(data, choices, now);
  const dates = planDates(choices);
  const nights = planNights(choices);
  const issues: PlanIssue[] = [];
  const budget = choices.budget_fils;
  const dayStart = minutesOf(choices.day_start);
  const dayEnd = minutesOf(choices.day_end);
  const firstDate = dates[0] as string;
  const lastDate = dates[dates.length - 1] as string;
  const arrival = choices.arrive.time === null ? null : minutesOf(choices.arrive.time);
  const leaving = choices.leave.time === null ? null : minutesOf(choices.leave.time);

  const offerMemo = new Map<string, readonly PlanOffer[]>();
  const offersOn = (candidate: Candidate, date: string, meal?: Meal): readonly PlanOffer[] => {
    const key = `${candidate.key}|${date}|${meal ?? ''}`;
    let offers = offerMemo.get(key);
    if (!offers) {
      offers = candidate.offers(date, meal);
      offerMemo.set(key, offers);
    }
    return offers;
  };

  // 1. The stay and transfers asked for, in the Petra City order, within the budget when it allows.
  const inOptions = choices.arrive.transfer ? catalog.transfers('arrive', firstDate) : [];
  const outOptions = choices.leave.transfer ? catalog.transfers('leave', lastDate) : [];
  // A stay whose check-in closes before the visitor reaches Petra is not planned.
  const shortestDrive = inOptions.length > 0 ? Math.min(...inOptions.map((t) => t.drive_min)) : 0;
  const reachPetra = arrival === null ? dayStart : arrival + shortestDrive;
  const stays = (choices.stay === 'find' ? catalog.stays(nights) : []).filter(
    (s) => s.check_in_until === null || s.check_in_until >= reachPetra,
  );
  // Every day starts and ends at the stay: one from which no stop is in reach on foot for the pace (there, the stop's own
  // walking and back) fits the plan less, so it comes after those that have one (fit first, then the order, Q286).
  const limitM = settings.paces[pace].km * 1000;
  const inReach = (at: Position): boolean =>
    catalog.candidates.some(
      (c) =>
        c.group !== 'event' && estimateWalk(at, c.at).length_m + c.walkM + estimateWalk(c.endAt, at).length_m <= limitM,
    );
  const reachable = new Set(stays.filter((s) => inReach(s.at)));
  const stayOptions = [...stays.filter((s) => reachable.has(s)), ...stays.filter((s) => !reachable.has(s))];
  if (choices.stay === 'find' && stayOptions.length === 0) issues.push({ kind: 'no_stay' });
  if (choices.arrive.transfer && inOptions.length === 0) issues.push({ kind: 'no_transfer', end: 'arrive' });
  if (choices.leave.transfer && outOptions.length === 0) issues.push({ kind: 'no_transfer', end: 'leave' });
  const cheapest = <T extends { readonly price_fils: number }>(list: readonly T[]): T | null =>
    list.reduce<T | null>((best, o) => (best === null || o.price_fils < best.price_fils ? o : best), null);
  const minIn = cheapest(inOptions)?.price_fils ?? 0;
  const minOut = cheapest(outOptions)?.price_fils ?? 0;
  const minStay = cheapest(stayOptions)?.price_fils ?? 0;
  let stay: StayOption | null;
  let transferIn: TransferOption | null;
  let transferOut: TransferOption | null;
  const overBudget = budget !== null && minStay + minIn + minOut > budget;
  if (overBudget) {
    issues.push({ kind: 'budget', needs_fils: minStay + minIn + minOut });
    stay = cheapest(stayOptions);
    transferIn = cheapest(inOptions);
    transferOut = cheapest(outOptions);
  } else {
    const within = (total: number) => budget === null || total <= budget;
    stay = stayOptions.find((s) => within(s.price_fils + minIn + minOut)) ?? null;
    const stayFils = stay?.price_fils ?? 0;
    transferIn = inOptions.find((t) => within(stayFils + t.price_fils + minOut)) ?? null;
    const inFils = transferIn?.price_fils ?? 0;
    transferOut = outOptions.find((t) => within(stayFils + inFils + t.price_fils)) ?? null;
  }
  let spent = (stay?.price_fils ?? 0) + (transferIn?.price_fils ?? 0) + (transferOut?.price_fils ?? 0);
  /** Paid stops fit what is left of the budget; none when even the stay and transfers pass it. */
  const affordable = (price: number | null): boolean =>
    price === null || budget === null || (!overBudget && spent + price <= budget);

  const base: Position | null = stay?.at ?? data.base;

  // 2. Each day's fixed items.
  const transferSlot = (id: string, option: TransferOption, pickup: number, end: 'arrive' | 'leave'): PlanSlot =>
    anchorSlot(
      id,
      end === 'arrive' ? 'transfer_in' : 'transfer_out',
      end === 'arrive' ? null : base,
      pickup,
      pickup,
      end === 'arrive' ? 'first' : 'last',
      {
        end_at: end === 'arrive' ? base : null,
        ref: option.ref,
        name: option.name,
        duration: option.drive_min,
        times: [pickup],
        booking: true,
        booked: true,
        price_fils: option.price_fils,
        version_id: option.vehicle_id,
        direction: option.direction,
        place: choices[end].place,
      },
    );

  const drafts: Draft[] = dates.map((date, index) => {
    const first = index === 0;
    const last = index === dates.length - 1;
    const slots: PlanSlot[] = [];
    let open: number;
    if (first) {
      if (transferIn && arrival !== null) {
        slots.push(transferSlot(`${date}:transfer_in`, transferIn, arrival, 'arrive'));
        open = Math.max(dayStart, arrival + transferIn.drive_min);
      } else {
        // Without a transfer that fits, the day is planned from the time given (the plan says so).
        const at = arrival ?? dayStart;
        slots.push(anchorSlot(`${date}:arrive`, 'arrive', base, at, at, 'first', { place: choices.arrive.place }));
        open = Math.max(dayStart, at);
      }
    } else {
      // Leaving before the day would start: the day starts then.
      open = last && leaving !== null ? Math.min(dayStart, leaving) : dayStart;
      if (last && stay) {
        const by = Math.min(open, stay.check_out_until);
        slots.push(
          anchorSlot(`${date}:check_out`, 'check_out', stay.at, by, stay.check_out_until, 'first', {
            ref: stay.ref,
            name: stay.name,
          }),
        );
        open = by;
      } else {
        slots.push(anchorSlot(`${date}:start`, 'start', base, open, open, 'first'));
      }
    }
    // The day's stops end by Finish (or once the visitor arrives, when later); dinner and events may follow, except on
    // the day they leave by then or are not sure when (Q298).
    if (!last || (leaving !== null && leaving > dayEnd)) {
      const backBy = Math.max(dayEnd, open);
      slots.push(anchorSlot(`${date}:back`, 'back', base, 0, backBy, 'back'));
    }
    if (last) {
      if (transferOut && leaving !== null) {
        slots.push(transferSlot(`${date}:transfer_out`, transferOut, leaving, 'leave'));
      } else {
        const at = leaving ?? Math.max(dayEnd, open);
        slots.push(anchorSlot(`${date}:leave`, 'leave', base, at, at, 'last', { place: choices.leave.place }));
      }
    }
    return { date, open, slots, tried: new Set<string>() };
  });

  const estimateCtx = (d: Draft): DayContext => ({ walk: estimateWalk, pace, settings, open: d.open });
  const realCtx = (d: Draft): DayContext => ({ walk: realWalk, pace, settings, open: d.open });
  /** Puts an item in a day with the guessed walks (`verify`: confirmed on the real paths); null, or why not. */
  const tryPlace = (d: Draft, slot: PlanSlot, verify = false): Why | null => {
    if (!verify) {
      const placed = placeInDay(d.slots, slot, estimateCtx(d));
      if (!placed.ok) return placed.why;
      d.slots = placed.fit.slots;
      return null;
    }
    const placed = placeChecked(d.slots, slot, estimateCtx(d), realCtx(d), VERIFY_POSITIONS);
    if (!placed.ok) return placed.why;
    d.slots = placed.fit.slots;
    return null;
  };

  // Check-in on the first day (the stay's whole price is on it), within the stay's check-in hours.
  const firstDraft = drafts[0] as Draft;
  if (stay) {
    const checkIn = anchorSlot(
      `${firstDate}:check_in`,
      'check_in',
      stay.at,
      stay.check_in_from,
      stay.check_in_until ?? MIDNIGHT,
      'any',
      {
        ref: stay.ref,
        name: stay.name,
        booked: true,
        price_fils: stay.price_fils,
        rooms: stay.rooms,
        nights: nights.length,
      },
    );
    if (tryPlace(firstDraft, checkIn) !== null) {
      issues.push({ kind: 'no_stay' });
      spent -= stay.price_fils;
      stay = null;
    }
  }

  // The visitor's own bookings (Q297): fixed stops at their times.
  for (const own of input.own ?? []) {
    const d = drafts.find((x) => x.date === own.date);
    if (!d) continue;
    const start = minutesOf(own.start);
    const end = own.end === null ? start : Math.max(start, minutesOf(own.end));
    const why = tryPlace(
      d,
      anchorSlot(`${own.date}:own:${own.code}`, 'own', own.at, start, start, 'any', {
        ref: own.ref,
        name: own.name,
        duration: end - start,
        times: [start],
        booking: true,
        code: own.code,
      }),
    );
    if (why) issues.push({ kind: 'own', code: own.code, name: own.name, why });
  }

  // 3. Lunch's time kept (its restaurant is chosen once the stops are in), then the stops, day by day in turns.
  for (const d of drafts) {
    tryPlace(
      d,
      anchorSlot(`${d.date}:lunch`, 'meal', null, minutesOf(settings.lunch.from), minutesOf(settings.lunch.to), 'day', {
        duration: settings.lunch.min,
        meal: 'lunch',
        fixed: false,
      }),
    );
  }

  const order = new Map(catalog.candidates.map((c, i) => [c.key, i]));
  const used = new Set<string>();
  const triedForTime = new Set<string>();
  const stopsIn = (d: Draft) => d.slots.filter(isPaceStop).length;
  const pool = catalog.candidates.filter((c) => c.group !== 'event');

  /** Puts the first candidate (in the order of choice) that fits a day; true when one went in. */
  const fillOne = (d: Draft, verify: boolean, tries = Number.POSITIVE_INFINITY): boolean => {
    let left = tries;
    const kinds = new Set(d.slots.filter(isPaceStop).flatMap((s) => (s.variety ? [s.variety] : [])));
    // First the types not on this day yet, then the rest.
    for (const pass of [0, 1]) {
      for (const candidate of pool) {
        if (used.has(candidate.key) || d.tried.has(candidate.key)) continue;
        const repeat = candidate.variety !== null && kinds.has(candidate.variety);
        if (repeat !== (pass === 1)) continue;
        const offers = offersOn(candidate, d.date).filter((o) => affordable(o.price_fils));
        if (offers.length === 0) continue;
        if (left <= 0) return false;
        left -= 1;
        let forTime = false;
        for (const offer of offers) {
          const why = tryPlace(d, slotOf(candidate, offer, d.date), verify);
          if (why === null) {
            used.add(candidate.key);
            spent += offer.price_fils ?? 0;
            return true;
          }
          if (why.kind !== 'closed' && why.kind !== 'open_end') forTime = true;
        }
        d.tried.add(candidate.key);
        if (forTime) triedForTime.add(candidate.key);
      }
    }
    return false;
  };

  for (let round = 0; round < paceStops; round += 1) {
    for (const d of drafts) if (stopsIn(d) < paceStops) fillOne(d, false);
  }

  // 4. Meals at the restaurant that serves them and adds the least walking (one not used yet first); an event.
  const usedRestaurants = new Set<string>();
  /**
   * The minutes a meal would wait for its hours after the item before it, the walk aside: lunch is not put first on a
   * morning that has stops to fill it (the day's first item at its own time, before "Leave by" moves it).
   */
  const idleBefore = (items: readonly PlanItem[], id: string, open: number): number => {
    const index = items.findIndex((i) => i.id === id);
    const meal = items[index];
    const prev = items[index - 1];
    if (!meal || !prev) return 0;
    const prevEnd = index === 1 ? prev.from + prev.duration : prev.end;
    return Math.max(0, meal.from - Math.max(open, prevEnd + keptFree(prev, meal, settings)));
  };
  /** Puts a meal in a day; null when it went in, or why no restaurant could (closed: none that serves it is open). */
  const mealAt = (d: Draft, meal: Meal): Why | null => {
    let miss: Why | null = null;
    for (const again of [false, true]) {
      let best: { slots: PlanSlot[]; cost: number; key: string } | null = null;
      for (const restaurant of catalog.restaurants) {
        if (usedRestaurants.has(restaurant.key) !== again) continue;
        for (const offer of offersOn(restaurant, d.date, meal)) {
          const slot = slotOf(restaurant, offer, d.date, meal);
          const { fits, why } = fitsInDay(d.slots, slot, estimateCtx(d));
          if (fits.length === 0) {
            if (why && why.kind !== 'closed') miss ??= why;
            continue;
          }
          // Where it adds the least walking and waiting.
          for (const fit of fits) {
            const cost = fit.cost + idleBefore(fit.items, slot.id, d.open);
            if (best === null || cost < best.cost) best = { slots: fit.slots, cost, key: restaurant.key };
          }
          break;
        }
      }
      if (best) {
        d.slots = best.slots;
        usedRestaurants.add(best.key);
        return null;
      }
    }
    return miss ?? { kind: 'closed' };
  };
  /** A meal no restaurant could take, and why: none open then, the day's walk, or the day's times. */
  const noMeal = (date: string, meal: Meal, why: Why): PlanIssue =>
    why.kind === 'walk_limit'
      ? { kind: 'no_meal', date, meal, why: 'walk' }
      : why.kind === 'closed'
        ? { kind: 'no_meal', date, meal }
        : { kind: 'no_meal', date, meal, why: 'time' };
  for (const d of drafts) {
    const kept = d.slots.find((s) => s.kind === 'meal' && s.ref === null);
    if (kept) {
      d.slots = d.slots.filter((s) => s !== kept);
      const why = mealAt(d, 'lunch');
      if (why) issues.push(noMeal(d.date, 'lunch', why));
    }
    // Dinner only on days with an evening that has its time.
    const dinnerTime = anchorSlot(
      `${d.date}:dinner`,
      'meal',
      null,
      minutesOf(settings.dinner.from),
      minutesOf(settings.dinner.to),
      'evening',
      { duration: settings.dinner.min, meal: 'dinner', fixed: false },
    );
    if (placeInDay(d.slots, dinnerTime, estimateCtx(d)).ok) {
      const why = mealAt(d, 'dinner');
      if (why) issues.push(noMeal(d.date, 'dinner', why));
    }
    for (const event of catalog.candidates) {
      if (event.group !== 'event' || used.has(event.key)) continue;
      const offer = offersOn(event, d.date)[0];
      if (offer && tryPlace(d, slotOf(event, offer, d.date)) === null) {
        used.add(event.key);
        break;
      }
    }
  }

  // 5. Every day timed on the real paths: what no longer fits is left out, and an unused stop may take its place.
  const days: PlanDay[] = drafts.map((d) => {
    const ctx = realCtx(d);
    for (;;) {
      const timed = timeDay(d.slots, ctx);
      if (timed.ok) break;
      const drop = toDrop(d.slots, timed.why, order);
      if (!drop) {
        // Only the visitor's own times are left: kept as they are, without the walks that could not be timed.
        issues.push({ kind: 'walks', date: d.date });
        const kept = timeDay(d.slots, { ...ctx, walk: () => NO_WALK });
        return { date: d.date, open: d.open, items: kept.ok ? kept.items : [], walk_m: 0 };
      }
      d.slots = d.slots.filter((s) => s.id !== drop.id);
      if (drop.ref) {
        const key = `${drop.ref.type}:${drop.ref.id}`;
        if (drop.kind === 'meal') usedRestaurants.delete(key);
        else used.delete(key);
        if (drop.kind === 'stop') triedForTime.add(key);
        spent -= drop.price_fils ?? 0;
      }
    }
    d.tried.clear();
    let more = true;
    while (more && stopsIn(d) < paceStops) more = fillOne(d, true, REFILL_TRIES);
    const timed = timeDay(d.slots, ctx);
    return timed.ok
      ? { date: d.date, open: d.open, items: timed.items, walk_m: timed.walk_m }
      : { date: d.date, open: d.open, items: [], walk_m: 0 };
  });

  // What matches but no day had time for: the ones that would have come before the plan's last stops.
  const placed = days.flatMap((d) => d.items.filter(isPaceStop));
  const inPlan = new Set(placed.flatMap((s) => (s.ref ? [`${s.ref.type}:${s.ref.id}`] : [])));
  const worst = Math.max(-1, ...[...inPlan].map((k) => order.get(k) ?? -1));
  const leftOut = catalog.candidates
    .filter((c) => triedForTime.has(c.key) && !inPlan.has(c.key) && (order.get(c.key) ?? 0) < worst)
    .slice(0, 3)
    .map((c) => ({ ref: c.ref, name: c.name }));

  return {
    version: PLAN_VERSION,
    choices,
    made_at: now.toISOString(),
    days,
    left_out: leftOut,
    issues,
    checked_at: null,
  };
}

// ── Reading a plan ─────────────────────────────────────────────────────────────────────────────────────────────────

/** The items Petra City books: the stay (on its check-in), transfers, tours and Things To Do. */
export const bookedItems = (plan: Pick<Plan, 'days'>): PlanItem[] =>
  plan.days.flatMap((d) => d.items.filter((i) => i.booked));

/** What Petra City books in the plan comes to, in fils (restaurants and the Petra entry ticket are never counted). */
export const planTotal = (plan: Pick<Plan, 'days'>): number =>
  bookedItems(plan).reduce((sum, i) => sum + (i.price_fils ?? 0), 0);

/** Every record in the plan (`type:id`) and the date it is on, for "In your plan · Day 3". */
export function planRefs(plan: Pick<Plan, 'days'>): Map<string, string> {
  const refs = new Map<string, string>();
  for (const day of plan.days) {
    for (const item of day.items) if (item.ref) refs.set(`${item.ref.type}:${item.ref.id}`, day.date);
  }
  return refs;
}
