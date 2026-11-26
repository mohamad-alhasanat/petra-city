import type { Migration } from './helpers.ts';
import { createTable, id, setEnumValues, time } from './helpers.ts';

/** The values as written here, so the migration never changes. */
const TOUR_RULES = ['free_24h', 'non_refundable'];
const STAY_RULES = ['free_24h', 'free_3d', 'free_7d', 'free_14d', 'non_refundable'];

/**
 * Places to stay booked in the app (Stage F9; Mohamad approved 2026-11-26; Q230–Q237).
 *
 * `places`, for a place to stay guests book: confirmed at once or by the place within 24 hours (Q106, Q230); the last
 * booking for a night (0: until check-in closes; or 6, 24 or 48 hours before check-in); its cancellation rule (Q156:
 * free until 1, 3, 7 or 14 days before check-in, or non-refundable; free until 1 day before for every place made
 * before). Its room types' minimum nights and prices for chosen dates are its answers (`details.stay`, migration 032).
 *
 * `bookings`, for a place to stay's booking: its stay as booked (model.ts, BookedStay: check-out, nights, room types,
 * children's ages, cribs, arrival); its cancellation rule may be a stay's too.
 *
 * `stay_nights`: the rooms each booking takes each night (Q230), so rooms left are counted in one query.
 * `room_nights`: the rooms of a room type a place keeps back on a night (other sites, walk-in guests, repairs; Q230).
 */
export const migration: Migration = {
  name: '038_stay_booking',
  // SQLite rebuilds bookings to widen its cancellation rules, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    const missing = async (table: string, column: string) => (await knex.schema.hasColumn(table, column)) !== true;

    if (await missing('places', 'cancellation')) {
      await knex.schema.alterTable('places', (t) => {
        t.boolean('instant_confirm').notNullable().defaultTo(false);
        t.integer('book_until_hours').unsigned().notNullable().defaultTo(0);
        t.enu('cancellation', STAY_RULES).notNullable().defaultTo('free_24h');
      });
    }

    if (await missing('bookings', 'stay')) {
      await knex.schema.alterTable('bookings', (t) => {
        t.json('stay').nullable();
      });
      await setEnumValues(knex, 'bookings', 'cancellation', STAY_RULES);
    }

    if ((await knex.schema.hasTable('stay_nights')) !== true) {
      await createTable(knex, 'stay_nights', (t) => {
        id(t, 'booking_id').notNullable();
        id(t, 'listing_id').notNullable();
        t.string('room_id', 16).notNullable();
        t.date('night').notNullable();
        t.integer('rooms').unsigned().notNullable();
        t.primary(['booking_id', 'room_id', 'night']);
        t.foreign('booking_id').references('bookings.id').onDelete('CASCADE');
        // Rooms taken by a stay's room type on its nights (Q230).
        t.index(['listing_id', 'night']);
      });
    }

    if ((await knex.schema.hasTable('room_nights')) !== true) {
      await createTable(knex, 'room_nights', (t) => {
        id(t, 'listing_id').notNullable();
        t.string('room_id', 16).notNullable();
        t.date('night').notNullable();
        t.integer('kept_back').unsigned().notNullable();
        time(t, 'updated_at').notNullable();
        t.primary(['listing_id', 'room_id', 'night']);
        t.foreign('listing_id').references('places.id').onDelete('CASCADE');
      });
    }
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('room_nights');
    await knex.schema.dropTableIfExists('stay_nights');
    await setEnumValues(knex, 'bookings', 'cancellation', TOUR_RULES);
    await knex.schema.alterTable('bookings', (t) => {
      t.dropColumn('stay');
    });
    await knex.schema.alterTable('places', (t) => {
      for (const column of ['instant_confirm', 'book_until_hours', 'cancellation']) t.dropColumn(column);
    });
  },
};
