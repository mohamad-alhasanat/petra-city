// The booking emails (C2.1, Mohamad 2026-11-10; Q98: by email and in Notifications, no push). Plain text, in English,
// like the account emails: no links to click. Every booking email carries the booking code, the listing, the day and
// start time in Petra, and how many (in the listing's price unit, Q147 A); the visitor's also the meeting point and the
// refund rule (Q79). From Part 6, the visitor's receipts (Q103): one for the payment, one for each refund. A place to
// stay's (Stage F9): its check-in and check-out days and times, nights, rooms, and the guests with the children's ages.
// Seats on a shared departure (Stage H3): the seats for luggage, whether it runs yet, and its deadline; the emails when
// it runs, or is cancelled at its deadline with too few passengers (Q312 A).
import {
  PETRA_TIME_ZONE,
  RECEIPT_ISSUER,
  RECEIPT_ISSUER_EMAIL,
  FREE_CANCELLATION_HOURS,
  countsGuests,
  formatJod,
  freeUntilOf,
  receiptNumber,
} from '@petra-city/shared';
import type { BookedStay, Booking, DepartureView, Payment, TransportDeparture } from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';

/**
 * A booking with its price unit's words ("Per Family"), as the choice list names it now, and the shared departure of
 * its seats as it stands (Stage H3) (mailBooking, routes.ts).
 */
export type MailBooking = Booking & {
  readonly unit_label?: string | null;
  readonly departure?: DepartureView | null;
};

const SIGNATURE = 'Petra City, your guide to Petra District.';

/** "Tuesday 10 November 2026" for a moment, in Petra. */
const longDate = (at: Date) =>
  at.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PETRA_TIME_ZONE,
  });

/** A day (YYYY-MM-DD) at noon in Petra, for its long date. */
const petraDay = (day: string) => new Date(`${day}T12:00:00+03:00`);
/**
 * A place to stay's dates (Stage F9): "Tuesday 15 December 2026 to Thursday 17 December 2026 (2 nights)"; the
 * check-in and check-out times are in their own lines.
 */
const stayDates = (b: Booking, stay: BookedStay) =>
  `${longDate(new Date(b.starts_at))} to ${longDate(petraDay(stay.check_out))} (${plural(stay.nights, 'night', 'nights')})`;
const when = (b: Booking) => (b.stay ? stayDates(b, b.stay) : `${longDate(new Date(b.starts_at))} at ${b.start_time}`);
const jod = (fils: number) => `${formatJod(fils)} JOD`;
/** A unit's words when its list has none: "per_family" as "Per family". */
const readable = (value: string) => value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
const unitWords = (b: MailBooking) => b.unit_label || (b.price_unit ? readable(b.price_unit) : '');
/** "1 h 30 min", "3 h", "45 min". */
const formatLength = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/**
 * Who's coming (Stage F5): "2 adults, 1 child, 1 infant", or "3 people" where ages are not asked. A booking made before
 * F5: "2 × Per Family" (Q147 A), or "2 guests".
 */
