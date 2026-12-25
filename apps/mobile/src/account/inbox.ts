// The inbox's rules (B4, Mohamad 2026-11-09; the canvas's Notifications screen, T10): a notification's words from its
// kind, where it opens, when it came ("12 min ago" today in Petra, the date before), and the Notifications row's line.
// The row and the bell that show them are in notifications.tsx.
import { PETRA_TIME_ZONE, petraDate } from '@petra-city/shared';
import type { AccountNotificationView, NotificationKind, NotificationsView } from '@petra-city/shared';
import type { Href } from 'expo-router';
import type { TFunction } from 'i18next';

/**
 * A decision that asks for a change, or a refusal, or a booking that will not happen: shown with the attention colour,
 * with the reason when there is one.
 */
export const needsChange = (kind: NotificationKind): boolean =>
  kind === 'listing_sent_back' ||
  kind === 'offer_sent_back' ||
  kind === 'profile_sent_back' ||
  kind === 'application_rejected' ||
  kind === 'approval_withdrawn' ||
  kind === 'booking_declined' ||
  kind === 'booking_expired' ||
  kind === 'booking_cancelled' ||
  kind === 'booking_visitor_cancelled' ||
  kind === 'booking_missed' ||
  kind === 'booking_petra_city_cancelled' ||
  // Petra City removed a review, or a provider's reply, with its reason (D3).
  kind === 'review_removed' ||
  kind === 'review_reply_removed' ||
  // Licence documents (Stage F6): asked for, the 7 days left, the listings out of the app, one not accepted.
  kind === 'documents_needed' ||
  kind === 'documents_reminder' ||
  kind === 'listings_paused' ||
  kind === 'document_refused' ||
  // Payouts (C4.2): add your payout details so Petra City can pay you.
  kind === 'payout_details_needed' ||
  // A shared departure without its fewest passengers at its deadline (Stage H3): the visitor's and the driver's.
  kind === 'shared_ride_cancelled' ||
  kind === 'departure_cancelled';

/**
 * A decision whose reason is read nowhere else in the app, because the review or the reply it is about is gone (D3):
 * its line is shown whole, however long the reason.
 */
export const readInFull = (kind: NotificationKind): boolean =>
  kind === 'review_removed' || kind === 'review_reply_removed';

/** The booking notifications a provider gets: they open the booking in Provider Mode (C2.2). */
const PROVIDER_BOOKING_KINDS: readonly NotificationKind[] = [
  'booking_new',
  'booking_request',
  'booking_visitor_cancelled',
  'booking_missed',
  // Petra City cancelled one of their bookings from the dashboard (C2.3, Q119).
  'booking_petra_city_cancelled',
];

/** The review notifications a provider gets: they open Reviews in Provider Mode (D2, D3). */
const PROVIDER_REVIEW_KINDS: readonly NotificationKind[] = [
  'review_new',
  // Petra City's decisions (D3): the review they reported was kept or removed (Q129); their reply was removed (Q132).
  'review_report_kept',
  'review_report_removed',
  'review_reply_removed',
];

/** Licence documents' notices (Stage F6, Q208): their note is the day the listings leave the app. */
const DATED_KINDS: readonly NotificationKind[] = ['documents_needed', 'documents_reminder'];

/** Reasons followed by another sentence: a reason typed without a full stop gets one (H3 try-out, 2026-12-25). */
const REASON_THEN_MORE: readonly NotificationKind[] = [
  'booking_declined',
  'booking_expired',
  'booking_cancelled',
  'booking_petra_city_cancelled',
];
const sentence = (words: string): string => {
  const trimmed = words.trim();
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
};

/** "Thursday 3 December", in Petra. */
const dayWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PETRA_TIME_ZONE,
  });

/**
 * The notification's title and line, in the app's words (Arabic later). An update shows its own title and the opening
 * of its message; a decision says what happened to which listing, offer or application, with Petra City's reason.
 */
export function notificationWords(t: TFunction, n: AccountNotificationView): { title: string; text: string } {
  if (n.kind === 'update') {
    return { title: n.subject ?? t('notifications.kinds.update.title'), text: n.note ?? '' };
  }
  const note = !n.note
    ? ''
    : DATED_KINDS.includes(n.kind)
      ? dayWords(n.note)
      : REASON_THEN_MORE.includes(n.kind)
        ? sentence(n.note)
        : n.note;
  const values = { subject: n.subject ?? '', note };
  const text = n.note
    ? t(`notifications.kinds.${n.kind}.textWithNote`, values)
    : t(`notifications.kinds.${n.kind}.text`, values);
  return { title: t(`notifications.kinds.${n.kind}.title`), text };
}

/** Where a notification opens: the listing, offer, profile or application it is about, or the update. */
export function notificationHref(n: AccountNotificationView): Href | null {
  switch (n.target_type) {
    case 'places':
    case 'activities':
    case 'amenities':
      return n.target_id ? { pathname: '/provider/listing', params: { id: n.target_id } } : null;
    case 'offers':
      return n.target_id ? { pathname: '/provider/offer', params: { id: n.target_id } } : null;
    case 'profile':
      return '/provider/profile';
    case 'application':
      return '/provider-application';
    case 'update':
      return n.target_id ? { pathname: '/update/[id]', params: { id: n.target_id } } : null;
    case 'booking':
      if (!n.target_id) return null;
      return PROVIDER_BOOKING_KINDS.includes(n.kind)
        ? { pathname: '/provider/booking/[id]', params: { id: n.target_id } }
        : { pathname: '/booking/[id]', params: { id: n.target_id } };
    case 'review':
      // The provider's open their Reviews; the visitor's (the provider replied, Petra City removed it) My reviews.
      return PROVIDER_REVIEW_KINDS.includes(n.kind) ? '/provider/reviews' : '/my-reviews';
    case 'documents':
      // Their licence documents (Stage F6): an applicant's and an approved provider's.
      return '/licence-documents';
    case 'payout':
      // A payout sent opens its statement; asked for payout details opens them (C4.2).
      return n.target_id
        ? { pathname: '/provider/payout/[id]', params: { id: n.target_id } }
        : '/provider/payout-details';
    default:
      return null;
  }
}

/** Whether a notification came today in Petra (the inbox's first group). */
export const cameToday = (iso: string, now: Date): boolean => petraDate(new Date(iso)) === petraDate(now);

/** "Just now", "12 min ago", "3 h ago" today in Petra; "Fri 6 Nov" before. */
export function whenLabel(t: TFunction, iso: string, now: Date): string {
  const at = new Date(iso);
  if (cameToday(iso, now)) {
    const minutes = Math.max(0, Math.floor((now.getTime() - at.getTime()) / 60_000));
    if (minutes < 1) return t('notifications.justNow');
    if (minutes < 60) return t('notifications.minutesAgo', { count: minutes });
    return t('notifications.hoursAgo', { count: Math.floor(minutes / 60) });
  }
  return at.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: PETRA_TIME_ZONE,
  });
}

/** The Notifications row's line: how many are new, or nothing new. Nothing while it loads or without a connection. */
export function unreadHint(t: TFunction, data: NotificationsView | null): string | null {
  if (!data) return null;
  return data.unread > 0 ? t('notifications.unread', { count: data.unread }) : t('notifications.nothingNew');
}
