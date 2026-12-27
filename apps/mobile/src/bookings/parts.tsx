// The parts of the booking screens (C2.1; the canvas's My bookings and A booking): how a day and time read, how many
// reads (in the listing's price unit, Q147 A: "2 × Per Family", or "2 guests"), a booking's status as a chip, and its
// card in My bookings (at most four things: status, listing, when and how many, code). Since Stage F5 a booking has its
// version, who's coming (adults, children, infants), its price lines and its own cancellation rule. A transport
// booking (Stage F7) has its vehicle, passengers, bags and child seats, and its trip; a place to stay's (Stage F9) its
// dates and nights, rooms, and each child's age.
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PETRA_TIME_ZONE, countsGuests, formatJod, fullRefundUntil, radius, space } from '@petra-city/shared';
import type { BookedParty, BookedStay, BookedTrip, BookingStatus, BookingView, PriceLine } from '@petra-city/shared';
import { unitLabel, useOptionLabels } from '../content/options';
import type { OptionLabels } from '../content/options';
import { fontFamily, useTheme } from '../theme';
import { AppText, Card } from '../ui';

/** "Tue 10 Nov" for a day (YYYY-MM-DD). */
export const shortDay = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** "Sat 9 Jan 2027" for a day (YYYY-MM-DD): a day of another year in a list (Q348 A). */
export const shortDayYear = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/** "Tue 10 Nov · 18:30". */
export const whenWords = (b: Pick<BookingView, 'day' | 'start_time'>): string => `${shortDay(b.day)} · ${b.start_time}`;

/** A stay's dates (Stage F9): "Tue 15 Dec → Thu 17 Dec · 2 nights". */
export const stayDatesWords = (t: TFunction, day: string, stay: Pick<BookedStay, 'check_out' | 'nights'>): string =>
  t('stays.datesNights', {
    from: shortDay(day),
    to: shortDay(stay.check_out),
    nights: t('stays.nights', { count: stay.nights }),
  });

/** When a booking is: a stay's dates and nights, or its day and start time. */
export const bookingWhen = (
  t: TFunction,
  b: Pick<BookingView, 'day' | 'start_time'> & { readonly stay?: Pick<BookedStay, 'check_out' | 'nights'> | null },
): string => (b.stay ? stayDatesWords(t, b.day, b.stay) : whenWords(b));

/** A stay's guests (Stage F9, canvas boards 4 and 5): "2 adults · 1 child (6)". */
export const stayGuestsWords = (t: TFunction, adults: number, ages: readonly number[]): string =>
  [
    t('stays.adults', { count: adults }),
    ...(ages.length > 0 ? [t('stays.children', { count: ages.length, ages: ages.join(', ') })] : []),
  ].join(' · ');

/** A stay's rooms as booked (Stage F9): "1 Family apartment · 1 Double room with 1 extra bed". */
export const stayRoomsWords = (t: TFunction, stay: Pick<BookedStay, 'rooms'>): string =>
  stay.rooms
    .map((r) =>
      r.extra_beds > 0
        ? t('stays.roomWithBeds', { count: r.count, name: r.name, beds: t('stays.extraBeds', { count: r.extra_beds }) })
        : t('stays.roomCount', { count: r.count, name: r.name }),
    )
    .join(' · ');

/** "Mon 9 Nov, 18:30" for a moment in Petra (a reply-by or refund-until time). */
export const momentWords = (iso: string): string => {
  const at = new Date(iso);
  const day = at.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: PETRA_TIME_ZONE,
  });
  const time = at.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: PETRA_TIME_ZONE,
  });
  return `${day}, ${time}`;
};

export const jod = (fils: number): string => `${formatJod(fils)} JOD`;

/** "Mon 16 Nov 2026" for a moment, in Petra (a receipt's day). */
export const dayWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: PETRA_TIME_ZONE,
  });

/** "17 Nov" for a moment, in Petra (when a booking was paid, or paid back). */
export const dayMonth = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: PETRA_TIME_ZONE });