const count = (b: MailBooking) => {
  // A place to stay (Stage F9): its rooms with their extra beds, the adults, each child's age (Q232) and the cribs.
  if (b.stay) {
    const ages = b.stay.children_ages;
    return [
      ...b.stay.rooms.map(
        (r) =>
          `${r.count} × ${r.name}${r.extra_beds ? ` with ${plural(r.extra_beds, 'extra bed', 'extra beds')}` : ''}`,
      ),
      plural(b.adults ?? b.guests, 'adult', 'adults'),
      ...(ages.length > 0
        ? [`${plural(ages.length, 'child', 'children')} aged ${ages.map((a) => (a === 0 ? 'under 1' : a)).join(', ')}`]
        : []),
      ...(b.stay.cribs ? [plural(b.stay.cribs, 'crib', 'cribs')] : []),
    ].join(', ');
  }
  // The new Driver's ride (Stage H2): the passengers and the luggage by size (Q325).
  const ride = b.trip?.ride;
  if (ride) {
    return [
      plural(b.guests, 'passenger', 'passengers'),
      // Seats on a shared departure (Stage H3): the seats booked for luggage.
      ...(ride.luggage_seats ? [plural(ride.luggage_seats, 'seat for luggage', 'seats for luggage')] : []),
      ...(ride.large_bags ? [plural(ride.large_bags, 'large suitcase', 'large suitcases')] : []),
      ...(ride.small_bags ? [plural(ride.small_bags, 'small bag', 'small bags')] : []),
    ].join(', ');
  }
  // A transport trip (Stage F7, Q218): passengers, bags and child seats, and the hours of a driver by the hour.
  if (b.trip) {
    return [
      plural(b.guests, 'passenger', 'passengers'),
      ...(b.trip.bags ? [plural(b.trip.bags, 'bag', 'bags')] : []),
      ...(b.trip.child_seats ? [plural(b.trip.child_seats, 'child seat', 'child seats')] : []),
      ...(b.trip.service === 'by_hour' && b.trip.hours ? [plural(b.trip.hours, 'hour', 'hours')] : []),
    ].join(', ');
  }
  if (b.adults !== null) {
    if (!(b.lines ?? []).some((l) => l.kind === 'adult')) return plural(b.guests, 'person', 'people');
    return [
      plural(b.adults, 'adult', 'adults'),
      ...(b.children ? [plural(b.children, 'child', 'children')] : []),
      ...(b.infants ? [plural(b.infants, 'infant', 'infants')] : []),
    ].join(', ');
  }
  return countsGuests(b.price_unit) ? plural(b.guests, 'guest', 'guests') : `${b.guests} × ${unitWords(b)}`;
};
/** The listing, and its version when it has several (Stage F5). */
const listingWords = (b: MailBooking) => (b.version_name ? `${b.listing_name} (${b.version_name})` : b.listing_name);
const what = (b: MailBooking) => `${listingWords(b)}, ${when(b)}, ${count(b)}.`;
/**
 * Where the visitor meets the provider: the meeting point, or a transport trip's way, pickup and drop-off in the
 * visitor's words, time back and flight (Stage F7, Q214, Q219 B).
 */
const meeting = (b: Booking) => {
  // A place to stay (Stage F9): its check-in and check-out times, and when the guests expect to arrive.
  if (b.stay) {
    const stay = b.stay;
    return [
      `Check-in: from ${b.start_time}${stay.check_in_until ? ` until ${stay.check_in_until}` : ''}`,
      `Check-out: by ${stay.check_out_until}`,
      ...(stay.arrival ? [`Expected arrival: ${stay.arrival}`] : []),
      '',
    ];
  }
  const trip = b.trip;
  if (!trip) return b.meeting_point ? [`Meeting point: ${b.meeting_point}`, ''] : [];
  // The new Driver's ride (Stage H2): its route and the driver's two points as booked (1A), each with its map.
  if (trip.ride) {
    return [
      ...(trip.from && trip.to ? [`Route: ${trip.from} to ${trip.to}`] : []),
      ...sharedLines(b),
      `Meeting point: ${trip.ride.meeting.words}`,
      `On the map: ${pointLink(trip.ride.meeting)}`,
      `Drop-off point: ${trip.ride.dropoff.words}`,
      `On the map: ${pointLink(trip.ride.dropoff)}`,
      '',
    ];
  }
  return [
    ...(trip.from && trip.to ? [`Trip: ${trip.from} to ${trip.to}`] : trip.from ? [`Area: ${trip.from}`] : []),
    ...(trip.pickup ? [`Pickup: ${trip.pickup}`] : []),
    ...(trip.dropoff ? [`Drop-off: ${trip.dropoff}`] : []),
    ...(trip.back_time ? [`Pickup back: ${trip.back_time}`] : []),
    ...(trip.flight ? [`Flight: ${trip.flight}`] : []),
    '',
  ];
};
/** A moment's time in Petra, "08:00". */
const timeOf = (at: string) =>
  new Date(at).toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: PETRA_TIME_ZONE,
  });

