import type { Migration } from './helpers.ts';
import { createTable, id, setEnumValues, time } from './helpers.ts';

/** The values as written here, so the migration never changes. */
const PAYOUT_METHODS = ['iban', 'cliq_alias', 'cliq_mobile'];
const KINDS_BEFORE = ['charge', 'refund'];
const COMPANIES_BEFORE = ['sandbox'];

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Earnings, payouts and contact details (C4; Mohamad approved the plan, the canvas and this migration on 2026-11-29;
 * Q246–Q271).
 *
 * `payout_details`: where a provider is paid (Q247): an IBAN, a CliQ alias or a CliQ mobile number, with the account
 * holder's name, sealed (AES-256-GCM, the server's `PAYOUT_KEY`); only its last 4 characters are kept readable. It
 * leaves with the provider.
 *
 * `payouts`: each payout Petra City marks paid (C4.2): numbered (PO-000001 onwards, each number once), the payout day
 * and the last service day it covers (the 22nd and the 20th, Q246, Q250, Q251), the amount, the fee Petra City paid
 * (Q252), the transfer's reference, where it went (how, and the last 4 characters), whether it was the sandbox's
 * money (Q248), who marked it and when. Kept as Jordanian accounting law requires; the provider leaves it (set to
 * empty) when deleted.
 *
 * `bookings`: the payout it was paid in; the visitor's phone as booked (Q266; it leaves the booking when the contact
 * details close); when its contact details open and close (Q262–Q264); "Provider didn't show" (C4.2, Q255, Q258): when
 * Petra City marked it, and who.
 *
 * `accounts.phone`: the visitor's phone, kept for their next booking (Q266). `providers.visitor_phone`: the phone a
 * provider shows their visitors (Q263); `providers.leaving_at`: when a provider asked to delete their account while
 * still owed money, so their last payout is made even under 20 JOD (Q249).
 *
 * `payments`: a refund sent by hand when the payment company could not make it (`company` `manual`), and a visitor's
 * bank reversing a payment (`kind` `chargeback`, Q259, Q261).
 */
export const migration: Migration = {
  name: '040_payouts',
  // SQLite rebuilds payments to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    const missing = async (table: string, column: string) => (await knex.schema.hasColumn(table, column)) !== true;

    if ((await knex.schema.hasTable('payout_details')) !== true) {
      await createTable(knex, 'payout_details', (t) => {
        id(t, 'provider_id').primary();
        t.enu('method', PAYOUT_METHODS).notNullable();
        t.text('sealed').notNullable();
        t.string('ending', 8).notNullable();
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        t.foreign('provider_id').references('providers.id').onDelete('CASCADE');
      });
    }

    if ((await knex.schema.hasTable('payouts')) !== true) {
      await createTable(knex, 'payouts', (t) => {
        id(t, 'id').primary();
        t.integer('number').unsigned().notNullable().unique();
        id(t, 'provider_id').nullable();
        t.string('provider_name', 200).notNullable();
        t.date('payout_day').notNullable();
        t.date('last_service_day').notNullable();
        t.integer('amount_fils').unsigned().notNullable();
        t.integer('bookings').unsigned().notNullable();
        t.integer('fee_fils').unsigned().nullable();
        t.string('reference', 100).nullable();
        t.enu('method', PAYOUT_METHODS).notNullable();
        t.string('ending', 8).notNullable();
        t.boolean('sandbox').notNullable();
        t.date('paid_on').notNullable();
        id(t, 'paid_by').nullable();
        time(t, 'created_at').notNullable();
        t.foreign('provider_id').references('providers.id').onDelete('SET NULL');
        t.index(['provider_id', 'payout_day']);
        t.index(['payout_day']);
      });
    }

    if (await missing('bookings', 'payout_id')) {
      await knex.schema.alterTable('bookings', (t) => {
        id(t, 'payout_id').nullable();
        t.string('visitor_phone', 20).nullable();
        time(t, 'contacts_open_at').nullable();
        time(t, 'contacts_close_at').nullable();
        time(t, 'no_show_at').nullable();
        id(t, 'no_show_by').nullable();
        t.index(['payout_id']);
        // Bookings the provider cancelled after their contact details were shared (the dashboard's flag, Q265).
        t.index(['provider_id', 'cancelled_by']);
      });
    }

    if (await missing('accounts', 'phone')) {
      await knex.schema.alterTable('accounts', (t) => {
        t.string('phone', 20).nullable();
      });
    }

    if (await missing('providers', 'visitor_phone')) {
      await knex.schema.alterTable('providers', (t) => {
        t.string('visitor_phone', 20).nullable();
        time(t, 'leaving_at').nullable();
      });
    }

    await setValues(() => setEnumValues(knex, 'payments', 'kind', [...KINDS_BEFORE, 'chargeback']));
    await setValues(() => setEnumValues(knex, 'payments', 'company', [...COMPANIES_BEFORE, 'manual']));
  },

  async down(knex) {
    // Chargebacks and refunds sent by hand leave with the values that name them.
    await knex('payments').where({ kind: 'chargeback' }).orWhere({ company: 'manual' }).delete();
    await setValues(() => setEnumValues(knex, 'payments', 'company', COMPANIES_BEFORE));
    await setValues(() => setEnumValues(knex, 'payments', 'kind', KINDS_BEFORE));
    await knex.schema.alterTable('providers', (t) => {
      t.dropColumn('leaving_at');
      t.dropColumn('visitor_phone');
    });
    await knex.schema.alterTable('accounts', (t) => {
      t.dropColumn('phone');
    });
    await knex.schema.alterTable('bookings', (t) => {
      t.dropIndex(['provider_id', 'cancelled_by']);
      t.dropIndex(['payout_id']);
      t.dropColumn('no_show_by');
      t.dropColumn('no_show_at');
      t.dropColumn('contacts_close_at');
      t.dropColumn('contacts_open_at');
      t.dropColumn('visitor_phone');
      t.dropColumn('payout_id');
    });
    await knex.schema.dropTableIfExists('payouts');
    await knex.schema.dropTableIfExists('payout_details');
  },
};
