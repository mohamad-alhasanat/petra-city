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
  kind === 'booking_petra_city_cancelled';

/** The booking notifications a provider gets: they open the booking in Provider Mode (C2.2). */
const PROVIDER_BOOKING_KINDS: readonly NotificationKind[] = [
  'booking_new',
  'booking_request',
  'booking_visitor_cancelled',
  'booking_missed',
  // Petra City cancelled one of their bookings from the dashboard (C2.3, Q119).
  'booking_petra_city_cancelled',
];

/**
 * The notification's title and line, in the app's words (Arabic later). An update shows its own title and the opening
 * of its message; a decision says what happened to which listing, offer or application, with Petra City's reason.
 */
export function notificationWords(t: TFunction, n: AccountNotificationView): { title: string; text: string } {
  if (n.kind === 'update') {
    return { title: n.subject ?? t('notifications.kinds.update.title'), text: n.note ?? '' };
  }
  const values = { subject: n.subject ?? '', note: n.note ?? '' };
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
      // A new review opens the provider's Reviews; the provider's reply opens the visitor's My reviews (D2).
      return n.kind === 'review_new' ? '/provider/reviews' : '/my-reviews';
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
