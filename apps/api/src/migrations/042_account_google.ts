import type { Migration } from './helpers.ts';
import { setEnumValues, time } from './helpers.ts';

/** The values as written here, so the migration never changes. */
const PURPOSES_BEFORE = ['verify_email', 'reset_password'];
const LINK_GOOGLE = 'link_google';

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Google sign-in (M1.4; Mohamad, 2026-11-29, Q269–Q271; plan and canvas approved 2026-12-02 with Q272–Q275): the ID
 * Google gives the linked Google account (its `sub`, never reused by Google), so one Google account opens one Petra City
 * account, and when it was linked (Account settings shows it). A code of its own links a Google account the first time
 * to an existing account on an address Google cannot vouch for (Q274 A).
 */
export const migration: Migration = {
  name: '042_account_google',
  // SQLite rebuilds account_codes to widen its allowed purposes, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    if (!(await knex.schema.hasColumn('accounts', 'google_sub'))) {
      await knex.schema.alterTable('accounts', (t) => {
        t.string('google_sub', 255).nullable().unique();
        time(t, 'google_linked_at').nullable();
      });
    }
    await setValues(() => setEnumValues(knex, 'account_codes', 'purpose', [...PURPOSES_BEFORE, LINK_GOOGLE]));
  },

  async down(knex) {
    await knex('account_codes').where({ purpose: LINK_GOOGLE }).delete();
    await setValues(() => setEnumValues(knex, 'account_codes', 'purpose', PURPOSES_BEFORE));
    await knex.schema.alterTable('accounts', (t) => {
      t.dropUnique(['google_sub']);
      t.dropColumn('google_sub');
      t.dropColumn('google_linked_at');
    });
  },
};
