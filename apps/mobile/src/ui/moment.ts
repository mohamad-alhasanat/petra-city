// The photo of the moment (Home, task 2.5, 2026-11-06; the Account header from 2026-11-08, Q99): morning, sunset or
// night by the hour in Petra, so the picture matches the light outside.
import { petraTime } from '@petra-city/shared';

export type MomentSlot = 'home-morning' | 'home-sunset' | 'home-night';

const petraHour = (now: Date) => Number(petraTime(now).slice(0, 2));

/** Morning from 5:00 to 14:59, sunset from 15:00 to 18:59, night otherwise (the old Home's rule). */
export function momentSlot(now: Date): MomentSlot {
  const hour = petraHour(now);
  if (hour >= 5 && hour < 15) return 'home-morning';
  if (hour >= 15 && hour < 19) return 'home-sunset';
  return 'home-night';
}

/** The part of the day for a greeting (Provider Mode's Today): morning 5:00–11:59, afternoon to 17:59, evening. */
export function dayPart(now: Date): 'morning' | 'afternoon' | 'evening' {
  const hour = petraHour(now);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'afternoon';
  return 'evening';
}