/**
 * The thing a price unit counts, as a word for the booking screen (the canvas: "How many families", "2 families"):
 * for a unit named "Per" and one word ("Per Family": "family", "families"); null for any other name, which then reads
 * "× Per …". English only, like the app (Arabic would need its own words).
 */
export function unitNoun(label: string, count: number): string | null {
  const word = /^per\s+([a-z]+)$/i.exec(label.trim())?.[1]?.toLowerCase();
  if (!word) return null;
  if (count === 1) return word;
  if (word === 'person') return 'people';
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/(s|x|z|ch|sh)$/.test(word)) return `${word}es`;
  return `${word}s`;
}

/** How many, in words (Q147 A): "2 guests" per person or per hour, "2 × Per Family" in another unit. */
/** What a count reads from: a booking, made before F5 (its guests in its unit) or since (who's coming). */
type Counted = { readonly guests: number; readonly price_unit?: string | null } & Partial<
  Pick<BookedParty, 'adults' | 'children' | 'infants' | 'lines'>
> & {
    readonly trip?: Pick<BookedTrip, 'bags' | 'child_seats'> | null;
    readonly stay?: Pick<BookedStay, 'children_ages'> | null;
  };

/** Who's travelling on a trip (Stage F7, Q218): "5 passengers · 4 bags · 1 child seat". */
/** A ride's route, "Wadi Musa → Queen Alia Airport" (Stage H2), or null for any other booking. */
export const rideRouteWords = (t: TFunction, trip: Pick<BookedTrip, 'from' | 'to' | 'ride'> | null | undefined) =>
  trip?.ride ? t('pages.trip.way', { from: trip.from, to: trip.to }) : null;

export function travellersWords(
  t: TFunction,
  passengers: number,
  trip: Pick<BookedTrip, 'bags' | 'child_seats'> & { readonly ride?: BookedTrip['ride'] },
): string {
  // A ride with the new Driver (Stage H2, design board 16): "2 passengers · Bags: 1 large + 2 small"; seats on a
  // shared departure (Stage H3) add their seats for luggage: "2 passengers + 1 seat for luggage · …".
  if (trip.ride) {
    const { large_bags: large, small_bags: small } = trip.ride;
    const luggage = trip.ride.luggage_seats > 0 ? trip.ride.luggage_seats : 0;
    return [
      luggage > 0
        ? t('bookings.ride.withLuggageSeats', {
            passengers: t('bookings.trip.passengers', { count: passengers }),
            count: luggage,
          })
        : t('bookings.trip.passengers', { count: passengers }),
      large + small > 0 ? t('bookings.ride.bags', { large, small }) : t('bookings.ride.noBags'),
    ].join(' · ');
  }
  return [
    t('bookings.trip.passengers', { count: passengers }),
    ...(trip.bags ? [t('bookings.trip.bags', { count: trip.bags })] : []),
    ...(trip.child_seats ? [t('bookings.trip.childSeats', { count: trip.child_seats })] : []),
  ].join(' · ');
}

/**
 * Who's coming (Stage F5): "2 adults, 1 child, 1 infant", or "3 people" where ages were not asked; null for a booking
 * made before.
 */
export function partyWords(t: TFunction, b: Counted): string | null {
  if (b.adults === null || b.adults === undefined) return null;
  if (!(b.lines ?? []).some((l) => l.kind === 'adult')) return t('bookings.party.people', { count: b.guests });
  return [
    t('bookings.party.adults', { count: b.adults }),
    ...(b.children ? [t('bookings.party.children', { count: b.children })] : []),
    ...(b.infants ? [t('bookings.party.infants', { count: b.infants })] : []),
  ].join(', ');
}

/** "1 h 30 min", "3 h", "45 min". */
const minutesWords = (t: TFunction, minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return t('pages.minutes', { m });
  return m === 0 ? t('pages.hours', { h }) : t('pages.hoursMinutes', { h, m });
};

/**
 * One line of a price (Stage F5): "2 adults × 25 JOD", "1 infant", "Your group", "1 h 30 min × 10 JOD an hour"; a
 * transport trip's (Stage F7): "Minivan, the whole vehicle".
 */
