import type { Knex } from 'knex';
import type { Migration } from './helpers.ts';
import { setIdNullable } from './helpers.ts';

// Values written out, not imported (helpers.ts): a test checks them against PRICE_UNITS in packages/shared.
const PRICE_UNITS = ['person', 'night', 'trip', 'hour', 'group'];

/** The tables a provider's listings and offers live in. */
const LISTING_TABLES = ['places', 'activities', 'amenities', 'offers'];

/** Who owns it, and why Mohamad sent it back: on every listing and offer. */
function ownership(t: Knex.AlterTableBuilder) {
  t.specificType('provider_id', 'char(26)').nullable();
  t.text('review_note').nullable();
  // The index first, so MySQL uses it for the foreign key instead of adding a second one.
  t.index(['provider_id']);
  // Deleting a provider's account (or the 14-day deletion of a rejected application) keeps the record, unowned.
  t.foreign('provider_id').references('providers.id').onDelete('SET NULL');
}

/** Contact and one price in JOD (in fils, 1 JOD = 1,000 fils) with its unit (Q83). */
function contactAndPrice(t: Knex.AlterTableBuilder) {
  t.string('phone', 32).nullable();
  t.string('whatsapp', 32).nullable();
  t.integer('price_fils').unsigned().nullable();
  t.enu('price_unit', PRICE_UNITS).nullable();
}

/**
 * Provider listings and offers (M2.1; Mohamad, 2026-11-07, Q81–Q86). An approved provider creates and edits their own
 * restaurants and places to stay (places), experiences and guided tours (activities), transport services (amenities)
 * and offers. They use the same tables, workflow and content pack as every record: each new listing or change waits for
 * Mohamad's review, and the app keeps the published version meanwhile (Q55, Q86).
 *
 * - `provider_id`: the provider who owns it; `review_note`: why it was sent back (the provider sees it).
 * - `created_by` may be empty: a listing a provider created has no dashboard author.
 * - Contact (phone, WhatsApp, website) and price: one price in JOD with a unit; a restaurant a price range in words.
 * - Experiences get opening hours (Q85), as places and services already have.
 */
export const migration: Migration = {
  name: '012_provider_listings',
  // SQLite rebuilds the tables to let created_by be empty, with foreign keys off: not inside a transaction.
  config: { transaction: false },

  async up(knex) {
    // MySQL cannot undo a schema change, so a table already done (a run that stopped halfway) is skipped.
    const alter = async (table: string, build: (t: Knex.AlterTableBuilder) => void) => {
      if ((await knex.schema.hasColumn(table, 'provider_id')) !== true) await knex.schema.alterTable(table, build);
    };
    await alter('places', (t) => {
      ownership(t);
      contactAndPrice(t);
      t.json('price_info').nullable();
    });
    await alter('activities', (t) => {
      ownership(t);
      contactAndPrice(t);
      t.string('website', 2048).nullable();
      t.json('hours').nullable();
    });
    await alter('amenities', (t) => {
      ownership(t);
      contactAndPrice(t);
      t.string('website', 2048).nullable();
    });
    await alter('offers', (t) => {
      ownership(t);
    });
    for (const table of LISTING_TABLES) await setIdNullable(knex, table, 'created_by', true);
  },

  async down(knex) {
    for (const table of LISTING_TABLES) {
      const unowned = await knex(table).whereNull('created_by').first('id');
      if (unowned) throw new Error(`${table} has records created by providers: they need a dashboard author first`);
      await setIdNullable(knex, table, 'created_by', false);
    }
    const dropOwnership = (t: Knex.AlterTableBuilder) => {
      t.dropForeign(['provider_id']);
      t.dropIndex(['provider_id']);
      t.dropColumn('provider_id');
      t.dropColumn('review_note');
    };
    const dropContact = (t: Knex.AlterTableBuilder) => {
      for (const column of ['phone', 'whatsapp', 'price_fils', 'price_unit']) t.dropColumn(column);
    };
    await knex.schema.alterTable('offers', dropOwnership);
    await knex.schema.alterTable('amenities', (t) => {
      dropOwnership(t);
      dropContact(t);
      t.dropColumn('website');
    });
    await knex.schema.alterTable('activities', (t) => {
      dropOwnership(t);
      dropContact(t);
      t.dropColumn('website');
      t.dropColumn('hours');
    });
    await knex.schema.alterTable('places', (t) => {
      dropOwnership(t);
      dropContact(t);
      t.dropColumn('price_info');
    });
  },
};
