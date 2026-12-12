// What a trip plan can be made of (Stage G1; Mohamad, 2026-12-10/11, Q284–Q286, Q290–Q301): only published records the
// phone has (the content pack), each with when it can be done on a day, how long it takes and its price for the party.
// Pure: the phone runs it offline, and the API can run the same checks again.
import { availabilityId } from '../availability.ts';
import type { PackAvailability } from '../availability.ts';
import { bookingRulesOf } from '../booking.ts';
import { startTimesOn, startsAtOf, stillBookable } from '../bookings.ts';
import type { HoursInput } from '../content.ts';
import type { Position } from '../geo.ts';
import { todayHours } from '../hours.ts';
import { MAX_STAY_ROOMS, TOUR_GUIDE_KIND } from '../model.ts';
import type { AvailabilityStatus } from '../model.ts';
import { petraCityOrder } from '../ranking.ts';
import type { PackRanking, RankedCategory, Rankable } from '../ranking.ts';
import { restaurantOf } from '../questions/restaurant.ts';
import { readyRooms } from '../questions/stay.ts';
import {
  agesWelcome,
  roomStayFils,
  stayBookableUntil,
  stayTakesBookings,
  suggestMix,
} from '../questions/stayBooking.ts';
import type { RoomOption } from '../questions/stayBooking.ts';
import { activityAnswersOf } from '../questions/tour.ts';
import { isBookedService, transportOf, vehicleReady } from '../questions/transport.ts';
import { stayOf } from '../questions/stay.ts';
import type { TripPlannerSettings } from '../settings.ts';
import { asksAges, childAgesOf, partyProblem, quoteOf, versionReady, versionsOf } from '../versions.ts';
import type { Party } from '../versions.ts';
import { guestsOf } from './choices.ts';
import type { TripChoices } from './choices.ts';
import { activitySubject, matchedInterests } from './interests.ts';
import type { InterestSubject, TripInterest } from './interests.ts';
import { MIDNIGHT, legOf, minutesOf } from './timing.ts';

/** A record as the pack carries it: its published fields and its id. */
export type PlanRecord = Readonly<Record<string, unknown>> & { readonly id: string };

/** The tables a plan's stops come from. */
export type PlanRefType = 'places' | 'activities' | 'amenities' | 'trails' | 'events';
export interface PlanRef {
  readonly type: PlanRefType;
  readonly id: string;
}
export const refKey = (ref: PlanRef): string => `${ref.type}:${ref.id}`;

/** What the planner reads from the phone's content pack. */
export interface PlannerData {
  readonly places: readonly PlanRecord[];
  readonly activities: readonly PlanRecord[];
  readonly amenities: readonly PlanRecord[];
  readonly trails: readonly PlanRecord[];
  readonly events: readonly PlanRecord[];
  /** The path network's points (a trail starts and ends at two of them), and its segments' stroller marks. */
  readonly nodes: ReadonlyMap<string, Position>;
  readonly edges: ReadonlyMap<string, { readonly stroller_ok: boolean | null }>;
  readonly interests: readonly TripInterest[];
  readonly availability: readonly PackAvailability[];
  readonly ranking: readonly PackRanking[];
  /** How many reviews each listing has (`type:id`), for the Petra City order's ties. */
  readonly reviews: ReadonlyMap<string, number>;
  /**
   * Where a day starts and ends without a planned stay: the pin stays' distances are measured from (Settings, Q228),
   * e.g. the Visitor Centre. Null: none set.
   */
  readonly base: Position | null;
  readonly settings: TripPlannerSettings;
}

/** What kind of stop it is: a pace stop (site, viewpoint, trail, activity), an event, or a restaurant for a meal. */
export type CandidateGroup = 'site' | 'viewpoint' | 'trail' | 'activity' | 'event' | 'restaurant';
export const PACE_GROUPS: readonly CandidateGroup[] = ['site', 'viewpoint', 'trail', 'activity'];

export type Meal = 'lunch' | 'dinner';