export function lineWords(
  t: TFunction,
  line: PriceLine,
  groupOf?: number,
  vehicle?: string | null,
  ride = false,
): string {
  switch (line.kind) {
    // A place to stay's (Stage F9, canvas board 4): "Family apartment · 2 nights × 95 JOD", "Extra bed · 2 nights × 10 JOD".
    case 'room':
      return t((line.rooms ?? 1) > 1 ? 'bookings.line.rooms' : 'bookings.line.room', {
        name: line.label ?? '',
        rooms: line.rooms ?? 1,
        nights: t('stays.nights', { count: line.nights ?? 1 }),
        price: jod(line.price_fils),
      });
    case 'extra_bed':
      return t((line.rooms ?? 1) > 1 ? 'bookings.line.extraBeds' : 'bookings.line.extraBed', {
        beds: line.rooms ?? 1,
        nights: t('stays.nights', { count: line.nights ?? 1 }),
        price: jod(line.price_fils),
      });
    case 'group':
      return groupOf ? t('bookings.line.groupOf', { count: groupOf }) : t('bookings.line.group');
    case 'seat':
      // Seats on a shared departure (Stage H3): "3 seats × 20 JOD".
      return t('bookings.ride.seats', { count: line.count, price: jod(line.price_fils) });
    case 'vehicle':
      // A ride (Stage H2): the whole car.
      if (ride) return t('bookings.ride.wholeCar');
      return vehicle ? t('bookings.line.vehicle', { name: vehicle }) : t('bookings.line.vehicleOnly');
    case 'hours':
      return t('bookings.line.hours', { length: minutesWords(t, line.count), price: jod(line.price_fils) });
    case 'infant':
      return t('bookings.party.infants', { count: line.count });
    default:
      return t('bookings.line.each', {
        who: t(`bookings.party.${line.kind === 'adult' ? 'adults' : line.kind === 'child' ? 'children' : 'people'}`, {
          count: line.count,
        }),
        price: jod(line.price_fils),
      });
  }
}

/** A price line's amount: "50 JOD", or "Free" for infants. */
export const lineAmount = (t: TFunction, line: PriceLine): string =>
  line.amount_fils === 0 ? t('bookings.line.free') : jod(line.amount_fils);

export function countWords(t: TFunction, labels: OptionLabels, b: Counted): string {
  if (b.trip) return travellersWords(t, b.guests, b.trip);
  if (b.stay) return stayGuestsWords(t, b.adults ?? b.guests, b.stay.children_ages);
  const party = partyWords(t, b);
  if (party) return party;
  const unit = b.price_unit ?? null;
  return unit === null || countsGuests(unit)
    ? t('bookings.guests', { count: b.guests })
    : t('bookings.countUnit', { count: b.guests, unit: unitLabel(t, labels, unit) });
}

/** countWords, with the choice lists' words from the content pack. */
export function useCountWords(): (b: Counted) => string {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  return (b) => countWords(t, labels, b);
}

/** "18:24" for a moment, in Petra (when a visitor was checked in). */
export const clockWords = (iso: string): string =>
  new Date(iso).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: PETRA_TIME_ZONE,
  });

/** Still ahead and on: the visitor can show its code, cancel it, and walk to the meeting point. */
export const isActive = (b: BookingView, now: Date): boolean =>
  (b.status === 'waiting' || b.status === 'confirmed') && Date.parse(b.starts_at) > now.getTime();

/**
 * The status in words; a cancelled one says what comes back (Q79), and who cancelled it when it was the provider. A
 * paid one waiting for the provider says it was paid (Part 6).
 */
export function statusWords(t: TFunction, b: BookingView): string {
  if (b.status === 'waiting' && (b.payments ?? []).some((p) => p.kind === 'charge' && p.status === 'done')) {
    return t('bookings.paidWaiting');
  }
  // "Provider didn't show", marked by Petra City (C4.2, Q255).
  if (b.status === 'cancelled' && b.no_show) return t('bookings.cancelledNoShow');
  if (b.status === 'cancelled' && b.cancelled_by === 'provider') return t('bookings.cancelledByProvider');
  // A shared departure without its fewest passengers at its deadline (Stage H3): everyone refunded in full.
  if (b.status === 'cancelled' && b.cancelled_by === 'minimum') return t('bookings.cancelledMinimum');
  // Cancelled from the dashboard with a reason (C2.3, Q119); a listing that left Petra City says the refund only.
  if (b.status === 'cancelled' && b.cancelled_by === 'petra_city' && b.cancel_reason) {
    return t('bookings.cancelledByPetraCity');
  }
  if (b.status === 'cancelled' && b.refund) return t(`bookings.cancelledRefund.${b.refund}`);
  return t(`bookings.status.${b.status}`);
}

