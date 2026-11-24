import type { Migration } from './helpers.ts';
import { time } from './helpers.ts';

/** The values as written here, so the migration never changes. */
const TIMINGS = ['start_times', 'opening_hours'];
const CANCELLATIONS = ['free_24h', 'non_refundable'];

/**
 * Transportation booked in the app (Stage F7; Mohamad approved 2026-11-21; Q212–Q219).
 *
 * `amenities`, for a transport listing visitors book, as a Things To Do listing (migrations 020, 034): set pickup times
 * or any time in its hours (Q215), booking closing some hours before, confirmed at once or by the driver, and its
 * cancellation rule (Q156; free until 24 hours before for every record made before). Its trip and vehicles are its
 * answers, in the `details` column it has had since migration 032 (`details.transport`).
 *
 * `bookings`, for a transport booking: when its vehicle is free again (Q216), and its trip as booked: the service, the
 * direction, the trip's ends or area, where the visitor is picked up and dropped off, their flight, bags and child
 * seats, the hours, the pickup time back (model.ts, BookedTrip). Empty for the other bookings.
 */
export const migration: Migration = {
  name: '036_transport_booking',

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    const missing = async (table: string, column: string) => (await knex.schema.hasColumn(table, column)) !== true;

    if (await missing('amenities', 'cancellation')) {
      await knex.schema.alterTable('amenities', (t) => {
        t.enu('booking_timing', TIMINGS).nullable();
        t.json('start_times').nullable();
        t.integer('book_until_hours').unsigned().nullable();
        t.boolean('instant_confirm').notNullable().defaultTo(false);
        t.enu('cancellation', CANCELLATIONS).notNullable().defaultTo('free_24h');
      });
    }

    if (await missing('bookings', 'trip')) {
      await knex.schema.alterTable('bookings', (t) => {
        time(t, 'ends_at').nullable();
        t.json('trip').nullable();
        // Which bookings keep a listing's vehicle at a moment (Q216).
        t.index(['listing_id', 'version_id', 'ends_at']);
      });
    }
  },

  async down(knex) {
    await knex.schema.alterTable('bookings', (t) => {
      t.dropIndex(['listing_id', 'version_id', 'ends_at']);
      t.dropColumn('ends_at');
      t.dropColumn('trip');
    });
    await knex.schema.alterTable('amenities', (t) => {
      for (const column of ['booking_timing', 'start_times', 'book_until_hours', 'instant_confirm', 'cancellation']) {
        t.dropColumn(column);
      }
    });
  },
};