/** One way to do a stop on a day: how long, when it may start, its version and its price for the party. */
export interface PlanOffer {
  readonly duration: number;
  /** The earliest and latest start, in minutes from midnight. */
  readonly from: number;
  readonly to: number;
  /** Set start times (in order, within from–to); null: any minute of the window. */
  readonly times: readonly number[] | null;
  /** An activity's version (null: its first); a transfer's vehicle. */
  readonly version_id: string | null;
  /** For the whole party, in fils; null when Petra City does not book it. */
  readonly price_fils: number | null;
  /** An event with no end time (Q301): planned only as a day's last stop. */
  readonly open_end: boolean;
}

/** Something the planner may put in a day. */
export interface Candidate {
  readonly key: string;
  readonly ref: PlanRef;
  readonly name: string;
  readonly group: CandidateGroup;
  /** Kept apart in a day (two cooking classes are not planned the same day): an activity's type. */
  readonly variety: string | null;
  /** Where it starts (an activity's meeting point) and where it ends (a trail's end, a tour that ends elsewhere). */
  readonly at: Position;
  readonly endAt: Position;
  /** The visitor's interests it matches, in their order (the card's reasons). */
  readonly interests: readonly string[];
  /** Petra City books it (a tour or Things To Do listing taking bookings). */
  readonly booked: boolean;
  /** Its place in the Petra City order of its category (0 first). */
  readonly rank: number;
  readonly recommended: boolean;
  /** Metres walked during it (a trail's length): they count in the day's walking. */
  readonly walkM: number;
  /** Ways to do it on a date (a meal's restaurant: for that meal). */
  readonly offers: (date: string, meal?: Meal) => readonly PlanOffer[];
}

/** A place to stay that takes the party for the plan's nights (Stage F9's rules). */
export interface StayOption {
  readonly ref: PlanRef;
  readonly name: string;
  readonly at: Position;
  readonly rank: number;
  readonly check_in_from: number;
  readonly check_in_until: number | null;
  readonly check_out_until: number;
  readonly rooms: readonly { readonly room_id: string; readonly count: number; readonly extra_beds: number }[];
  readonly price_fils: number;
}

/** A transfer to or from Petra that fits the visitor's place, pickup time and party (Stage F7's rules, Q158). */
export interface TransferOption {
  readonly ref: PlanRef;
  readonly name: string;
  readonly rank: number;
  /** The listing's direction used: from → to (out), or to → from (back) for a listing running both ways. */
  readonly direction: 'out' | 'back';
  readonly drive_min: number;
  readonly vehicle_id: string;
  readonly price_fils: number;
}

const english = (value: unknown): string =>
  typeof value === 'string'
    ? value
    : (((value as { en?: unknown } | null | undefined)?.en as string | undefined) ?? '');
const position = (value: unknown): Position | null =>
  Array.isArray(value) && value.length === 2 && typeof value[0] === 'number' && typeof value[1] === 'number'
    ? [value[0], value[1]]
    : null;

/** When a record is open on a date: its hours, closed, or not known. Hours past midnight run to midnight. */
export function hoursOn(
  hours: HoursInput | null | undefined,
  date: string,
): { readonly open: number; readonly close: number } | 'closed' | null {
  const today = todayHours(hours, startsAtOf(date, '12:00'));
  if (today.state === 'closed') return 'closed';
  if (today.state !== 'open') return null;
  const open = minutesOf(today.open);
  const close = minutesOf(today.close);
  return { open, close: close <= open ? MIDNIGHT : close };
}

/**
 * Who's coming, as one listing counts them (as when booking it, Q157, Q197): with its children's ages asked, children
 * of those ages are children, younger ones infants and older ones adults; otherwise everyone counts as a guest.
 */
export function partyFor(
  record: Readonly<Record<string, unknown>>,
  choices: Pick<TripChoices, 'adults' | 'children'>,
): { readonly party: Party; readonly agesAsked: boolean } {
  const versions = versionsOf(record);
  const ages = childAgesOf(record);
  if (!ages || !asksAges(versions, ages)) {
    return { party: { adults: guestsOf(choices), children: 0, infants: 0 }, agesAsked: false };
  }
  let adults = choices.adults;
  let children = 0;
  let infants = 0;
  for (const age of choices.children) {
    if (age < ages.from) infants += 1;
    else if (age <= ages.to) children += 1;
    else adults += 1;
  }
  return { party: { adults, children, infants }, agesAsked: true };
}

