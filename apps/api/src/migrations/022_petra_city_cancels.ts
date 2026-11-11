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
];
const NEW_KIND = 'booking_petra_city_cancelled';

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Petra City cancels a booking from the dashboard (C2.3, Mohamad 2026-11-11; Q119): the provider is told in
 * Notifications, so `account_notifications.kind` gains `booking_petra_city_cancelled` (the visitor's notification is the
 * existing `booking_cancelled`). Nothing else changes.
 */
export const migration: Migration = {
  name: '022_petra_city_cancels',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, NEW_KIND]));
  },

  async down(knex) {
    await knex('account_notifications').where({ kind: NEW_KIND }).delete();
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
  },
};
