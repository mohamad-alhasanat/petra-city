import type { Migration } from './helpers.ts';
import { createTable, id, setEnumValues, time } from './helpers.ts';
import { toDbTime } from '../time.ts';

const KINDS_BEFORE = [
  'application_approved',
  'application_rejected',
  'approval_withdrawn',
  'listing_live',
  'listing_sent_back',
  'offer_live',
  'offer_sent_back',
  'profile_live',
  'profile_sent_back',
  'update',
  'booking_waiting',
  'booking_confirmed',
  'booking_declined',
  'booking_expired',
  'booking_cancelled',
  'booking_new',
  'booking_request',
  'booking_visitor_cancelled',
  'booking_missed',
  'booking_petra_city_cancelled',
  'review_new',
  'review_replied',
  'review_removed',
  'review_report_kept',
  'review_report_removed',
  'review_reply_removed',
  'option_approved',
  'option_renamed',
  'option_swapped',
];
const DOCUMENT_KINDS = [
  'documents_needed',
  'documents_reminder',
  'listings_paused',
  'listings_back',
  'document_checked',
  'document_refused',
];
const TARGETS_BEFORE = [
  'places',
  'activities',
  'amenities',
  'offers',
  'profile',
  'application',
  'update',
  'booking',
  'review',
];
const DOCUMENTS_TARGET = 'documents';

/** The categories that need a checked document (Q173), written here so the migration never changes. */
const DOCUMENT_CATEGORIES = ['tour_guide', 'transport', 'accommodation'];
/** The days a business with listings live today has to get one checked (Q173). */
const GRACE_MS = 30 * 24 * 60 * 60 * 1000;

/** SQLite says "nothing to change" when the allowed values are already these (a run that stopped halfway). */
async function setValues(run: () => Promise<void>) {
  try {
    await run();
  } catch (error) {
    if (!String(error).includes('nothing to change')) throw error;
  }
}

/**
 * Licence documents (Stage F6; Mohamad approved 2026-11-20, Q162, Q173, Q202–Q211):
 * - `provider_documents`: a provider's licence documents, each with its type (a value of the Document types list, Q202),
 *   the listing it names if any (Q203), its file in the private uploads folder, its status (waiting, checked, or not
 *   accepted with a reason) and who added it. Deleted with the provider (the API deletes the files).
 * - `providers.documents_due_at` and `documents_reminders`: a business on Tour Guides, Transportation or Places to stay
 *   with listings live when F6 starts has 30 days to get a document checked, with three reminders (Q173, Q208). Set here
 *   for every such business, from this moment.
 * - `account_notifications`: the documents' notifications, and `documents` as what one opens.
 */
export const migration: Migration = {
  name: '035_licence_documents',
  // SQLite rebuilds account_notifications to widen its allowed values, with foreign keys off: not in a transaction.
  config: { transaction: false },

  async up(knex) {
    if ((await knex.schema.hasTable('provider_documents')) !== true) {
      await createTable(knex, 'provider_documents', (t) => {
        id(t, 'id').primary();
        id(t, 'provider_id').notNullable();
        t.string('type', 64).nullable();
        t.enu('listing_type', ['places', 'activities', 'amenities']).nullable();
        id(t, 'listing_id').nullable();
        t.string('file_key', 200).notNullable();
        t.string('file_name', 200).nullable();
        t.enu('content_type', ['image/webp', 'image/jpeg', 'image/png', 'application/pdf']).notNullable();
        t.integer('bytes').unsigned().notNullable();
        t.enu('status', ['waiting', 'checked', 'refused']).notNullable();
        t.string('note', 300).nullable();
        t.enu('added_by', ['provider', 'petra_city']).notNullable();
        id(t, 'checked_by').nullable();
        time(t, 'checked_at').nullable();
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        t.foreign('provider_id').references('providers.id').onDelete('CASCADE');
        t.index(['provider_id', 'created_at']);
        t.index(['status', 'created_at']);
      });
    }

    if ((await knex.schema.hasColumn('providers', 'documents_due_at')) !== true) {
      await knex.schema.alterTable('providers', (t) => {
        time(t, 'documents_due_at').nullable();
        t.integer('documents_reminders').notNullable().defaultTo(0);
      });
      // The 30 days start now for every approved business on the three pages with a listing live today (Q173).
      const due = toDbTime(new Date(Date.now() + GRACE_MS));
      const live = new Set<string>();
      for (const table of ['places', 'activities', 'amenities']) {
        const ids = (await knex(table)
          .whereNotNull('published_data')
          .whereNotNull('provider_id')
          .pluck('provider_id')) as string[];
        for (const providerId of ids) live.add(providerId);
      }
      const owners = (await knex('providers')
        .where({ status: 'approved' })
        .whereIn('category', DOCUMENT_CATEGORIES)
        .pluck('id')) as string[];
      const affected = owners.filter((providerId) => live.has(providerId));
      if (affected.length > 0) await knex('providers').whereIn('id', affected).update({ documents_due_at: due });
    }

    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', [...KINDS_BEFORE, ...DOCUMENT_KINDS]));
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', [...TARGETS_BEFORE, DOCUMENTS_TARGET], {
        nullable: true,
      }),
    );
  },

  async down(knex) {
    await knex('account_notifications')
      .whereIn('kind', DOCUMENT_KINDS)
      .orWhere({ target_type: DOCUMENTS_TARGET })
      .delete();
    await setValues(() =>
      setEnumValues(knex, 'account_notifications', 'target_type', TARGETS_BEFORE, { nullable: true }),
    );
    await setValues(() => setEnumValues(knex, 'account_notifications', 'kind', KINDS_BEFORE));
    for (const column of ['documents_reminders', 'documents_due_at']) {
      if ((await knex.schema.hasColumn('providers', column)) === true) {
        await knex.schema.alterTable('providers', (t) => {
          t.dropColumn(column);
        });
      }
    }
    await knex.schema.dropTableIfExists('provider_documents');
  },
};
