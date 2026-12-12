// The visitor's own bookings in a plan (Q297): fixed stops at their times, from the bookings this phone saved for the
// signed-in account (My bookings). A place to stay is not one: the visitor answers "I have booked my own" for it.
import { clockOf, minutesOf, planDates, versionsOf } from '@petra-city/shared';
import type { BookingView, OwnBooking, PlannerData, Position, TripChoices } from '@petra-city/shared';

/** Bookings that still happen. */
const LIVE = new Set(['waiting', 'confirmed', 'checked_in', 'paying']);

export function ownBookingsFor(
  bookings: readonly BookingView[] | null,
  data: Pick<PlannerData, 'activities'>,
  choices: Pick<TripChoices, 'start' | 'days'>,
): OwnBooking[] {
  if (!bookings) return [];
  const dates = new Set(planDates(choices));
  return bookings.flatMap((b): OwnBooking[] => {
    if (!LIVE.has(b.status) || !dates.has(b.day) || b.stay) return [];
    const record = b.listing_id ? data.activities.find((a) => a.id === b.listing_id) : undefined;
    // How long it takes: its version's, else the listing's (null: only its start is kept).
    const versions = record ? versionsOf(record) : [];
    const version = versions.find((v) => v.name === b.version_name) ?? versions[0];
    const minutes = version?.duration_min ?? (typeof record?.duration_min === 'number' ? record.duration_min : null);
    const at: Position | null = b.lng !== null && b.lat !== null ? [b.lng, b.lat] : null;
    return [
      {
        code: b.code,
        name: b.listing_name,
        ref: record ? { type: 'activities', id: record.id } : null,
        date: b.day,
        start: b.start_time,
        end: minutes && minutes > 0 ? clockOf(Math.min(24 * 60, minutesOf(b.start_time) + minutes)) : null,
        at,
      },
    ];
  });
}
