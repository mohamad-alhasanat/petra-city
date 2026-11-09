import type { Knex } from 'knex';
import type { Migration } from './helpers.ts';

/**
 * Add a listing in steps, and a listing's details (B1, Mohamad 2026-11-09; Q94, Q96), on the tables a provider's
 * listings live in (places, activities, amenities):
 * - `provider_draft`: the provider saved it and has not sent it for review yet (not in Mohamad's queue);
 * - `included`, `not_included`, `languages`: values of the open choice lists `included_item` and `language` (Q88),
 *   which start empty until Mohamad adds his options;
 * - `wheelchair`, `stroller`: who can join; empty when not said.
 * Existing records get no draft and no details.
 */
const TABLES = ['places', 'activities', 'amenities'] as const;

function build(t: Knex.AlterTableBuilder) {
  t.boolean('provider_draft').notNullable().defaultTo(false);
  t.json('included').nullable();
  t.json('not_included').nullable();
  t.json('languages').nullable();
  t.boolean('wheelchair').nullable();
  t.boolean('stroller').nullable();
}

export const migration: Migration = {
  name: '016_listing_drafts_and_details',

  async up(knex) {
    for (const table of TABLES) {
      // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
      if ((await knex.schema.hasColumn(table, 'provider_draft')) !== true) await knex.schema.alterTable(table, build);
    }
  },

  async down(knex) {
    for (const table of TABLES) {
      await knex.schema.alterTable(table, (t) => {
        t.dropColumn('stroller');
        t.dropColumn('wheelchair');
        t.dropColumn('languages');
        t.dropColumn('not_included');
        t.dropColumn('included');
        t.dropColumn('provider_draft');
      });
    }
  },
};
