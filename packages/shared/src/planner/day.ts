// One day of a trip plan in time (Stage G1; Mohamad, 2026-12-11, Q290–Q301): its items in order, each started as early
// as it can be after the one before has ended, the time kept free and the walk between them. A day whose times cannot
// all be kept is never saved (Q296): the reason says why, for the app to show.
import type { Position } from '../geo.ts';
import type { Pace, TripPlannerSettings } from '../settings.ts';
import type { CandidateGroup, Meal, PlanRef } from './catalog.ts';
import { legOf, samePoint } from './timing.ts';
import type { PlanLeg, WalkEstimate } from './timing.ts';

/** What an item of a day is. */
export type PlanItemKind =
  /** Reaching Petra on the first day without a transfer (Q298). */
  | 'arrive'
  /** The transfer to Petra: its pickup, then the drive. */
  | 'transfer_in'
  /** Leaving the stay (or the day's starting pin) in the morning. */
  | 'start'
  /** Leaving the stay on the last day. */
  | 'check_out'
  | 'check_in'
  /** A site, viewpoint, trail, tour or Things To Do listing: a pace stop (Q283). */
  | 'stop'
  | 'meal'
  | 'event'
  /** A booking the visitor already has (Q297): a fixed stop. */
  | 'own'
  /** Back at the stay (or the starting pin): the day's stops end here, by the visitor's Finish (Q294). */
  | 'back'
  /** Leaving Petra on the last day without a transfer. */
  | 'leave'
  /** The transfer from Petra. */
  | 'transfer_out';

/**
 * Where an item may go in its day: the first item, the daytime (before "back"), the evening (after it, for dinner and
 * events), either, "back" itself, or the last item.
 */
export type PlanRegion = 'first' | 'day' | 'evening' | 'any' | 'back' | 'last';

/** What the online check found for a booked item ("Check times and prices"). */
export interface SlotCheck {
  /** When (ISO). */
  readonly at: string;
  /** ok: free at its time; gone: no longer on Petra City or not taking bookings; full: its time is taken. */
  readonly state: 'ok' | 'gone' | 'full';
  /** Places left at its time (an activity, a transfer's cars), rooms left (a stay); null: not limited. */
  readonly left: number | null;
  /** Its time full: the next free start that day (minutes), or null. */
  readonly next: number | null;
  /** Its start before the check moved it to a free time that still fits the day. */
  readonly moved_from: number | null;
}

/** An item as a day keeps it before it is timed: what it is, where, how long, and when it may start. */
export interface PlanSlot {
  /** Unique in the plan. */
  readonly id: string;
  readonly kind: PlanItemKind;
  readonly ref: PlanRef | null;
  readonly name: string;
  readonly group: CandidateGroup | null;
  /** Kept apart in a day: an activity's type. */
  readonly variety: string | null;
  /** Where it starts and ends; null: no pin (a transfer's far end, a meal's time kept): no walk to or from it. */
  readonly at: Position | null;
  readonly end_at: Position | null;
  readonly duration: number;
  /** The earliest and latest start, in minutes from midnight; with set start times, the times. */
  readonly from: number;
  readonly to: number;
  readonly times: readonly number[] | null;
  readonly region: PlanRegion;
  /** A booking with a provider (the longer time kept free between two, Q295). */
  readonly booking: boolean;
  /** Petra City books it (it has a price for the party, in the budget). */
  readonly booked: boolean;
  readonly price_fils: number | null;
  /** An activity's version; a transfer's vehicle. */
  readonly version_id: string | null;
  readonly meal: Meal | null;
  /** An event with no end time (Q301): only the day's last item. */
  readonly open_end: boolean;
  /** The visitor's interests it matches, in their order. */
  readonly interests: readonly string[];
  /** Metres walked during it (a trail). */
  readonly walk_m: number;
  /** Set by the visitor's choices or bookings (the stay, transfers, own bookings): never swapped, moved or left out. */
  readonly fixed: boolean;
  /** Its place in the order of choice (0 first). */
  readonly rank: number;
  /** A stay's rooms and nights; a transfer's direction and the visitor's place; an own booking's code. */
  readonly rooms?: readonly { readonly room_id: string; readonly count: number; readonly extra_beds: number }[];
  readonly nights?: number;
  readonly direction?: 'out' | 'back';
  readonly place?: string;
  readonly code?: string;
  readonly check?: SlotCheck;
}

/** An item in time. */
export interface PlanItem extends PlanSlot {
  readonly start: number;
  readonly end: number;
  /** The walk to it from where the visitor was; null for the first item, or no walk. */
  readonly leg: PlanLeg | null;
}

/** An item named in a reason. */
export interface WhyItem {
  readonly id: string;
  readonly kind: PlanItemKind;
  readonly name: string;
  readonly meal: Meal | null;
}

