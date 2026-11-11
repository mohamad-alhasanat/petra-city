import type { Migration } from './helpers.ts';
import { setEnumValues } from './helpers.ts';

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
];
const REVIEW_KINDS = ['review_new', 'review_replied'];
const TARGETS_BEFORE = ['places', 'activities', 'amenities', 'offers', 'profile', 'application', 'update', 'booking'];
const REVIEW_TARGET = 'review';

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Replies and reports (D2, Mohamad 2026-11-11; Q126–Q128): a provider hears of a new review of their listings, and a
 * visitor of the provider's first public reply, in Notifications (and by email). `account_notifications.kind` gains
 * `review_new` and `review_replied`, and `target_type` gains `review`. The reviews table already holds the reply and
 * the report (migration 023); nothing else changes.
 */
export const migration: Migration = {
  name: '024_review_notifications',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...REVIEW_KINDS]));
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', [...TARGETS_BEFORE, REVIEW_TARGET], {
        nullable: true,
      }),
    );
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', REVIEW_KINDS).orWhere({ target_type: REVIEW_TARGET }).delete();
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', TARGETS_BEFORE, { nullable: true }),
    );
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
  },
};