export function StatusChip({ booking }: { booking: BookingView }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const look: Record<BookingStatus, { bg: string; fg: string; border: string }> = {
    confirmed: { bg: colors.highlightFill, fg: colors.onHighlightFill, border: colors.highlightFill },
    checked_in: { bg: colors.highlightFill, fg: colors.onHighlightFill, border: colors.highlightFill },
    waiting: { bg: 'transparent', fg: colors.text, border: colors.highlight },
    paying: { bg: colors.attention, fg: colors.onAttention, border: colors.attention },
    declined: { bg: colors.attention, fg: colors.onAttention, border: colors.attention },
    expired: { bg: colors.attention, fg: colors.onAttention, border: colors.attention },
    cancelled: { bg: 'transparent', fg: colors.textMuted, border: colors.border },
    unpaid: { bg: 'transparent', fg: colors.textMuted, border: colors.border },
  };
  const l = look[booking.status];
  return (
    <View style={[styles.chip, { backgroundColor: l.bg, borderColor: l.border }]}>
      <AppText variant="small" style={[styles.chipText, { color: l.fg }]}>
        {statusWords(t, booking)}
      </AppText>
    </View>
  );
}

/**
 * Until when a booking still ahead can be cancelled for free, as a date in Petra (Stage F1, canvas screen 10), or that it
 * can no longer be; null for a booking that is not ahead any more.
 */
export function cancellationWords(t: TFunction, b: BookingView, now: Date): string | null {
  if (!isActive(b, now)) return null;
  // Its own rule, as booked (Stage F5, Q156).
  if (b.cancellation === 'non_refundable') return t('bookings.nonRefundable');
  // As booked: a place to stay's up to 14 days before check-in (Stage F9).
  const until = b.free_until ? new Date(b.free_until) : fullRefundUntil(new Date(b.starts_at));
  const date = momentWords(until.toISOString());
  return until.getTime() > now.getTime() ? t('bookings.freeUntil', { date }) : t('bookings.freeEnded', { date });
}

/** A booking in My bookings: its status, listing, when and how many, its code, and until when it is free to cancel. */
export function BookingCard({ booking, onPress }: { booking: BookingView; onPress: () => void }) {
  const { t } = useTranslation();
  const count = useCountWords();
  const cancellation = cancellationWords(t, booking, new Date());
  const route = rideRouteWords(t, booking.trip);
  return (
    <Card
      onPress={onPress}
      label={[booking.listing_name, route, bookingWhen(t, booking), statusWords(t, booking)].filter(Boolean).join(', ')}
    >
      <View style={styles.cardTop}>
        <View style={styles.shrink}>
          <StatusChip booking={booking} />
        </View>
        <AppText variant="strong" tone="highlight" style={styles.code}>
          {booking.code}
        </AppText>
      </View>
      <AppText variant="title" tone="text" style={styles.name}>
        {booking.listing_name}
      </AppText>
      {route && <AppText tone="body">{route}</AppText>}
      <AppText tone="muted">{`${bookingWhen(t, booking)} · ${count(booking)}`}</AppText>
      {cancellation && (
        <AppText variant="small" tone="text" style={styles.cancellation}>
          {cancellation}
        </AppText>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    borderWidth: 1,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
  },
  chipText: { fontFamily: fontFamily.uiSemiBold },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  shrink: { flexShrink: 1 },
  code: { flexShrink: 0, paddingEnd: space['1'] },
  name: { marginTop: space['3'], marginBottom: space['1'] },
  cancellation: { marginTop: space['1'] },
});
