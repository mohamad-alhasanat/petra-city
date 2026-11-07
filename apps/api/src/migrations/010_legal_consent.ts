import type { Migration } from './helpers.ts';
import { time } from './helpers.ts';

/**
 * Which legal texts a person accepted, and when (Q79; Mohamad, 2026-11-07): visitors accept the Terms of Use and the
 * Privacy Policy when they create an account; providers accept the Provider Agreement, and confirm they are 18 or
 * over, when they apply. The version is LEGAL_VERSION (the date of the texts). Empty for accounts and applications
 * made before.
 */
export const migration: Migration = {
  name: '010_legal_consent',

  async up(knex) {
    await knex.schema.alterTable('accounts', (t) => {
      t.string('terms_version', 20).nullable();
      time(t, 'terms_accepted_at').nullable();
    });
    await knex.schema.alterTable('providers', (t) => {
      t.string('agreement_version', 20).nullable();
      time(t, 'agreement_accepted_at').nullable();
    });
  },

  async down(knex) {
    await knex.schema.alterTable('providers', (t) => {
      t.dropColumn('agreement_version');
      t.dropColumn('agreement_accepted_at');
    });
    await knex.schema.alterTable('accounts', (t) => {
      t.dropColumn('terms_version');
      t.dropColumn('terms_accepted_at');
    });
  },
};
