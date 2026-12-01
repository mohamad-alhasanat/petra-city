import type { Migration } from './helpers.ts';
import { setEnumValues } from './helpers.ts';

/** The values as written here, so the migration never changes. */
const KINDS_BEFORE = [
  'application_approved',
  'application_rejected',
  'approval_withdrawn',
  'listing_live',
  'listing_sent_back',
  'offer_live',
  'offer_sent_back',
  'profile_live',
  'profile_sent_back',
  'update',
  'booking_waiting',
  'booking_confirmed',
  'booking_declined',
  'booking_expired',
  'booking_cancelled',
  'booking_new',
  'booking_request',
  'booking_visitor_cancelled',
  'booking_missed',
  'booking_petra_city_cancelled',
  'review_new',
  'review_replied',
  'review_removed',
  'review_report_kept',
  'review_report_removed',
  'review_reply_removed',
  'option_approved',
  'option_renamed',
  'option_swapped',
  'documents_needed',
  'documents_reminder',
  'listings_paused',
  'listings_back',
  'document_checked',
  'document_refused',
];
const PAYOUT_KINDS = ['payout_sent', 'payout_details_needed'];
const TARGETS_BEFORE = [
  'places',
  'activities',
  'amenities',
  'offers',
  'profile',
  'application',
  'update',
  'booking',
  'review',
  'documents',
];
const PAYOUT_TARGET = 'payout';

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * The payouts' notifications (C4.2; the canvas Mohamad approved on 2026-11-29, board 3: "an email and a notification
 * with statement PO-000005"; suggestion d, Q261 A): to a provider, a payout was sent (it opens its statement), and
 * add your payout details so Petra City can pay you (it opens Payout details).
 */
export const migration: Migration = {
  name: '041_payout_notifications',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...PAYOUT_KINDS]));
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', [...TARGETS_BEFORE, PAYOUT_TARGET], {
        nullable: true,
      }),
    );
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', PAYOUT_KINDS).delete();
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', TARGETS_BEFORE, { nullable: true }),
    );
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
  },
};