/** It takes the visitor's needs: a wheelchair, a stroller. */
export const fitsNeeds = (
  choices: Pick<TripChoices, 'wheelchair' | 'stroller'>,
  record: Readonly<Record<string, unknown>>,
): boolean => (!choices.wheelchair || record.wheelchair === true) && (!choices.stroller || record.stroller === true);

/**
 * Q292: a tour or Things To Do listing is planned only when it says how long it takes: its own How long, or a bookable
 * version's when Petra City books it.
 */
export function hasLength(activity: Readonly<Record<string, unknown>>): boolean {
  const versions = versionsOf(activity);
  if (bookingRulesOf(activity) !== null && versions.some(versionReady)) {
    return versions.some((v) => versionReady(v) && (v.duration_min ?? 0) > 0);
  }
  return typeof activity.duration_min === 'number' && activity.duration_min > 0;
}

/** Words for matching a typed place with a transfer's ends: small letters, no marks, the small words left out. */
const STOP_WORDS = new Set(['the', 'of', 'to', 'from', 'and', 'in', 'at', 'a', 'an', 'or']);
function wordsOf(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter((w) => w.length > 0 && !STOP_WORDS.has(w));
}

/** A typed place names a transfer's end: every word of one is in the other ("Queen Alia Airport" and "Queen Alia International Airport"). */
export function samePlaceWords(typed: string, end: string): boolean {
  const a = wordsOf(typed);
  const b = wordsOf(end);
  if (a.length === 0 || b.length === 0) return false;
  return a.every((w) => b.includes(w)) || b.every((w) => a.includes(w));
}

/** Everything the planner may use for a visitor's choices: candidates, stays and transfers, in their order. */
export interface Catalog {
  readonly candidates: readonly Candidate[];
  readonly restaurants: readonly Candidate[];
  readonly stays: (nights: readonly string[]) => StayOption[];
  readonly transfers: (end: 'arrive' | 'leave', date: string) => TransferOption[];
  /** The order of choice (Q286): interest match first, then the Petra City order, Recommended first when equal. */
  readonly compare: (a: Candidate, b: Candidate) => number;
}

/** The Petra City order of one category's records: index by `type:id`. */
function rankIndex(
  category: RankedCategory | null,
  type: PlanRefType,
  records: readonly PlanRecord[],
  data: PlannerData,
  at: Date,
): Map<string, number> {
  const facts = new Map(data.ranking.map((r) => [r.id, r]));
  const items: Rankable[] = records.map((r) => {
    const key = `${type}:${r.id}`;
    const f = facts.get(key);
    return {
      key,
      name: english(r.name ?? r.title),
      reviews: data.reviews.get(key) ?? 0,
      recommended: r.recommended === true,
      facts: f
        ? {
            rating: f.rating,
            quality: f.quality,
            reliability: f.reliability,
            first_published_at: f.first_published_at,
          }
        : null,
    };
  });
  if (category) return new Map(petraCityOrder(category, items, at).map((r, i) => [r.item.key, i]));
  // Sites, viewpoints, trails and events keep their own order: Mohamad's Recommended first, then A to Z.
  const sorted = [...items].sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    const na = a.name.toLowerCase();
    const nb = b.name.toLowerCase();
    if (na !== nb) return na < nb ? -1 : 1;
    return a.key < b.key ? -1 : 1;
  });
  return new Map(sorted.map((item, i) => [item.key, i]));
}

export interface CatalogOptions {
  /** Keep records whatever the interests (a stop the visitor adds from their saved places or a search). */
  readonly anyInterest?: boolean;
}

/**
 * The catalog for a visitor's choices at a moment: only what fits their needs and matches one of their interests (Q286);
 * restaurants for meals, stays and transfers whatever the interests.
 */
