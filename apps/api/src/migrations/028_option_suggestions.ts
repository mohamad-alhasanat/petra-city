import type { Migration } from './helpers.ts';
import { id, setEnumValues } from './helpers.ts';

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
];
const OPTION_KINDS = ['option_approved', 'option_renamed', 'option_swapped'];

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Providers' own options (Part 4, Q143 A; Mohamad approved 2026-11-16):
 * - `options.suggested_by`: the provider who typed the option in the app (null for Petra City's own options);
 * - `options.waiting`: true while it waits for Mohamad's review in Choice lists ("Suggested by providers"); only that
 *   provider's listings use it until he approves it. Every option made before is Petra City's, so none waits.
 * - `account_notifications.kind` gains `option_approved`, `option_renamed` and `option_swapped`: the provider learns
 *   what became of their option.
 */
export const migration: Migration = {
  name: '028_option_suggestions',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasColumn('options', 'suggested_by')) !== true) {
      await knex.schema.alterTable('options', (t) => {
        id(t, 'suggested_by').nullable();
      });
    }
    if ((await knex.schema.hasColumn('options', 'waiting')) !== true) {
      await knex.schema.alterTable('options', (t) => {
        t.boolean('waiting').notNullable().defaultTo(false);
      });
    }
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...OPTION_KINDS]));
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', OPTION_KINDS).delete();
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
    for (const column of ['waiting', 'suggested_by']) {
      if ((await knex.schema.hasColumn('options', column)) === true) {
        await knex.schema.alterTable('options', (t) => {
          t.dropColumn(column);
        });
      }
    }
  },
};