/** "Friday 26 December 2026 at 08:00" for a moment in Petra, with its time as booked. */
const longWhen = (at: string, time: string) => `${longDate(new Date(at))} at ${time}`;

/**
 * A shared ride's state (Stage H3, design board 16): it runs (its fewest passengers booked), or it runs if they book by
 * its deadline, and otherwise it is cancelled with a full refund (Q312 A).
 */
const sharedLines = (b: MailBooking): string[] => {
  const d = b.departure;
  if (b.trip?.ride?.kind !== 'seat' || !d || d.status === 'cancelled') return [];
  return d.status === 'runs'
    ? [`Shared ride: it runs, with its ${plural(d.min_passengers, 'passenger', 'passengers')}.`]
    : [
        `Shared ride: it runs if at least ${plural(d.min_passengers, 'passenger', 'passengers')} book by ${longWhen(d.decides_at, timeOf(d.decides_at))}; ${d.booked} have so far. If not, it is cancelled and you get a full refund, automatically.`,
      ];
};

/** A ride's point on OpenStreetMap (Q315 B): its exact pin, as the driver set it. */
const pointLink = (p: { readonly lng: number; readonly lat: number }) =>
  `https://www.openstreetmap.org/?mlat=${p.lat.toFixed(6)}&mlon=${p.lng.toFixed(6)}#map=17/${p.lat.toFixed(6)}/${p.lng.toFixed(6)}`;
/** Where the visitor shows the code: at the meeting point, to the driver at pickup (Stage F7), or at check-in (F9). */
const showCodeAt = (b: Booking) => (b.trip ? 'to you at pickup' : b.stay ? 'at check-in' : 'at the meeting point');
/** What a booking starts with: its start, or a place to stay's check-in (Stage F9). */
const startWords = (b: Booking) => (b.stay ? 'check-in' : 'the start');
/** How long before it starts a booking is free to cancel (Q156): "24 hours", "3 days"…; null when non-refundable. */
const freeWords = (b: Booking) => {
  const hours = FREE_CANCELLATION_HOURS[b.cancellation];
  return hours === null ? null : hours === 24 ? '24 hours' : `${hours / 24} days`;
};
const refundRule = (b: Booking) => {
  // The booking's own rule (Stage F5, Q156; a place to stay's up to 14 days, Stage F9).
  const until = freeUntilOf(b.cancellation, new Date(b.starts_at));
  if (!until) {
    return 'This booking is non-refundable: no refund if you cancel or do not come. If the provider or Petra City cancels it, you get everything back.';
  }
  return `Full refund if you cancel by ${longDate(until)}, ${b.start_time} (${freeWords(b)} before${b.stay ? ' check-in' : ''}). Later, or if you do not come: no refund.`;
};
const codeLines = (b: Booking) => [
  `Your booking code: ${b.code}`,
  'Show it when you arrive. It is in the Petra City app, under Account, My bookings, and works without internet.',
  '',
];

// ── To the visitor ──────────────────────────────────────────────────────────────────────────────

/** The visitor paid (Part 6): how much, and the receipt that comes in its own email. */
const paidLines = (paid: Payment | null | undefined) =>
  paid?.receipt_no
    ? [`Paid: ${jod(paid.amount_fils)}. Your receipt ${receiptNumber(paid.receipt_no)} comes in its own email.`, '']
    : [];

export const visitorConfirmed = (to: string, b: MailBooking, paid?: Payment | null): MailMessage => ({
  to,
  subject: `Your Petra City booking is confirmed: ${b.code}`,
  text: [what(b), '', ...paidLines(paid), ...codeLines(b), ...meeting(b), refundRule(b), '', SIGNATURE].join('\n'),
});