export function catalogOf(data: PlannerData, choices: TripChoices, now: Date, options: CatalogOptions = {}): Catalog {
  const settings = data.settings;
  const marks = new Map<string, Readonly<Record<string, AvailabilityStatus>>>(
    data.availability.map((a) => [a.id, a.days]),
  );
  const marked = (type: 'places' | 'activities' | 'amenities', id: string, date: string): boolean =>
    marks.get(availabilityId(type, id))?.[date] !== undefined;
  const needsFit = (record: Readonly<Record<string, unknown>>): boolean => fitsNeeds(choices, record);
  const matched = (subject: InterestSubject) => matchedInterests(data.interests, choices.interests, subject);
  /** Kept: it matches an interest, or any record is wanted. */
  const wanted = (interests: readonly string[]): boolean => interests.length > 0 || options.anyInterest === true;
  const bookUntil = (record: Readonly<Record<string, unknown>>): number =>
    typeof record.book_until_hours === 'number' ? record.book_until_hours : 0;

  const candidates: Candidate[] = [];
  const restaurants: Candidate[] = [];

  // ── Places: Archaeological Sites and Viewpoints (a time at the place), restaurants (meals) ─────────────────────────
  const placeRank = {
    landmark: rankIndex(
      null,
      'places',
      data.places.filter((p) => p.category === 'landmark'),
      data,
      now,
    ),
    nature_viewpoint: rankIndex(
      null,
      'places',
      data.places.filter((p) => p.category === 'nature_viewpoint'),
      data,
      now,
    ),
    food: rankIndex(
      'restaurants',
      'places',
      data.places.filter((p) => p.category === 'food'),
      data,
      now,
    ),
  };
  for (const place of data.places) {
    const at = position(place.location);
    if (!at || !needsFit(place)) continue;
    const key = `places:${place.id}`;
    const ref: PlanRef = { type: 'places', id: place.id };
    const name = english(place.name);
    const recommended = place.recommended === true;
    if (place.category === 'landmark' || place.category === 'nature_viewpoint') {
      const site = place.category === 'landmark';
      const interests = matched({ category: site ? 'archaeological_sites' : 'viewpoints' });
      if (!wanted(interests)) continue;
      const own = typeof place.visit_min === 'number' && place.visit_min > 0 ? place.visit_min : null;
      const duration = own ?? (site ? settings.site_min : settings.viewpoint_min);
      candidates.push({
        key,
        ref,
        name,
        group: site ? 'site' : 'viewpoint',
        variety: null,
        at,
        endAt: at,
        interests,
        booked: false,
        rank: (site ? placeRank.landmark : placeRank.nature_viewpoint).get(key) ?? 0,
        recommended,
        walkM: 0,
        offers: (date) => {
          // Hours not entered: no limit is known, the visitor's day decides (nothing is invented).
          const hours = hoursOn(place.hours as HoursInput | null, date);
          if (hours === 'closed') return [];
          const from = hours ? hours.open : 0;
          const to = (hours ? hours.close : MIDNIGHT) - duration;
          return to < from
            ? []
            : [{ duration, from, to, times: null, version_id: null, price_fils: null, open_end: false }];
        },
      });
    } else if (place.category === 'food') {
      // A meal (Q293, Q300): a restaurant that serves it and is open for all of it, with its hours known.
      const meals = restaurantOf(place)?.meals ?? [];
      restaurants.push({
        key,
        ref,
        name,
        group: 'restaurant',
        variety: null,
        at,
        endAt: at,
        interests: matched({ category: 'restaurants' }),
        booked: false,
        rank: placeRank.food.get(key) ?? 0,
        recommended,
        walkM: 0,
        offers: (date, meal) => {
          if (!meal || !meals.includes(meal)) return [];
          const hours = hoursOn(place.hours as HoursInput | null, date);
          if (!hours || hours === 'closed') return [];
          const window = settings[meal];
          const from = Math.max(minutesOf(window.from), hours.open);
          const to = Math.min(minutesOf(window.to), hours.close - window.min);
          return to < from
            ? []
            : [{ duration: window.min, from, to, times: null, version_id: null, price_fils: null, open_end: false }];
        },
      });
    }
  }

  // ── Trails: their own walk at the visitor's pace (Q291) ────────────────────────────────────────────────────────────
  const trailRank = rankIndex(null, 'trails', data.trails, data, now);
  for (const trail of data.trails) {
    const start = typeof trail.start_node_id === 'string' ? data.nodes.get(trail.start_node_id) : undefined;
    const end = typeof trail.end_node_id === 'string' ? data.nodes.get(trail.end_node_id) : undefined;
    const length = typeof trail.length_m === 'number' ? trail.length_m : null;
    if (!start || !end || !length || length <= 0) continue;
    // A trail that needs a guide is not planned alone; no trail is marked for wheelchairs.
    if (trail.needs_guide === true || choices.wheelchair) continue;
    if (choices.stroller) {
      const segments = Array.isArray(trail.segments) ? (trail.segments as { edge_id?: unknown }[]) : [];
      const ok =
        segments.length > 0 &&
        segments.every((s) => typeof s.edge_id === 'string' && data.edges.get(s.edge_id)?.stroller_ok === true);
      if (!ok) continue;
    }
    const interests = matched({ category: 'trails', id: trail.id });
    if (!wanted(interests)) continue;
    const ascent = typeof trail.ascent_m === 'number' ? trail.ascent_m : null;
    const duration = legOf({ length_m: length, ascent_m: ascent, unchecked_m: 0 }, choices.pace, settings).minutes;
    const key = `trails:${trail.id}`;
    candidates.push({
      key,
      ref: { type: 'trails', id: trail.id },
      name: english(trail.name),
      group: 'trail',
      variety: null,
      at: start,
      endAt: end,
      interests,
      booked: false,
      rank: trailRank.get(key) ?? 0,
      recommended: trail.recommended === true,
      walkM: length,
      offers: () => [
        {
          duration,
          from: 0,
          to: MIDNIGHT - duration,
          times: null,
          version_id: null,
          price_fils: null,
          open_end: false,
        },
      ],
    });
  }

  // ── Tours and Things To Do (Q292: only with How long) ──────────────────────────────────────────────────────────────
  const tours = data.activities.filter((a) => a.kind === TOUR_GUIDE_KIND);
  const things = data.activities.filter((a) => a.kind !== TOUR_GUIDE_KIND);
  const activityRank = new Map([
    ...rankIndex('tour_guides', 'activities', tours, data, now),
    ...rankIndex('things_to_do', 'activities', things, data, now),
  ]);
  for (const activity of data.activities) {
    const at = position(activity.location);
    if (!at || !needsFit(activity)) continue;
    const kind = typeof activity.kind === 'string' ? activity.kind : '';
    const interests = matched(activitySubject(kind));
    if (!wanted(interests)) continue;
    const answers = activityAnswersOf(activity);
    const endAt =
      (answers?.end === 'elsewhere' ? position(answers.end_location) : null) ??
      (answers?.venue === 'elsewhere' ? position(answers.venue_location) : null) ??
      at;
    const rules = bookingRulesOf(activity);
    const versions = versionsOf(activity);
    const booked = rules !== null && versions.some(versionReady);
    const { party, agesAsked } = partyFor(activity, choices);
    const hours = activity.hours as HoursInput | null;
    const key = `activities:${activity.id}`;
    const ownDuration = typeof activity.duration_min === 'number' ? activity.duration_min : null;
    // Q292: without How long (its own, or a bookable version's) it is never planned.
    if (!hasLength(activity)) continue;
    candidates.push({
      key,
      ref: { type: 'activities', id: activity.id },
      name: english(activity.title),
      group: 'activity',
      variety: kind === TOUR_GUIDE_KIND ? 'tour_guides' : kind,
      at,
      endAt,
      interests,
      booked,
      rank: activityRank.get(key) ?? 0,
      recommended: activity.recommended === true,
      walkM: 0,
      offers: (date) => {
        if (marked('activities', activity.id, date)) return [];
        if (!booked || !rules) {
          // Not booked in the app (Petra City's own): when it runs, for how long.
          if (!ownDuration || ownDuration <= 0) return [];
          const open = hoursOn(hours, date);
          if (!open || open === 'closed') return [];
          const to = open.close - ownDuration;
          return to < open.open
            ? []
            : [
                {
                  duration: ownDuration,
                  from: open.open,
                  to,
                  times: null,
                  version_id: null,
                  price_fils: null,
                  open_end: false,
                },
              ];
        }
        const offers: PlanOffer[] = [];
        for (const v of versions) {
          if (!versionReady(v) || !v.duration_min || v.duration_min <= 0) continue;
          if (partyProblem(v, party, agesAsked) !== null) continue;
          const quote = quoteOf(v, party, agesAsked);
          if (!quote || (v.places !== null && quote.places > v.places)) continue;
          const times = startTimesOn({ timing: rules.timing, start_times: v.start_times }, hours, v.duration_min, date)
            .filter((t) => stillBookable(startsAtOf(date, t), rules.book_until_hours ?? 0, now))
            .map(minutesOf)
            .filter((m) => m + (v.duration_min ?? 0) <= MIDNIGHT);
          const first = times[0];
          const last = times[times.length - 1];
          if (first === undefined || last === undefined) continue;
          offers.push({
            duration: v.duration_min,
            from: first,
            to: last,
            times,
            version_id: v.id,
            price_fils: quote.total_fils,
            open_end: false,
          });
        }
        return offers;
      },
    });
  }

  // ── Events on their dates (Q301: one with no end time only as a day's last stop) ───────────────────────────────────
  const placeAt = new Map(data.places.map((p) => [p.id, position(p.location)]));
  const eventRank = rankIndex(null, 'events', data.events, data, now);
  for (const event of data.events) {
    const at = position(event.location) ?? (typeof event.place_id === 'string' ? placeAt.get(event.place_id) : null);
    if (!at) continue;
    const interests = matched({ category: 'events' });
    if (!wanted(interests)) continue;
    const key = `events:${event.id}`;
    candidates.push({
      key,
      ref: { type: 'events', id: event.id },
      name: english(event.title),
      group: 'event',
      variety: null,
      at,
      endAt: at,
      interests,
      booked: false,
      rank: eventRank.get(key) ?? 0,
      recommended: event.recommended === true,
      walkM: 0,
      offers: (date) => {
        const times = eventTimesOn(event, date);
        if (!times) return [];
        const duration = times.end === null ? 0 : times.end - times.start;
        if (times.end !== null && duration <= 0) return [];
        return [
          {
            duration,
            from: times.start,
            to: times.start,
            times: [times.start],
            version_id: null,
            price_fils: null,
            open_end: times.end === null,
          },
        ];
      },
    });
  }

  // ── Places to stay and transfers ───────────────────────────────────────────────────────────────────────────────────
  const stayRecords = data.places.filter((p) => p.category === 'accommodation');
  const stayRank = rankIndex('accommodation', 'places', stayRecords, data, now);
  const stays = (nights: readonly string[]): StayOption[] => {
    const first = nights[0];
    if (first === undefined) return [];
    const options: StayOption[] = [];
    for (const place of stayRecords) {
      const at = position(place.location);
      const answers = stayOf(place);
      if (!at || !answers || !stayTakesBookings(answers)) continue;
      if (choices.wheelchair && place.wheelchair !== true) continue;
      if (!agesWelcome(answers, choices.children)) continue;
      if (nights.some((n) => marked('places', place.id, n))) continue;
      if (stayBookableUntil(first, answers, bookUntil(place)).getTime() <= now.getTime()) continue;
      // Rooms left are known only online (the check): offline every room of a type counts.
      const roomOptions: RoomOption[] = readyRooms(answers)
        .filter((room) => room.min_nights === null || room.min_nights <= nights.length)
        .flatMap((room) => {
          const stayFils = roomStayFils(room, nights);
          return stayFils === null
            ? []
            : [{ room, left: room.count ?? 0, stayFils, extraBedFils: room.extra_bed_fils }];
        });
      let mix: ReturnType<typeof suggestMix> = null;
      for (let rooms = 1; rooms <= MAX_STAY_ROOMS && mix === null; rooms += 1) {
        mix = suggestMix(roomOptions, { adults: choices.adults, ages: choices.children }, rooms);
      }
      if (!mix || answers.check_in_from === null || answers.check_out_until === null) continue;
      options.push({
        ref: { type: 'places', id: place.id },
        name: english(place.name),
        at,
        rank: stayRank.get(`places:${place.id}`) ?? 0,
        check_in_from: minutesOf(answers.check_in_from),
        check_in_until: answers.check_in_until === null ? null : minutesOf(answers.check_in_until),
        check_out_until: minutesOf(answers.check_out_until),
        rooms: mix.picks,
        price_fils: mix.total_fils,
      });
    }
    return options.sort((a, b) => a.rank - b.rank);
  };

  const transferRecords = data.amenities.filter((a) => a.type === 'transport');
  const transferRank = rankIndex('transportation', 'amenities', transferRecords, data, now);
  const transfers = (end: 'arrive' | 'leave', date: string): TransferOption[] => {
    const asked = choices[end];
    if (!asked.transfer || asked.time === null) return [];
    const options: TransferOption[] = [];
    for (const record of transferRecords) {
      const answers = transportOf(record);
      const rules = bookingRulesOf(record);
      // One-way transfers (a return the same day is not planned yet).
      if (!answers || !rules || answers.service !== 'one_way' || !isBookedService(answers.service)) continue;
      if (answers.drive_min === null || marked('amenities', record.id, date)) continue;
      const from = english(answers.from);
      const to = english(answers.to);
      // To Petra from the typed place, or from Petra to it; the other way only when the listing runs both ways.
      const direction: 'out' | 'back' | null =
        end === 'arrive'
          ? samePlaceWords(asked.place, from)
            ? 'out'
            : answers.both_ways === true && samePlaceWords(asked.place, to)
              ? 'back'
              : null
          : samePlaceWords(asked.place, to)
            ? 'out'
            : answers.both_ways === true && samePlaceWords(asked.place, from)
              ? 'back'
              : null;
      if (direction === null) continue;
      const pickups = startTimesOn(rules, record.hours as HoursInput | null, null, date);
      if (!pickups.includes(asked.time)) continue;
      if (!stillBookable(startsAtOf(date, asked.time), rules.book_until_hours ?? 0, now)) continue;
      const guests = guestsOf(choices);
      const vehicle = (answers.vehicles ?? [])
        .filter((v) => vehicleReady(v) && (v.seats ?? 0) >= guests && (!choices.wheelchair || v.wheelchair))
        .sort((a, b) => (a.price_fils ?? 0) - (b.price_fils ?? 0))[0];
      if (!vehicle || vehicle.price_fils === null) continue;
      options.push({
        ref: { type: 'amenities', id: record.id },
        name: english(record.name),
        rank: transferRank.get(`amenities:${record.id}`) ?? 0,
        direction,
        drive_min: answers.drive_min,
        vehicle_id: vehicle.id,
        price_fils: vehicle.price_fils,
      });
    }
    return options.sort((a, b) => a.rank - b.rank);
  };

  const compare = (a: Candidate, b: Candidate): number => {
    if (a.interests.length !== b.interests.length) return b.interests.length - a.interests.length;
    if (a.rank !== b.rank) return a.rank - b.rank;
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    const ga = PACE_GROUPS.indexOf(a.group);
    const gb = PACE_GROUPS.indexOf(b.group);
    if (ga !== gb) return ga - gb;
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  };

  return {
    candidates: candidates.sort(compare),
    restaurants: restaurants.sort((a, b) => a.rank - b.rank || (a.key < b.key ? -1 : 1)),
    stays,
    transfers,
    compare,
  };
}

