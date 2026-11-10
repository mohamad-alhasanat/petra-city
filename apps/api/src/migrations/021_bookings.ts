import type { Migration } from './helpers.ts';
import { createTable, id, lngLat, setEnumValues, time } from './helpers.ts';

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
];
const BOOKING_KINDS = [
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
const TARGETS_BEFORE = ['places', 'activities', 'amenities', 'offers', 'profile', 'application', 'update'];

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Bookings without money (C2.1, Mohamad 2026-11-10; Q104–Q118):
 * - `bookings`: who booked which listing of which provider, for which day and start time in Petra, how many guests,
 *   and the money as booked (price and unit, total, Petra City's 20%, the provider's 80%, in fils); the listing's and
 *   provider's names and the meeting point are kept with it. Where it stands: waiting for the provider (until
 *   `reply_by`), confirmed, declined, expired, cancelled (by whom, why, and the refund), or checked in. The visitor and
 *   the provider leave it (set to empty) when they are deleted; the record stays, as Jordanian accounting law requires.
 * - `activities.places`: places at each start time (for "any time in opening hours", per day), Q112.
 * - `account_notifications`: the booking notifications, which open the booking.
 */
export const migration: Migration = {
  name: '021_bookings',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasColumn('activities', 'places')) !== true) {
      await knex.schema.alterTable('activities', (t) => {
        t.integer('places').unsigned().nullable();
      });
    }
    if ((await knex.schema.hasTable('bookings')) !== true) {
      await createTable(knex, 'bookings', (t) => {
        id(t, 'id').primary();
        t.string('code', 7).notNullable().unique();
        id(t, 'account_id').nullable();
        id(t, 'provider_id').nullable();
        t.enu('listing_type', ['places', 'activities', 'amenities']).notNullable();
        id(t, 'listing_id').nullable();
        t.string('listing_name', 200).notNullable();
        t.string('provider_name', 200).nullable();
        t.date('day').notNullable();
        t.string('start_time', 5).notNullable();
        time(t, 'starts_at').notNullable();
        t.integer('guests').unsigned().notNullable();
        t.integer('price_fils').unsigned().notNullable();
        t.string('price_unit', 32).nullable();
        t.integer('total_fils').unsigned().notNullable();
        t.integer('commission_fils').unsigned().notNullable();
        t.integer('provider_fils').unsigned().notNullable();
        t.string('meeting_point', 160).nullable();
        lngLat(t, true);
        t.boolean('instant').notNullable().defaultTo(false);
        t.enu('status', ['waiting', 'confirmed', 'declined', 'expired', 'cancelled', 'checked_in']).notNullable();
        time(t, 'reply_by').nullable();
        t.enu('cancelled_by', ['visitor', 'provider', 'petra_city']).nullable();
        t.string('cancel_reason', 500).nullable();
        t.enu('refund', ['full', 'none']).nullable();
        time(t, 'confirmed_at').nullable();
        time(t, 'ended_at').nullable();
        time(t, 'checked_in_at').nullable();
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        t.foreign('account_id').references('accounts.id').onDelete('SET NULL');
        t.foreign('provider_id').references('providers.id').onDelete('SET NULL');
        t.index(['account_id', 'starts_at']);
        t.index(['provider_id', 'starts_at']);
        t.index(['listing_id', 'day', 'start_time']);
        t.index(['status', 'reply_by']);
      });
    }
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...BOOKING_KINDS]));
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', [...TARGETS_BEFORE, 'booking'], { nullable: true }),
    );
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', BOOKING_KINDS).delete();
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', TARGETS_BEFORE, { nullable: true }),
    );
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
    await knex.schema.dropTableIfExists('bookings');
    await knex.schema.alterTable('activities', (t) => {
      t.dropColumn('places');
    });
  },
};
