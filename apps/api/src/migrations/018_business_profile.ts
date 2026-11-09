import type { Migration } from './helpers.ts';

/**
 * The business profile (B3, Mohamad 2026-11-09; Q95), on `providers`: the name shown to visitors, a short about, the
 * languages they speak, their logo and cover photo, and its review (where it stands, the approved copy the app shows,
 * the reason it was sent back, a revision, and when it was sent). Existing providers have no profile yet.
 *
 * The photo columns have no foreign key: adding one to an existing table rebuilds it on SQLite. Photos are kept while
 * the profile or its approved copy uses them, and deleted after (content/delete.ts, dropUnusedMedia).
 */
export const migration: Migration = {
  name: '018_business_profile',

  async up(knex) {
    if ((await knex.schema.hasColumn('providers', 'profile_status')) === true) return;
    await knex.schema.alterTable('providers', (t) => {
      t.string('display_name', 200).nullable();
      t.json('about').nullable();
      t.json('languages').nullable();
      t.specificType('logo_media_id', 'char(26)').nullable();
      t.specificType('cover_media_id', 'char(26)').nullable();
      t.enu('profile_status', ['draft', 'in_review', 'published']).nullable();
      t.json('profile_published').nullable();
      t.string('profile_review_note', 1000).nullable();
      t.integer('profile_revision').unsigned().notNullable().defaultTo(0);
      t.datetime('profile_sent_at', { precision: 3 }).nullable();
    });
  },

  async down(knex) {
    await knex.schema.alterTable('providers', (t) => {
      t.dropColumn('profile_sent_at');
      t.dropColumn('profile_revision');
      t.dropColumn('profile_review_note');
      t.dropColumn('profile_published');
      t.dropColumn('profile_status');
      t.dropColumn('cover_media_id');
      t.dropColumn('logo_media_id');
      t.dropColumn('languages');
      t.dropColumn('about');
      t.dropColumn('display_name');
    });
  },
};
