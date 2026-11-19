import type { Migration } from './helpers.ts';

/** The cancellation rules (Q156), written here so the migration never changes. */
const CANCELLATIONS = ['free_24h', 'non_refundable'];

/**
 * Versions, who's coming and cancellation (Stage F5, Mohamad approved 2026-11-19; Q156, Q157, Q160, Q163, Q194–Q201).
 *
 * `activities`: the listing's own columns stay its first version, with its name, its child price (per person) and its
 * group size (one price for the party, up to N people); the children's ages for a child price; its second and third
 * versions (JSON); its cancellation rule, free until 24 hours before for every listing made before (Q198).
 *
 * `bookings`, as booked: the version (empty: the listing's first) and its name; who's coming (empty for bookings made
 * before, which counted `guests` in the price unit); the price lines; the places it holds (a group, one: Q196; a booking
 * made before held its guests); its cancellation rule (free until 24 hours before for those made before).
 */
export const migration: Migration = {
  name: '034_booking_versions',

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    const missing = async (table: string, column: string) => (await knex.schema.hasColumn(table, column)) !== true;

    if (await missing('activities', 'cancellation')) {
      await knex.schema.alterTable('activities', (t) => {
        t.json('version_name').nullable();
        t.integer('child_price_fils').nullable();
        t.integer('group_size').nullable();
        t.integer('child_age_from').nullable();
        t.integer('child_age_to').nullable();
        t.json('versions').nullable();
        t.enu('cancellation', CANCELLATIONS).notNullable().defaultTo('free_24h');
      });
    }

    if (await missing('bookings', 'cancellation')) {
      await knex.schema.alterTable('bookings', (t) => {
        t.string('version_id', 16).nullable();
        t.string('version_name', 60).nullable();
        t.integer('adults').nullable();
        t.integer('children').nullable();
        t.integer('infants').nullable();
        t.json('lines').nullable();
        t.integer('places_used').notNullable().defaultTo(0);
        t.enu('cancellation', CANCELLATIONS).notNullable().defaultTo('free_24h');
      });
      // A booking made before held as many places as its guests.
      await knex('bookings').update({ places_used: knex.ref('guests') });
    }
  },

  async down(knex) {
    await knex.schema.alterTable('bookings', (t) => {
      for (const column of [
        'version_id',
        'version_name',
        'adults',
        'children',
        'infants',
        'lines',
        'places_used',
        'cancellation',
      ]) {
        t.dropColumn(column);
      }
    });
    await knex.schema.alterTable('activities', (t) => {
      for (const column of [
        'version_name',
        'child_price_fils',
        'group_size',
        'child_age_from',
        'child_age_to',
        'versions',
        'cancellation',
      ]) {
        t.dropColumn(column);
      }
    });
  },
};
