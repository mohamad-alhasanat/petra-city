import type { Migration } from './helpers.ts';
import { createTable, id, setEnumValues, time } from './helpers.ts';

const STATUSES_BEFORE = ['waiting', 'confirmed', 'declined', 'expired', 'cancelled', 'checked_in'];
/** Being paid (its places kept 15 minutes, Q152 A), and not paid (nothing charged; its places went back). */
const STATUSES_ADDED = ['paying', 'unpaid'];

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Payments in a sandbox (Part 6, C3; Mohamad approved 2026-11-17 with Q152 A and Q153 A):
 * - `payments`: each charge (the visitor pays the whole total when booking, Q105 A) and each refund (by the rules,
 *   Q79), in fils, with the payment company (only the sandbox until the real one is chosen, Q102), the company's own
 *   reference, how it was paid, and the receipt's number once done: one sequence for payments and refunds, each
 *   number once, in order (Q103). The payment page's key is kept only as a hash. Kept with the booking, as Jordanian
 *   accounting law requires.
 * - `bookings.status`: `paying` (waiting for its payment; its places are kept 15 minutes from the booking, Q152 A) and
 *   `unpaid` (not paid in time, or left by the visitor: nothing was charged, the places went back to others).
 */
export const migration: Migration = {
  name: '030_payments',
  // SQLite rebuilds bookings to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    await setValues(() => setEnumValues(knex, 'bookings', 'status', [...STATUSES_BEFORE, ...STATUSES_ADDED]));
    if ((await knex.schema.hasTable('payments')) !== true) {
      await createTable(knex, 'payments', (t) => {
        id(t, 'id').primary();
        id(t, 'booking_id').notNullable();
        t.enu('kind', ['charge', 'refund']).notNullable();
        t.enu('status', ['pending', 'done', 'failed', 'cancelled']).notNullable();
        t.integer('amount_fils').unsigned().notNullable();
        t.enu('company', ['sandbox']).notNullable();
        t.string('company_ref', 100).nullable();
        t.string('method', 60).nullable();
        t.integer('receipt_no').unsigned().nullable().unique();
        id(t, 'refund_of').nullable();
        t.string('token_hash', 64).nullable().unique();
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        time(t, 'done_at').nullable();
        t.foreign('booking_id').references('bookings.id').onDelete('RESTRICT');
        t.foreign('refund_of').references('payments.id').onDelete('RESTRICT');
        t.index(['booking_id', 'created_at']);
        t.index(['status', 'created_at']);
      });
    }
  },

  async down(knex) {
    await knex.schema.dropTableIfExists('payments');
    // Bookings in the new statuses leave with them: a booking never paid holds nothing (Q90's rule does not apply to
    // a rollback, which only runs in development and tests).
    await knex('bookings').whereIn('status', STATUSES_ADDED).delete();
    await setValues(() => setEnumValues(knex, 'bookings', 'status', STATUSES_BEFORE));
  },
};
