// A plan in words (Stage G1, the G canvas boards 5–11): times, lengths, walks, prices and why a change does not fit.
// Every number comes from the plan (made from our data, Q279); nothing here invents one.
import type { TFunction } from 'i18next';
import { clockOf, formatJod, guestsOf, planDates } from '@petra-city/shared';
import type { DayRoom, Plan, PlanItem, PlanLeg, TripChoices, Why, WhyItem } from '@petra-city/shared';
import { formatDistance } from '../content/text';
import { shortDate } from '../ui/calendar';

/** A number kept on one line with the word after it ("45 min", "96 JOD"): never "45" at a line's end, "min" below. */
export const keepUnits = (text: string): string => text.replace(/(\d) (?=\S)/g, '$1 ');

/** Short words kept on one line ("pay there"). */
export const together = (text: string): string => text.replace(/ /g, ' ');

/** A distance in a sentence, kept on one line ("8.4 km"). */
const distance = (m: number): string => keepUnits(formatDistance(m));

/** "3 h", "45 min", "1 h 05 min". */
export function lengthWords(minutes: number, t: TFunction): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return keepUnits(t('plan.min', { m }));
  return keepUnits(m === 0 ? t('plan.hours', { h }) : t('plan.hoursMinutes', { h, m: String(m).padStart(2, '0') }));
}

/** "60 JOD". */
export const jod = (fils: number, t: TFunction): string => keepUnits(t('plan.jod', { price: formatJod(fils) }));

/** "08:30–11:30"; an event with no end time keeps its start only. */
export const timeRange = (item: Pick<PlanItem, 'start' | 'end' | 'open_end'>): string =>
  item.open_end || item.end === item.start ? clockOf(item.start) : `${clockOf(item.start)}–${clockOf(item.end)}`;

/** "about 15 min · 1.0 km · ↑ 10 m" (the climb left out when a segment has no recorded figure, as Go). */
export function legWords(leg: PlanLeg, t: TFunction): string {
  const parts = [t('plan.about', { time: lengthWords(leg.minutes, t) }), formatDistance(leg.length_m)];
  if (leg.ascent_m !== null && leg.ascent_m >= 5) parts.push(t('plan.up', { m: Math.round(leg.ascent_m) }));
  return parts.join(' · ');
}

/** "Sat 12 – Mon 14 Dec" or "Fri 15 Jan". */
export function datesWords(choices: Pick<TripChoices, 'start' | 'days'>): string {
  const dates = planDates(choices);
  const first = dates[0] ?? choices.start;
  const last = dates[dates.length - 1] ?? first;
  return first === last ? shortDate(first) : `${shortDate(first)} – ${shortDate(last)}`;
}

/** "2 adults, 1 child". */
export function partyWords(choices: Pick<TripChoices, 'adults' | 'children'>, t: TFunction): string {
  const adults = t('plan.adults', { count: choices.adults });
  return choices.children.length === 0
    ? adults
    : `${adults}, ${t('plan.children', { count: choices.children.length })}`;
}

/** A plan's name: "3 days in Petra", "Day visit". */
export const planName = (plan: Pick<Plan, 'choices'>, t: TFunction): string =>
  plan.choices.days === 1 ? t('plan.dayVisit') : t('plan.daysIn', { count: plan.choices.days });

/** "Sat 12 – Mon 14 Dec · 2 adults, 1 child". */
export const planLine = (plan: Pick<Plan, 'choices'>, t: TFunction): string =>
  `${datesWords(plan.choices)} · ${partyWords(plan.choices, t)}`;

/** Everyone who comes, in words: "3 guests". */
export const guestsWords = (choices: Pick<TripChoices, 'adults' | 'children'>, t: TFunction): string =>
  t('plan.guests', { count: guestsOf(choices) });

/** An item named in a sentence: its name, or what it is ("lunch", "your check-in"). */
function itemWords(item: WhyItem, t: TFunction): string {
  if (item.kind === 'meal' && item.meal) return t(`plan.meal.${item.meal}`).toLowerCase();
  return item.name || t(`plan.kind.${item.kind}`);
}

/** Why a change cannot be made, in the visitor's words (Q296: nothing is changed). */
export function whyWords(why: Why, t: TFunction): string {
  switch (why.kind) {
    case 'late':
      return t('plan.why.late', {
        name: itemWords(why.item, t),
        ready: clockOf(why.ready),
        latest: clockOf(why.latest),
      });
    case 'no_path':
      return t('plan.why.noPath', { from: itemWords(why.from, t), to: itemWords(why.to, t) });
    case 'walk_limit':
      return t('plan.why.walkLimit', { walk: distance(why.walk_m), limit: distance(why.limit_m) });
    case 'in_plan':
      return t('plan.why.inPlan', { date: shortDate(why.date) });
    default:
      return t(`plan.why.${why.kind}`);
  }
}

/**
 * The card under a day with room for no more stops: why (no time left, the pace's walking, the day's walking, every
 * stop too far, nothing open or in reach, or everything that matches already planned), and the choice that would make
 * room: a step of the plan's choices, or none when it is a change on the plan itself (move or remove a stop).
 */
export function shortDayWords(
  room: Exclude<DayRoom, { state: 'room' }>,
  leaving: string | null,
  stay: TripChoices['stay'],
  t: TFunction,
): { title: string; text: string; action: { label: string; step: string } | null } {
  const interests = { label: t('plan.short.changeInterests'), step: 'interests' };
  const title = leaving ? t('plan.short.leaving', { time: leaving }) : t('plan.short.title');
  switch (room.state) {
    case 'none':
      return { title: t('plan.short.noneTitle'), text: t('plan.short.none'), action: interests };
    case 'time':
      return leaving
        ? { title, text: t('plan.short.textLeaving'), action: { label: t('plan.short.leaveLater'), step: 'stay' } }
        : { title, text: t('plan.short.text'), action: { label: t('plan.short.changeHours'), step: 'pace' } };
    case 'pace':
      return {
        title,
        text: t('plan.short.walk', { walk: distance(room.walk_m), limit: distance(room.limit_m) }),
        action: { label: t('plan.short.changePace'), step: 'pace' },
      };
    case 'walked':
      return {
        title,
        text: t('plan.short.walked', { walk: distance(room.walk_m), limit: distance(room.limit_m) }),
        action: null,
      };
    case 'far':
      // The stay the planner found is what is far: another may not be (Q286: the stay is chosen with the plan).
      return stay === 'find'
        ? { title, text: t('plan.short.farStay'), action: { label: t('plan.short.changeStay'), step: 'stay' } }
        : { title, text: t('plan.short.farStart'), action: interests };
    case 'closed':
      return { title, text: t('plan.short.closed'), action: interests };
  }
}

/** A day's label: "Day 2". */
export const dayLabel = (index: number, t: TFunction): string => t('plan.day', { n: index + 1 });

/** "8" → "08:00", "830" → "08:30", "8:30" → "08:30"; null when it is not a time of day. */
export function normalTime(text: string): string | null {
  const trimmed = text.trim();
  let h: number;
  let m: number;
  const parts = trimmed.split(/[:.h ]/).filter(Boolean);
  if (parts.length === 2) {
    h = Number(parts[0]);
    m = Number(parts[1]);
  } else if (/^\d{1,2}$/.test(trimmed)) {
    h = Number(trimmed);
    m = 0;
  } else if (/^\d{3,4}$/.test(trimmed)) {
    h = Number(trimmed.slice(0, -2));
    m = Number(trimmed.slice(-2));
  } else return null;
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