/** Why a day's times cannot all be kept (Q296), for the app's words. */
export type Why =
  /** No path joins two items. */
  | { readonly kind: 'no_path'; readonly from: WhyItem; readonly to: WhyItem }
  /** An item could start only at `ready`, but must start by `latest` (its last start time, its hours, the day's end). */
  | { readonly kind: 'late'; readonly item: WhyItem; readonly ready: number; readonly latest: number }
  /** The day would walk more than the pace allows. */
  | { readonly kind: 'walk_limit'; readonly walk_m: number; readonly limit_m: number }
  /** Not open, not running, no time or no place left that day; or a meal no restaurant serves then. */
  | { readonly kind: 'closed' }
  /** An event with no end time can only be the day's last item. */
  | { readonly kind: 'open_end' }
  /** It does not take the group or the visitor's needs (wheelchair, stroller). */
  | { readonly kind: 'needs' }
  /** A tour or Things To Do listing that does not say how long it takes (Q292): never planned. */
  | { readonly kind: 'no_length' }
  /** Already in the plan. */
  | { readonly kind: 'in_plan'; readonly date: string }
  /** Set by the visitor's choices or bookings: it stays where it is. */
  | { readonly kind: 'fixed' }
  /** No longer on Petra City. */
  | { readonly kind: 'gone' };

export type Timed =
  | { readonly ok: true; readonly items: PlanItem[]; readonly walk_m: number }
  | { readonly ok: false; readonly why: Why };

/** How a day is timed: the walks, the pace, the numbers, and the earliest a stop may start (Q294, Q298). */
export interface DayContext {
  readonly walk: (from: Position, to: Position) => WalkEstimate | null;
  readonly pace: Pace;
  readonly settings: TripPlannerSettings;
  /** No stop starts before this (the visitor's Start, or later once they arrive). */
  readonly open: number;
}

const whyItem = (slot: PlanSlot): WhyItem => ({ id: slot.id, kind: slot.kind, name: slot.name, meal: slot.meal });

/** Leaving the stay or reaching Petra by oneself: nothing to keep time free after. */
const LEAVING: readonly PlanItemKind[] = ['start', 'arrive', 'check_out'];

/**
 * The time kept free after an item (Q295): longer between two bookings with providers, none after leaving the stay or
 * reaching Petra by oneself.
 */
export function keptFree(a: PlanSlot, b: PlanSlot, settings: TripPlannerSettings): number {
  if (a.booking && b.booking) return settings.between_bookings_min;
  return LEAVING.includes(a.kind) ? 0 : settings.after_stop_min;
}

/** Pace stops in a day (Q283): sites, viewpoints, trails and activities; meals, events and the rest come on top. */
export const isPaceStop = (slot: Pick<PlanSlot, 'kind'>): boolean => slot.kind === 'stop';

/**
 * The day in time: each item as early as it can be (an anchor's own time, a window's opening, the next set start time),
 * after the item before, the time kept free and the walk from where the visitor is. Fails at the first item that
 * cannot keep its time, at a gap no path joins, or when the day walks more than the pace allows.
 */
export function timeDay(slots: readonly PlanSlot[], ctx: DayContext): Timed {
  const items: PlanItem[] = [];
  let walkM = 0;
  let prev: PlanItem | null = null;
  // Where the visitor is: the last pin they reached (an item without one, such as a meal's kept time, leaves them there).
  let here: { readonly at: Position; readonly slot: PlanSlot } | null = null;
  for (const [index, slot] of slots.entries()) {
    if (slot.open_end && index !== slots.length - 1) return { ok: false, why: { kind: 'open_end' } };
    let ready = slot.from;
    let leg: PlanLeg | null = null;
    if (prev) {
      if (here && slot.at && !samePoint(here.at, slot.at)) {
        const walk = ctx.walk(here.at, slot.at);
        if (walk === null) return { ok: false, why: { kind: 'no_path', from: whyItem(here.slot), to: whyItem(slot) } };
        if (walk.length_m > 0) leg = legOf(walk, ctx.pace, ctx.settings);
      }
      walkM += leg?.length_m ?? 0;
      ready = Math.max(ready, prev.end + keptFree(prev, slot, ctx.settings) + (leg?.minutes ?? 0));
    }
    // The day's first item keeps its own time; no stop starts before the day opens.
    if (index > 0 && slot.region !== 'back' && slot.region !== 'last') ready = Math.max(ready, ctx.open);
    const start = slot.times ? slot.times.find((t) => t >= ready) : ready;
    if (start === undefined || start > slot.to) {
      return { ok: false, why: { kind: 'late', item: whyItem(slot), ready, latest: slot.to } };
    }
    walkM += slot.walk_m;
    const item: PlanItem = { ...slot, start, end: start + slot.duration, leg };
    items.push(item);
    prev = item;
    if (slot.end_at) here = { at: slot.end_at, slot };
  }
  const limit = ctx.settings.paces[ctx.pace].km * 1000;
  if (walkM > limit) return { ok: false, why: { kind: 'walk_limit', walk_m: Math.round(walkM), limit_m: limit } };
  return { ok: true, items: settleStart(items, ctx.settings), walk_m: Math.round(walkM) };
}

