// The booking emails (C2.1, Mohamad 2026-11-10; Q98: by email and in Notifications, no push). Plain text, in English,
// like the account emails: no links to click. Every booking email carries the booking code, the listing, the day and
// start time in Petra, and the guests; the visitor's also the meeting point and the refund rule (Q79).
import { PETRA_TIME_ZONE, formatJod, fullRefundUntil } from '@petra-city/shared';
import type { Booking } from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';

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
const guests = (n: number) => (n === 1 ? '1 guest' : `${n} guests`);
const jod = (fils: number) => `${formatJod(fils)} JOD`;
const what = (b: Booking) => `${b.listing_name}, ${when(b)}, ${guests(b.guests)}.`;
const meeting = (b: Booking) => (b.meeting_point ? [`Meeting point: ${b.meeting_point}`, ''] : []);
const refundRule = (b: Booking) => {
  const until = fullRefundUntil(new Date(b.starts_at));
  return `Full refund if you cancel by ${longDate(until)}, ${b.start_time} (24 hours before). Later, or if you do not come: no refund.`;
};
const codeLines = (b: Booking) => [
  `Your booking code: ${b.code}`,
  'Show it when you arrive. It is in the Petra City app, under Account, My bookings, and works without internet.',
  '',
];

// ── To the visitor ──────────────────────────────────────────────────────────────────────────────

export const visitorConfirmed = (to: string, b: Booking): MailMessage => ({
  to,
  subject: `Your Petra City booking is confirmed: ${b.code}`,
  text: [what(b), '', ...codeLines(b), ...meeting(b), refundRule(b), '', SIGNATURE].join('\n'),
});

export const visitorWaiting = (to: string, b: Booking): MailMessage => ({
  to,
  subject: `Your Petra City booking is waiting for the provider: ${b.code}`,
  text: [
    what(b),
    '',
    'The provider confirms within 24 hours. If they do not, the booking is cancelled and you get a full refund. We tell you in the app and by email.',
    '',
    ...codeLines(b),
    ...meeting(b),
    refundRule(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const visitorExpired = (to: string, b: Booking): MailMessage => ({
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

export const visitorCancelled = (to: string, b: Booking): MailMessage => ({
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

const theirReason = (b: Booking) => (b.cancel_reason ? [`The provider's reason: ${b.cancel_reason}`] : []);

/** The provider declined it (C2.2), with their reason: nothing is paid. */
export const visitorDeclined = (to: string, b: Booking): MailMessage => ({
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
export const visitorCancelledByProvider = (to: string, b: Booking): MailMessage => ({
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

const ourReason = (b: Booking) => (b.cancel_reason ? [`Petra City's reason: ${b.cancel_reason}`] : []);

/** Petra City cancelled it from the dashboard (C2.3, Q119): a full refund, with Petra City's reason. */
export const visitorCancelledForPetraCity = (to: string, b: Booking): MailMessage => ({
  to,
  subject: `Your Petra City booking is cancelled: ${b.code}`,
  text: [what(b), '', 'Petra City cancelled this booking. You get a full refund.', ...ourReason(b), '', SIGNATURE].join(
    '\n',
  ),
});

/** The listing left Petra City (deleted, or the provider's approval withdrawn): its bookings are cancelled. */
export const visitorCancelledByPetraCity = (to: string, b: Booking): MailMessage => ({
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

const earn = (b: Booking) => `You earn ${jod(b.provider_fils)} (80%) when it is completed.`;

export const providerNew = (to: string, b: Booking): MailMessage => ({
  to,
  subject: `New booking on Petra City: ${b.code}`,
  text: [
    what(b),
    '',
    'It is confirmed: your listing says "Confirm instantly".',
    `The visitor shows you this code at the meeting point: ${b.code}.`,
    earn(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const providerRequest = (to: string, b: Booking): MailMessage => ({
  to,
  subject: `A booking to confirm on Petra City: ${b.code}`,
  text: [
    what(b),
    '',
    `Confirm or decline it in the Petra City app (Provider Mode, Bookings) by ${longDate(new Date(b.reply_by ?? b.starts_at))}, ${new Date(b.reply_by ?? b.starts_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: PETRA_TIME_ZONE })}. If you do not answer by then, it is cancelled and the visitor refunded.`,
    earn(b),
    '',
    SIGNATURE,
  ].join('\n'),
});

export const providerVisitorCancelled = (to: string, b: Booking): MailMessage => ({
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
export const providerCancelledByPetraCity = (to: string, b: Booking): MailMessage => ({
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

export const providerMissed = (to: string, b: Booking): MailMessage => ({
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
