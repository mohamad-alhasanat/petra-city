// The inbox's rules (B4): every kind has its words in the app, a decision names the listing and gives Petra City's
// reason, an update shows its own title, each notification opens what it is about, and "when" follows Petra's day.
import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_KINDS } from '@petra-city/shared';
import type { AccountNotificationView } from '@petra-city/shared';
import en from '../i18n/en.json';
import {
  cameToday,
  needsChange,
  notificationHref,
  notificationWords,
  readInFull,
  unreadHint,
  whenLabel,
} from './inbox';

const i18n = createInstance();
await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
const t = i18n.t;

const LISTING = '01KTEST0000000000000000001';
const item = (over: Partial<AccountNotificationView>): AccountNotificationView => ({
  id: '01KTEST0000000000000000099',
  kind: 'listing_live',
  subject: 'Test Listing',
  note: null,
  target_type: 'activities',
  target_id: LISTING,
  created_at: '2026-11-09T09:00:00.000Z',
  read: false,
  ...over,
});

describe('notification words', () => {
  it('exist for every kind, with a reason for the kinds that ask for a change', () => {
    for (const kind of NOTIFICATION_KINDS) {
      expect(i18n.exists(`notifications.kinds.${kind}.title`), kind).toBe(true);
      if (kind !== 'update') expect(i18n.exists(`notifications.kinds.${kind}.text`), kind).toBe(true);
      if (needsChange(kind)) expect(i18n.exists(`notifications.kinds.${kind}.textWithNote`), kind).toBe(true);
    }
  });

  it("name the listing, and give Petra City's reason when it sent it back", () => {
    expect(notificationWords(t, item({}))).toEqual({
      title: 'Your listing is live',
      text: 'Test Listing was approved and is in Petra City now.',
    });
    expect(notificationWords(t, item({ kind: 'listing_sent_back', note: 'Test reason.' }))).toEqual({
      title: 'Your listing needs a change',
      text: 'Test Listing. What to change: Test reason.',
    });
    // Licence documents (Stage F6): the day the listings leave the app, in Petra.
    const due = item({ kind: 'documents_reminder', note: '2026-12-03T10:00:00.000Z', target_type: 'documents' });
    expect(notificationWords(t, due).text).toBe(
      'Your listings leave the app on Thursday 3 December unless Petra City has checked one of your licence documents.',
    );
  });

  it('end a typed reason with a full stop when another sentence follows it, and name a shared departure', () => {
    const cancelled = item({ kind: 'booking_cancelled', note: 'Test reason', target_type: 'booking' });
    expect(notificationWords(t, cancelled).text).toBe('Test Listing. Reason: Test reason. You get a full refund.');
    const kept = item({ kind: 'booking_cancelled', note: 'Test reason!', target_type: 'booking' });
    expect(notificationWords(t, kept).text).toBe('Test Listing. Reason: Test reason! You get a full refund.');
    // Stage H3: the visitor's shared ride is named by its departure, as the driver's is.
    const runs = item({ kind: 'shared_ride_runs', note: 'Test A to Test B, Tuesday 29 December at 09:00' });
    expect(notificationWords(t, runs)).toEqual({
      title: 'Your shared ride runs',
      text: 'Test Listing, Test A to Test B, Tuesday 29 December at 09:00: enough passengers booked by its deadline, so it runs. Your booking is in My bookings.',
    });
  });

  it("show an update's own title and the opening of its message", () => {
    const update = item({ kind: 'update', subject: 'Test update', note: 'Test message.', target_type: 'update' });
    expect(notificationWords(t, update)).toEqual({ title: 'Test update', text: 'Test message.' });
  });
});

describe('where a notification opens', () => {
  it('is the listing, offer, profile, application or update it is about', () => {
    expect(notificationHref(item({}))).toEqual({ pathname: '/provider/listing', params: { id: LISTING } });
    expect(notificationHref(item({ target_type: 'offers' }))).toEqual({
      pathname: '/provider/offer',
      params: { id: LISTING },
    });
    expect(notificationHref(item({ target_type: 'profile', target_id: null }))).toBe('/provider/profile');
    expect(notificationHref(item({ target_type: 'application', target_id: null }))).toBe('/provider-application');
    expect(notificationHref(item({ target_type: 'update' }))).toEqual({
      pathname: '/update/[id]',
      params: { id: LISTING },
    });
    expect(notificationHref(item({ target_type: 'documents', target_id: null }))).toBe('/licence-documents');
    expect(notificationHref(item({ target_type: null, target_id: null }))).toBeNull();
  });
});

describe('when it came', () => {
  // 13:00 in Petra (UTC+3 all year) on Monday 9 November 2026.
  const now = new Date('2026-11-09T10:00:00Z');

  it('counts minutes, then hours, during the day in Petra', () => {
    expect(whenLabel(t, '2026-11-09T09:59:30Z', now)).toBe('Just now');
    expect(whenLabel(t, '2026-11-09T09:48:00Z', now)).toBe('12 min ago');
    expect(whenLabel(t, '2026-11-09T07:00:00Z', now)).toBe('3 h ago');
    // 01:30 in Petra is already Monday there.
    expect(whenLabel(t, '2026-11-08T22:30:00Z', now)).toBe('11 h ago');
    expect(cameToday('2026-11-08T22:30:00Z', now)).toBe(true);
  });

  it('gives the date for an earlier day in Petra', () => {
    // 23:30 on Sunday in Petra.
    expect(cameToday('2026-11-08T20:30:00Z', now)).toBe(false);
    expect(whenLabel(t, '2026-11-08T20:30:00Z', now)).toBe('Sun 8 Nov');
  });
});

describe("the Notifications row's line", () => {
  it('says how many are new, or nothing new, and nothing while the inbox is not read', () => {
    expect(unreadHint(t, null)).toBeNull();
    expect(unreadHint(t, { items: [], unread: 2 })).toBe('2 new');
    expect(unreadHint(t, { items: [], unread: 0 })).toBe('Nothing new');
  });
});

describe('review notifications (D2, D3)', () => {
  const review = (kind: AccountNotificationView['kind'], note: string | null = null) =>
    item({ kind, note, subject: 'Test Listing', target_type: 'review', target_id: LISTING });

  it("open the provider's Reviews, or the visitor's My reviews", () => {
    for (const kind of ['review_new', 'review_report_kept', 'review_report_removed', 'review_reply_removed'] as const) {
      expect(notificationHref(review(kind)), kind).toBe('/provider/reviews');
    }
    for (const kind of ['review_replied', 'review_removed'] as const) {
      expect(notificationHref(review(kind)), kind).toBe('/my-reviews');
    }
  });

  it("give Petra City's reason when it removed a review or a reply", () => {
    expect(notificationWords(t, review('review_removed', 'Test reason.'))).toEqual({
      title: 'Your review was removed',
      text: 'Test Listing: Petra City removed your review. Reason: Test reason.',
    });
    expect(notificationWords(t, review('review_reply_removed', 'Test reason.'))).toEqual({
      title: 'Your reply was removed',
      text: 'Test Listing: Petra City removed your public reply. Reason: Test reason.',
    });
    expect(notificationWords(t, review('review_report_kept'))).toEqual({
      title: 'Petra City kept the review',
      text: 'Test Listing: the review you reported stays in the app.',
    });
    // Its reason is read nowhere else: the row shows it whole.
    expect(readInFull('review_removed')).toBe(true);
    expect(readInFull('review_reply_removed')).toBe(true);
    expect(readInFull('listing_sent_back')).toBe(false);
    expect(needsChange('review_removed')).toBe(true);
    expect(needsChange('review_report_kept')).toBe(false);
  });
});
