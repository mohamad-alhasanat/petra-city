// The photo of the moment (Home, task 2.5, 2026-11-06; the Account header from 2026-11-08, Q99): morning, sunset or
// night by the hour in Petra, so the picture matches the light outside. Mohamad may replace each in the dashboard
// (Settings → App visuals, Q145 A).
import { petraTime } from '@petra-city/shared';
import type { AppVisualSlot } from '@petra-city/shared';

export type MomentSlot = 'home-morning' | 'home-sunset' | 'home-night';

/** Each moment's slot in App visuals: Mohamad's photo there replaces the image built into the app. */
export const MOMENT_VISUALS: Record<MomentSlot, AppVisualSlot> = {
  'home-morning': 'moment.morning',
  'home-sunset': 'moment.sunset',
  'home-night': 'moment.night',
};

const petraHour = (now: Date) => Number(petraTime(now).slice(0, 2));

/** Morning from 5:00 to 14:59, sunset from 15:00 to 18:59, night otherwise (the old Home's rule). */
export function momentSlot(now: Date): MomentSlot {
  const hour = petraHour(now);
  if (hour >= 5 && hour < 15) return 'home-morning';
  if (hour >= 15 && hour < 19) return 'home-sunset';
  return 'home-night';
}

/** The part of the day for a greeting: one rule with the dashboard's Home, in the shared package. */
export { dayPart } from '@petra-city/shared';