/** An event's start and end on a date, in minutes; null when it is not on that day (or has no time). */
export function eventTimesOn(
  event: Readonly<Record<string, unknown>>,
  date: string,
): { readonly start: number; readonly end: number | null } | null {
  const rule = event.recurrence as
    | {
        freq?: string;
        days?: string[];
        from?: string | null;
        until?: string | null;
        start_time?: string;
        end_time?: string | null;
      }
    | null
    | undefined;
  if (rule && typeof rule.start_time === 'string') {
    if (rule.from && date < rule.from) return null;
    if (rule.until && date > rule.until) return null;
    const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${date}T12:00:00Z`).getUTCDay()] ?? '';
    if (rule.freq !== 'daily' && !(rule.days ?? []).includes(day)) return null;
    const start = minutesOf(rule.start_time);
    const end = typeof rule.end_time === 'string' ? minutesOf(rule.end_time) : null;
    return { start, end: end !== null && end > start ? end : null };
  }
  if (typeof event.starts_at !== 'string') return null;
  const startsAt = new Date(event.starts_at);
  if (Number.isNaN(startsAt.getTime())) return null;
  const local = (at: Date) => {
    // Petra keeps UTC+3 all year (hours.ts).
    const shifted = new Date(at.getTime() + 3 * 60 * 60 * 1000).toISOString();
    return { date: shifted.slice(0, 10), minutes: minutesOf(shifted.slice(11, 16)) };
  };
  const start = local(startsAt);
  if (start.date !== date) return null;
  let end: number | null = null;
  if (typeof event.ends_at === 'string') {
    const ends = local(new Date(event.ends_at));
    // Ending another day: its end on this day is not known.
    end = ends.date === date && ends.minutes > start.minutes ? ends.minutes : null;
  }
  return { start: start.minutes, end };
}