export const visitorWaiting = (to: string, b: MailBooking, paid?: Payment | null): MailMessage => ({
  to,
  subject: `Your Petra City booking is waiting for the provider: ${b.code}`,
  text: [
    what(b),
    '',
    ...paidLines(paid),
    'The provider confirms within 24 hours. If they do not, the booking is cancelled and you get a full refund. We tell you in the app and by email.',
    '',
    ...codeLines(b),
    ...meeting(b),
    refundRule(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const visitorExpired = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking was not confirmed: ${b.code}`,
  text: [
    what(b),
    '',
    'The provider did not confirm it in time, so it is cancelled. You get a full refund.',
    '',
    SIGNATURE,
  ].join('\n'),
});

export const visitorCancelled = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking is cancelled: ${b.code}`,
  text: [
    what(b),
    '',
    b.refund === 'full'
      ? `You cancelled it at least ${freeWords(b) ?? '24 hours'} before ${startWords(b)}: you get a full refund.`
      : freeWords(b)
        ? `You cancelled it less than ${freeWords(b)} before ${startWords(b)}: there is no refund.`
        : 'This booking is non-refundable: there is no refund.',
    '',
    SIGNATURE,
  ].join('\n'),
});

const theirReason = (b: MailBooking) => (b.cancel_reason ? [`The provider's reason: ${b.cancel_reason}`] : []);

/** The provider declined it (C2.2), with their reason: nothing is paid. */
export const visitorDeclined = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking was declined: ${b.code}`,
  text: [
    what(b),
    '',
    'The provider cannot take this booking, so it is cancelled. You get a full refund.',
    ...theirReason(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

/** The provider cancelled a confirmed booking (C2.2, Q116): a full refund, with their reason. */
export const visitorCancelledByProvider = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking is cancelled: ${b.code}`,
  text: [
    what(b),
    '',
    'The provider cancelled this booking. You get a full refund.',
    ...theirReason(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

const ourReason = (b: MailBooking) => (b.cancel_reason ? [`Petra City's reason: ${b.cancel_reason}`] : []);

/** Petra City cancelled it from the dashboard (C2.3, Q119): a full refund, with Petra City's reason. */
export const visitorCancelledForPetraCity = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking is cancelled: ${b.code}`,
  text: [what(b), '', 'Petra City cancelled this booking. You get a full refund.', ...ourReason(b), '', SIGNATURE].join(
    '\n',
  ),
});

/** The listing left Petra City (deleted, or the provider's approval withdrawn): its bookings are cancelled. */
export const visitorCancelledByPetraCity = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking is cancelled: ${b.code}`,
  text: [
    what(b),
    '',
    'This listing is no longer on Petra City, so the booking is cancelled. You get a full refund.',
    '',
    SIGNATURE,
  ].join('\n'),
});

// ── To the provider ─────────────────────────────────────────────────────────────────────────────

const earn = (b: MailBooking) => `You earn ${jod(b.provider_fils)} (80%) when it is completed.`;

export const providerNew = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `New booking on Petra City: ${b.code}`,
  text: [
    what(b),
    '',
    ...(b.trip || b.stay ? meeting(b) : []),
    'It is confirmed: your listing says "Confirm instantly".',
    b.trip
      ? `The visitor shows this code ${showCodeAt(b)}: ${b.code}.`
      : `The visitor shows you this code ${showCodeAt(b)}: ${b.code}.`,
    earn(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const providerRequest = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `A booking to confirm on Petra City: ${b.code}`,
  text: [
    what(b),
    '',
    ...(b.trip || b.stay ? meeting(b) : []),
    `Confirm or decline it in the Petra City app (Provider Mode, Bookings) by ${longDate(new Date(b.reply_by ?? b.starts_at))}, ${new Date(b.reply_by ?? b.starts_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: PETRA_TIME_ZONE })}. If you do not answer by then, it is cancelled and the visitor refunded.`,
    earn(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const providerVisitorCancelled = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `A booking was cancelled on Petra City: ${b.code}`,
  text: [
    what(b),
    '',
    b.refund === 'full'
      ? `The visitor cancelled it at least ${freeWords(b) ?? '24 hours'} before ${startWords(b)}.`
      : `The visitor cancelled it ${freeWords(b) ? `less than ${freeWords(b)} before ${startWords(b)}` : 'and it is non-refundable'}: it is paid out as completed (Provider Agreement).`,
    '',
    SIGNATURE,
  ].join('\n'),
});

/**
 * Petra City marked "Provider didn't show" (C4.2, Q255, Q258): the provider did not come, so the visitor gets
 * everything back.
 */
export const visitorNoShow = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your Petra City booking ${b.code}: a full refund`,
  text: [
    what(b),
    '',
    'Petra City marked that the provider did not come. You get a full refund, with its receipt in a separate email.',
    ...ourReason(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

/** The provider's side of "Provider didn't show": not paid for it, and it counts as their cancellation. */
export const providerNoShow = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Petra City marked that you did not come: ${b.code}`,
  text: [
    what(b),
    '',
    'Petra City marked this booking as "Provider didn\'t show": the visitor gets a full refund, and you are not paid for it. It counts as a booking you cancelled.',
    ...ourReason(b),
    '',
    `If this is wrong, write to Petra City at ${RECEIPT_ISSUER_EMAIL}.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Petra City cancelled one of the provider's bookings from the dashboard (C2.3, Q119): the visitor is refunded. */
export const providerCancelledByPetraCity = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Petra City cancelled a booking: ${b.code}`,
  text: [
    what(b),
    '',
    'Petra City cancelled this booking. The visitor gets a full refund.',
    ...ourReason(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

// ── Shared departures (Stage H3) ────────────────────────────────────────────────────────────────

/** Your shared ride reached its fewest passengers by its deadline: it runs (design board 16). */
export const visitorSharedRideRuns = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your shared ride runs: ${b.code}`,
  text: [
    what(b),
    '',
    'Enough passengers booked this shared ride by its deadline, so it runs.',
    '',
    ...codeLines(b),
    ...meeting(b),
    refundRule(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Too few passengers by the deadline: the shared ride is cancelled, and refunded in full, automatically (Q312 A). */
export const visitorSharedRideCancelled = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `Your shared ride is cancelled: ${b.code}`,
  text: [
    what(b),
    '',
    `Too few passengers booked this shared ride by its deadline${b.departure ? ` (it needed ${plural(b.departure.min_passengers, 'passenger', 'passengers')})` : ''}, so it is cancelled. You get a full refund, automatically, with its receipt in a separate email.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

/** A driver's departure, for its emails and notification: the listing, the route, and its seats paid. */
export interface MailDeparture {
  readonly listing_name: string;
  readonly from: string | null;
  readonly to: string | null;
  readonly departure: TransportDeparture;
  readonly booked: number;
}

/** "Wadi Musa to Amman, Friday 26 December 2026 at 08:00": a departure's route and when it leaves. */
export const departureWords = (m: MailDeparture): string =>
  `${m.from && m.to ? `${m.from} to ${m.to}, ` : ''}${longWhen(m.departure.starts_at, m.departure.start_time)}`;

/** The driver's departure reached its fewest passengers by its deadline: it runs. */
export const providerDepartureRuns = (to: string, m: MailDeparture): MailMessage => ({
  to,
  subject: `Your shared departure runs: ${m.listing_name}`,
  text: [
    `${m.listing_name}: ${departureWords(m)}.`,
    '',
    `${plural(m.booked, 'seat is', 'seats are')} booked: it has its ${plural(m.departure.min_passengers, 'passenger', 'passengers')}, so it runs. Visitors can still book its free seats until it leaves.`,
    'Its bookings are in the Petra City app (Provider Mode, Bookings).',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** The driver's departure had too few passengers by its deadline: cancelled, everyone refunded in full (Q312 A). */
export const providerDepartureCancelled = (to: string, m: MailDeparture): MailMessage => ({
  to,
  subject: `Your shared departure is cancelled: ${m.listing_name}`,
  text: [
    `${m.listing_name}: ${departureWords(m)}.`,
    '',
    m.booked > 0
      ? `Only ${plural(m.booked, 'seat was', 'seats were')} booked by its deadline, fewer than its ${plural(m.departure.min_passengers, 'passenger', 'passengers')}, so it is cancelled. Each visitor gets a full refund, automatically. It does not count against you.`
      : `No seats were booked by its deadline, so it is cancelled. Your car is free again then.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

export const providerMissed = (to: string, b: MailBooking): MailMessage => ({
  to,
  subject: `A booking was not confirmed in time: ${b.code}`,
  text: [
    what(b),
    '',
    'You did not confirm or decline it in time, so it is cancelled and the visitor refunded.',
    '',
    SIGNATURE,
  ].join('\n'),
});

// ── Receipts (Part 6, Q103) ─────────────────────────────────────────────────────────────────────

/** "16 November 2026" for a moment, in Petra. */
const dayOf = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PETRA_TIME_ZONE,
  });

/**
 * The price times the number, as booked: "2 × 25 JOD (Per Family): 50 JOD"; per hour, the price for the listing's
 * length and the guests (the visitor does not choose hours, Q147).
 */
const oldPriceLine = (b: MailBooking) =>
  b.price_unit === 'hour' || !b.price_unit
    ? `${jod(b.price_fils)}${b.price_unit ? ` (${unitWords(b)})` : ''}, ${count(b)}: ${jod(b.total_fils)}`
    : `${b.guests} × ${jod(b.price_fils)} (${unitWords(b)}): ${jod(b.total_fils)}`;

/** One line of the price as booked (Stage F5): "2 adults × 25 JOD = 50 JOD", "1 infant: free". */
const lineWords = (l: NonNullable<Booking['lines']>[number], b: MailBooking): string => {
  if (l.kind === 'group') return `One price for the group (${unitWords(b)}): ${jod(l.amount_fils)}`;
  if (l.kind === 'hours') return `${formatLength(l.count)} × ${jod(l.price_fils)} an hour: ${jod(l.amount_fils)}`;
  if (l.kind === 'infant') return `${plural(l.count, 'infant', 'infants')}: free`;
  // Seats on a shared departure (Stage H3): each the same price, whoever else books.
  if (l.kind === 'seat') return `${plural(l.count, 'seat', 'seats')} × ${jod(l.price_fils)}: ${jod(l.amount_fils)}`;
  // A transport trip's vehicle (Stage F7), or the new Driver's whole car (Stage H2): one price.
  if (l.kind === 'vehicle') {
    return `One price for the ${b.trip?.ride ? 'whole car' : 'vehicle'}: ${jod(l.amount_fils)}`;
  }
  // A place to stay's rooms and extra beds (Stage F9): "Double room, 2 rooms × 1 night × 48 JOD: 96 JOD".
  if (l.kind === 'room' || l.kind === 'extra_bed') {
    const what =
      l.kind === 'room' ? plural(l.rooms ?? 1, 'room', 'rooms') : plural(l.rooms ?? 1, 'extra bed', 'extra beds');
    return `${l.label ?? 'Room'}, ${what} × ${plural(l.nights ?? 1, 'night', 'nights')} × ${jod(l.price_fils)}: ${jod(l.amount_fils)}`;
  }
  const who =
    l.kind === 'adult' ? ['adult', 'adults'] : l.kind === 'child' ? ['child', 'children'] : ['person', 'people'];
  return `${plural(l.count, who[0] as string, who[1] as string)} × ${jod(l.price_fils)}: ${jod(l.amount_fils)}`;
};

/** The price as booked: its lines and total (Stage F5), or the price times the number before (Q147). */
const priceLine = (b: MailBooking) =>
  b.lines && b.lines.length > 0
    ? `${b.lines.map((l) => lineWords(l, b)).join('; ')}. Total: ${jod(b.total_fils)}`
    : oldPriceLine(b);

const bookingLines = (b: MailBooking) => [
  `Booking: ${b.code}`,
  `Listing: ${listingWords(b)}`,
  ...(b.provider_name ? [`Provider: ${b.provider_name}`] : []),
  `When: ${when(b)}`,
];

const issuer = [RECEIPT_ISSUER, RECEIPT_ISSUER_EMAIL];
const sandboxLine = (p: Payment) =>
  p.company === 'sandbox' ? ['', 'Sandbox: a test payment. No real money moved.'] : [];

/** Why a booking was paid back, in a line (Q79). */
function refundReason(b: MailBooking): string {
  if (b.no_show_at) return 'The provider did not come (Petra City marked it).';
  if (b.status === 'declined') return 'The provider declined the booking.';
  if (b.status === 'expired') return 'The provider did not confirm the booking in time.';
  if (b.cancelled_by === 'provider') return 'The provider cancelled the booking.';
  if (b.cancelled_by === 'petra_city') return 'Petra City cancelled the booking.';
  if (b.cancelled_by === 'minimum') return 'Too few passengers booked the shared ride by its deadline.';
  return `You cancelled the booking at least ${freeWords(b) ?? '24 hours'} before ${startWords(b)}.`;
}

/** The visitor's receipt for their payment (Q103): kept with the booking in the app too. */
export const receipt = (to: string, b: MailBooking, paid: Payment): MailMessage => ({
  to,
  subject: `Your Petra City receipt ${receiptNumber(paid.receipt_no ?? 0)}: booking ${b.code}`,
  text: [
    'Receipt',
    `No. ${receiptNumber(paid.receipt_no ?? 0)}`,
    `Paid ${dayOf(paid.done_at ?? paid.created_at)}`,
    '',
    ...issuer,
    '',
    ...bookingLines(b),
    priceLine(b),
    `Total paid: ${jod(paid.amount_fils)}`,
    ...(paid.method ? [`Paid by: ${paid.method}`] : []),
    '',
    `The service is provided by ${b.provider_name ?? 'the provider'}. SIQ runs Petra City, the booking and payment platform.`,
    freeWords(b)
      ? `Full refund if cancelled ${freeWords(b)} or more before ${startWords(b)}; later, or a no-show: no refund.`
      : 'Non-refundable: no refund if cancelled or a no-show; a full refund if the provider or Petra City cancels.',
    ...sandboxLine(paid),
    '',
    'It is also kept with your booking in the Petra City app, under Account, My bookings.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** The visitor's receipt for a refund (Q103): its own number, naming the payment's receipt. */
export const refundReceipt = (
  to: string,
  b: MailBooking,
  refund: Payment,
  paidReceiptNo: number | null,
): MailMessage => ({
  to,
  subject: `Your Petra City refund receipt ${receiptNumber(refund.receipt_no ?? 0)}: booking ${b.code}`,
  text: [
    'Refund receipt',
    `No. ${receiptNumber(refund.receipt_no ?? 0)}`,
    `Refunded ${dayOf(refund.done_at ?? refund.created_at)}${paidReceiptNo ? `, for receipt ${receiptNumber(paidReceiptNo)}` : ''}`,
    '',
    ...issuer,
    '',
    ...bookingLines(b),
    `Refunded: ${jod(refund.amount_fils)}`,
    refund.company === 'manual'
      ? `Sent by: Petra City, directly${refund.company_ref ? ` (reference ${refund.company_ref})` : ''}`
      : `Back to: ${refund.method ? `${refund.method}, ` : ''}the way you paid`,
    '',
    refundReason(b),
    ...sandboxLine(refund),
    '',
    SIGNATURE,
  ].join('\n'),
});