/**
 * The morning's first item shows when to leave (canvas: "Leave by 08:05"): as late as still makes the next item's time,
 * never before the day's own start, and never after the stay's check-out time.
 */
function settleStart(items: PlanItem[], settings: TripPlannerSettings): PlanItem[] {
  const [first, second] = items;
  if (!first || !second || (first.kind !== 'start' && first.kind !== 'check_out') || first.duration !== 0) return items;
  let latest = second.start - keptFree(first, second, settings) - (second.leg?.minutes ?? 0);
  if (first.kind === 'check_out') latest = Math.min(latest, first.to);
  if (latest <= first.start) return items;
  return [{ ...first, start: latest, end: latest }, ...items.slice(1)];
}

/** The positions an item may take in a day: after the first item, in its region. */
export function positionsFor(slots: readonly PlanSlot[], slot: Pick<PlanSlot, 'region' | 'open_end'>): number[] {
  const back = slots.findIndex((s) => s.region === 'back');
  const last = slots[slots.length - 1]?.region === 'last' ? slots.length - 1 : slots.length;
  const positions: number[] = [];
  if (slot.region === 'day' || slot.region === 'any') {
    for (let i = 1; i <= (back >= 0 ? back : last); i += 1) positions.push(i);
  }
  if ((slot.region === 'evening' || slot.region === 'any') && back >= 0) {
    for (let i = back + 1; i <= last; i += 1) positions.push(i);
  }
  // An event with no end time: only the very end (Q301), never before a last item such as leaving.
  if (slot.open_end) return positions.filter((i) => i === slots.length && last === slots.length);
  return positions;
}

/** The minutes walked between a day's items. */
export const legMinutes = (items: readonly PlanItem[]): number =>
  items.reduce((sum, i) => sum + (i.leg?.minutes ?? 0), 0);

/** A way an item fits in a day: the day's items with it, in time, and the minutes walked. */
export interface Fit {
  readonly slots: PlanSlot[];
  readonly items: PlanItem[];
  readonly walk_m: number;
  readonly cost: number;
}

/** How much a reason misses by, to tell the nearest miss (a later item a few minutes late beats a missing path). */
function missBy(why: Why): number {
  if (why.kind === 'late') return why.ready - why.latest;
  if (why.kind === 'walk_limit') return 100_000;
  if (why.kind === 'no_path') return 200_000;
  return 300_000;
}

/**
 * Every position where an item keeps every time, the least walking first (the earlier position when equal); with none,
 * the reason of the nearest miss.
 */
export function fitsInDay(
  slots: readonly PlanSlot[],
  slot: PlanSlot,
  ctx: DayContext,
): { readonly fits: Fit[]; readonly why: Why | null } {
  const fits: Fit[] = [];
  let why: Why | null = null;
  for (const index of positionsFor(slots, slot)) {
    const next = [...slots.slice(0, index), slot, ...slots.slice(index)];
    const timed = timeDay(next, ctx);
    if (timed.ok) fits.push({ slots: next, items: timed.items, walk_m: timed.walk_m, cost: legMinutes(timed.items) });
    else if (why === null || missBy(timed.why) < missBy(why)) why = timed.why;
  }
  // A stable sort keeps the earlier position first when the walking is equal.
  fits.sort((a, b) => a.cost - b.cost);
  return { fits, why: fits.length > 0 ? null : (why ?? { kind: 'closed' }) };
}

export type Placed = { readonly ok: true; readonly fit: Fit } | { readonly ok: false; readonly why: Why };

/** An item put where it adds the least walking among the positions that keep every time; or why it fits nowhere. */
export function placeInDay(slots: readonly PlanSlot[], slot: PlanSlot, ctx: DayContext): Placed {
  const { fits, why } = fitsInDay(slots, slot, ctx);
  const fit = fits[0];
  return fit ? { ok: true, fit } : { ok: false, why: why ?? { kind: 'closed' } };
}

/**
 * An item put in a day as the planner does it: the positions found with guessed walks, the best few confirmed on the real
 * paths (the guess is quick; the real paths are what the plan keeps).
 */
export function placeChecked(
  slots: readonly PlanSlot[],
  slot: PlanSlot,
  guess: DayContext,
  real: DayContext,
  tries: number,
): Placed {
  const { fits, why } = fitsInDay(slots, slot, guess);
  let realWhy: Why | null = null;
  for (const fit of fits.slice(0, tries)) {
    const timed = timeDay(fit.slots, real);
    if (timed.ok) {
      return {
        ok: true,
        fit: { slots: fit.slots, items: timed.items, walk_m: timed.walk_m, cost: legMinutes(timed.items) },
      };
    }
    realWhy ??= timed.why;
  }
  return { ok: false, why: realWhy ?? why ?? { kind: 'closed' } };
}
