import type { Migration } from './helpers.ts';
import { setEnumValues } from './helpers.ts';

// Values written out, not imported (helpers.ts): a test checks them against ACTIVITY_KINDS in packages/shared.
const BEFORE = [
  'petra_by_night',
  'cooking',
  'turkish_bath',
  'bedouin_dinner',
  'horses',
  'craft_workshop',
  'siq_experience',
  'viator_tour',
];

/**
 * Q82 (Mohamad, 2026-11-07): a tour guide's tours are experiences of the kind "guided tour", shown in the app's new
 * Tour Guides category (a ninth Explore card, a map pill, and a page in the dashboard).
 */
export const migration: Migration = {
  name: '011_guided_tours',
  // The SQLite rebuild switches foreign keys off, which SQLite ignores inside a transaction.
  config: { transaction: false },

  async up(knex) {
    await setEnumValues(knex, 'activities', 'kind', [...BEFORE, 'guided_tour']);
  },

  async down(knex) {
    // Guided tours become plain tours first, so no experience is left with a kind the column no longer allows.
    await knex('activities').where({ kind: 'guided_tour' }).update({ kind: 'viator_tour' });
    await setEnumValues(knex, 'activities', 'kind', BEFORE);
  },
};
