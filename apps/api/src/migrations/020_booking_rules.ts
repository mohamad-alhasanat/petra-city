import type { Knex } from 'knex';
import type { Migration } from './helpers.ts';

/**
 * A listing's booking rules (C1, Mohamad 2026-11-10; Q104–Q108), on `activities` (Things To Do and Tour Guides are
 * booked first, Q104):
 * - `booking_timing`: at set start times, or any time in the opening hours; empty: not bookable yet;
 * - `start_times`: the start times, Petra time ("18:30"), in the order of the day;
 * - `book_until_hours`: booking closes this many hours before the start (0–72);
 * - `max_guests`: the most guests in one booking (1–99);
 * - `instant_confirm`: bookings are confirmed at once (Q106); otherwise the provider confirms within 24 hours;
 * - `meeting_point`: where to meet, in words (its pin is the listing's lng/lat).
 * Existing records get no rules, so nothing becomes bookable by itself.
 */
function build(t: Knex.AlterTableBuilder) {
  t.enu('booking_timing', ['start_times', 'opening_hours']).nullable();
  t.json('start_times').nullable();
  t.integer('book_until_hours').unsigned().nullable();
  t.integer('max_guests').unsigned().nullable();
  t.boolean('instant_confirm').notNullable().defaultTo(false);
  t.json('meeting_point').nullable();
}

export const migration: Migration = {
  name: '020_booking_rules',

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    if ((await knex.schema.hasColumn('activities', 'booking_timing')) !== true) {
      await knex.schema.alterTable('activities', build);
    }
  },

  async down(knex) {
    await knex.schema.alterTable('activities', (t) => {
      t.dropColumn('meeting_point');
      t.dropColumn('instant_confirm');
      t.dropColumn('max_guests');
      t.dropColumn('book_until_hours');
      t.dropColumn('start_times');
      t.dropColumn('booking_timing');
    });
  },
};
