import type { Migration } from './helpers.ts';
import { createTable, id, setEnumValues, time } from './helpers.ts';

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
  'payout_sent',
  'payout_details_needed',
];
const DEPARTURE_KINDS = ['shared_ride_runs', 'shared_ride_cancelled', 'departure_runs', 'departure_cancelled'];
const CANCELLED_BY_BEFORE = ['visitor', 'provider', 'petra_city'];
const MINIMUM = 'minimum';

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Seats on the new Driver's shared departures (Stage H3; Mohamad, 2026-12-21 to 2026-12-24, Q306, Q312, Q314, Q323,
 * Q332; design approved 2026-12-24).
 *
 * `transport_departures`: a driver's departure on one of the listing's routes (`details.transport.routes`): the day and
 * time it leaves in Petra and that moment, until when it keeps the car (twice the route's time, Q324), the fewest
 * passengers it runs with, how many hours before it leaves they must have booked and that moment, and where it stands
 * (open for seats, runs, or cancelled: by the driver, Q332 A, or with too few passengers at its deadline, Q312 A).
 * Deleted with its listing.
 *
 * `bookings.departure_id`: the departure a booking's seats are on; empty for every other booking.
 * `bookings.cancelled_by`: `minimum`, a seat cancelled by itself when its departure had too few passengers.
 * `account_notifications`: a shared ride runs or was cancelled (to the visitor), and a departure runs or was
 * cancelled (to the driver).
 */
export const migration: Migration = {
  name: '045_shared_departures',
  // SQLite rebuilds bookings and account_notifications to widen their allowed values, with foreign keys off: not in a
  // transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasTable('transport_departures')) !== true) {
      await createTable(knex, 'transport_departures', (t) => {
        id(t, 'id').primary();
        id(t, 'listing_id').notNullable();
        t.string('route_id', 16).notNullable();
        t.date('day').notNullable();
        t.string('start_time', 5).notNullable();
        time(t, 'starts_at').notNullable();
        time(t, 'ends_at').notNullable();
        t.integer('min_passengers').unsigned().notNullable();
        t.integer('decide_hours').unsigned().notNullable();
        time(t, 'decides_at').notNullable();
        t.enu('status', ['scheduled', 'runs', 'cancelled']).notNullable();
        t.enu('cancelled_by', ['provider', 'minimum']).nullable();
        time(t, 'decided_at').nullable();
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        t.foreign('listing_id').references('amenities.id').onDelete('CASCADE');
        // A listing's departures from today, and those keeping its car at a moment (Q324).
        t.index(['listing_id', 'starts_at']);
        // The departures whose deadline has come (checked every minute).
        t.index(['status', 'decides_at']);
      });
    }

    if ((await knex.schema.hasColumn('bookings', 'departure_id')) !== true) {
      await knex.schema.alterTable('bookings', (t) => {
        id(t, 'departure_id').nullable();
        // A departure's seats and bags booked.
        t.index(['departure_id', 'status']);
      });
    }
    await setValues(() =>
      setEnumValues(knex, 'bookings', 'cancelled_by', [...CANCELLED_BY_BEFORE, MINIMUM], {
        nullable: true,
      }),
    );
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...DEPARTURE_KINDS]));
  },

  async down(knex) {
    await knex('account_notifications').whereIn('kind', DEPARTURE_KINDS).delete();
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
    // A seat cancelled with too few passengers reads as Petra City's cancellation (both refunded in full).
    await knex('bookings').where({ cancelled_by: MINIMUM }).update({ cancelled_by: 'petra_city' });
    await setValues(() => setEnumValues(knex, 'bookings', 'cancelled_by', CANCELLED_BY_BEFORE, { nullable: true }));
    await knex.schema.alterTable('bookings', (t) => {
      t.dropIndex(['departure_id', 'status']);
      t.dropColumn('departure_id');
    });
    await knex.schema.dropTableIfExists('transport_departures');
  },
};
