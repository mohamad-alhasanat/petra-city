import type { Migration } from './helpers.ts';
import { setEnumValues } from './helpers.ts';

// Values written out, not imported (helpers.ts): a test checks them against NODE_TYPES in packages/shared.
const BEFORE = [
  'junction',
  'stairs_start',
  'stairs_end',
  'viewpoint',
  'water',
  'toilet',
  'first_aid',
  'safe_high_ground',
  'ar_waypoint',
];

/**
 * Q62 (Mohamad, 2026-11-05): a point of the path network can be an exit, so "Take me to the exit" (task 3.4) can route
 * the visitor to the nearest one.
 */
export const migration: Migration = {
  name: '005_exit_points',
  // The SQLite rebuild switches foreign keys off, which SQLite ignores inside a transaction.
  config: { transaction: false },

  async up(knex) {
    await setEnumValues(knex, 'trail_nodes', 'type', [...BEFORE, 'exit']);
  },

  async down(knex) {
    // Exits become plain junctions first, so no point is left with a type the column no longer allows.
    await knex('trail_nodes').where({ type: 'exit' }).update({ type: 'junction' });
    await setEnumValues(knex, 'trail_nodes', 'type', BEFORE);
  },
};
