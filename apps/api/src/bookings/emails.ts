// The booking emails (C2.1, Mohamad 2026-11-10; Q98: by email and in Notifications, no push). Plain text, in English,
// like the account emails: no links to click. Every booking email carries the booking code, the listing, the day and
// start time in Petra, and how many (in the listing's price unit, Q147 A); the visitor's also the meeting point and the
// refund rule (Q79). From Part 6, the visitor's receipts (Q103): one for the payment, one for each refund.
import {
  PETRA_TIME_ZONE,
  RECEIPT_ISSUER,
  RECEIPT_ISSUER_EMAIL,
  countsGuests,
  formatJod,
  fullRefundUntil,
  receiptNumber,
} from '@petra-city/shared';
import type { Booking, Payment } from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';

/** A booking with its price unit's words ("Per Family"), as the choice list names it now (mailBooking, routes.ts). */
export type MailBooking = Booking & { readonly unit_label?: string | null };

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

const when = (b: Booking) => `${longDate(new Date(b.starts_at))} at ${b.start_time}`;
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
  const trip = b.trip;
  if (!trip) return b.meeting_point ? [`Meeting point: ${b.meeting_point}`, ''] : [];
  return [
    ...(trip.from && trip.to ? [`Trip: ${trip.from} to ${trip.to}`] : trip.from ? [`Area: ${trip.from}`] : []),
    ...(trip.pickup ? [`Pickup: ${trip.pickup}`] : []),
    ...(trip.dropoff ? [`Drop-off: ${trip.dropoff}`] : []),
    ...(trip.back_time ? [`Pickup back: ${trip.back_time}`] : []),
    ...(trip.flight ? [`Flight: ${trip.flight}`] : []),
    '',
  ];
};
/** Where the visitor shows the code: at the meeting point, or to the driver at pickup (Stage F7). */
const showCodeAt = (b: Booking) => (b.trip ? 'to you at pickup' : 'at the meeting point');
const refundRule = (b: Booking) => {
  // The booking's own rule (Stage F5, Q156).
  if (b.cancellation === 'non_refundable') {
    return 'This booking is non-refundable: no refund if you cancel or do not come. If the provider or Petra City cancels it, you get everything back.';
  }
  const until = fullRefundUntil(new Date(b.starts_at));
  return `Full refund if you cancel by ${longDate(until)}, ${b.start_time} (24 hours before). Later, or if you do not come: no refund.`;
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
      ? 'You cancelled it at least 24 hours before the start: you get a full refund.'
      : 'You cancelled it less than 24 hours before the start: there is no refund.',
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
    ...(b.trip ? meeting(b) : []),
    'It is confirmed: your listing says "Confirm instantly".',
    b.trip
      ? `The visitor shows this code ${showCodeAt(b)}: ${b.code}.`
      : `The visitor shows you this code at the meeting point: ${b.code}.`,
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
    ...(b.trip ? meeting(b) : []),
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
      ? 'The visitor cancelled it at least 24 hours before the start.'
      : 'The visitor cancelled it less than 24 hours before the start: it is paid out as completed (Provider Agreement).',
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
  if (b.status === 'declined') return 'The provider declined the booking.';
  if (b.status === 'expired') return 'The provider did not confirm the booking in time.';
  if (b.cancelled_by === 'provider') return 'The provider cancelled the booking.';
  if (b.cancelled_by === 'petra_city') return 'Petra City cancelled the booking.';
  return 'You cancelled the booking at least 24 hours before the start.';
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
    'Full refund if cancelled 24 hours or more before the start; later, or a no-show: no refund.',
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
    `Back to: ${refund.method ? `${refund.method}, ` : ''}the way you paid`,
    '',
    refundReason(b),
    ...sandboxLine(refund),
    '',
    SIGNATURE,
  ].join('\n'),
});
