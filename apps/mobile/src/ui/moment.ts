// The photo of the moment (Home, task 2.5, 2026-11-06; the Account header from 2026-11-08, Q99): morning, sunset or
// night by the hour in Petra, so the picture matches the light outside.
import { petraTime } from '@petra-city/shared';

export type MomentSlot = 'home-morning' | 'home-sunset' | 'home-night';

/** Morning from 5:00 to 14:59, sunset from 15:00 to 18:59, night otherwise (the old Home's rule). */
export function momentSlot(now: Date): MomentSlot {
  const hour = Number(petraTime(now).slice(0, 2));
  if (hour >= 5 && hour < 15) return 'home-morning';
  if (hour >= 15 && hour < 19) return 'home-sunset';
  return 'home-night';
}
