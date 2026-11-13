import type { Migration } from './helpers.ts';
import { setEnumValues, time } from './helpers.ts';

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
];
const DECISION_KINDS = ['review_removed', 'review_report_kept', 'review_report_removed', 'review_reply_removed'];

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Petra City's decisions on reviews (D3, Mohamad 2026-11-12; Q129–Q132):
 * - `reviews.report_kept_at`: when Petra City kept a reported review (Q130). It is not reported again unless the
 *   visitor changes it; a new report empties it.
 * - `account_notifications.kind` gains `review_removed` (to the visitor, with the reason), and for the provider
 *   `review_report_kept`, `review_report_removed` (Q129) and `review_reply_removed` (their public reply, Q132).
 * A removed review is deleted (Q90): nothing else is kept of it.
 */
export const migration: Migration = {
  name: '025_review_decisions',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasColumn('reviews', 'report_kept_at')) !== true) {
      await knex.schema.alterTable('reviews', (t) => {
        time(t, 'report_kept_at').nullable();
      });
    }
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...DECISION_KINDS]));
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', DECISION_KINDS).delete();
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
    if ((await knex.schema.hasColumn('reviews', 'report_kept_at')) === true) {
      await knex.schema.alterTable('reviews', (t) => {
        t.dropColumn('report_kept_at');
      });
    }
  },
};
