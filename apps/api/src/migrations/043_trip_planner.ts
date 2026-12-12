import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/** What an interest includes (Q284), written out here so the migration never changes. */
interface Rules {
  readonly categories: readonly string[];
  readonly kinds: readonly string[] | null;
  readonly trails: 'none' | 'all' | 'chosen';
  readonly trail_ids: readonly string[];
}

/**
 * The Trip interests list's starter options (the G canvas, board 21, 2026-12-11), which Mohamad renames, adds to or
 * deletes in Choice lists. Where the canvas says "the types you choose", no Things To Do type is chosen yet: Mohamad
 * picks them (CLAUDE.md: invent nothing).
 */
const INTERESTS: readonly (readonly [string, string, Rules])[] = [
  [
    'history_archaeology',
    'History and archaeology',
    { categories: ['archaeological_sites', 'tour_guides'], kinds: null, trails: 'none', trail_ids: [] },
  ],
  [
    'hiking_viewpoints',
    'Hiking and viewpoints',
    { categories: ['viewpoints'], kinds: null, trails: 'all', trail_ids: [] },
  ],
  [
    'food_cooking',
    'Food and cooking',
    { categories: ['restaurants', 'things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
  ],
  [
    'culture_local_life',
    'Culture and local life',
    { categories: ['things_to_do'], kinds: [], trails: 'none', trail_ids: [] },
  ],
  ['family_time', 'Family time', { categories: ['things_to_do'], kinds: [], trails: 'none', trail_ids: [] }],
  ['evenings', 'Evenings', { categories: ['events', 'things_to_do'], kinds: [], trails: 'none', trail_ids: [] }],
];
const LIST = 'trip_interest';

/** A ULID-shaped id (time first) without the shared package, so the migration never changes. */
function ulid(at: number, n: number): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let time = '';
  let t = at + n;
  for (let i = 0; i < 10; i++) {
    time = alphabet[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = randomBytes(16);
  let rand = '';
  for (let i = 0; i < 16; i++) rand += alphabet[(bytes[i] as number) % 32];
  return time + rand;
}

/**
 * The trip planner (Stage G1; Mohamad approved the plan on 2026-12-11 with Q300 and Q301; Q284, Q291).
 *
 * - `places.visit_min`: a site's or viewpoint's own "Time to allow", in minutes (Q291); null uses its category's time
 *   from Settings → Trip planner.
 * - `options.rules`: what an option includes; only the Trip interests list uses it (Q284).
 * - The Trip interests list's starter options (above).
 *
 * Settings → Trip planner keeps its numbers in the `settings` table under `trip_planner`: no table change.
 */
export const migration: Migration = {
  name: '043_trip_planner',

  async up(knex) {
    if (!(await knex.schema.hasColumn('places', 'visit_min'))) {
      await knex.schema.alterTable('places', (t) => {
        t.integer('visit_min').unsigned().nullable();
      });
    }
    if (!(await knex.schema.hasColumn('options', 'rules'))) {
      await knex.schema.alterTable('options', (t) => {
        t.json('rules').nullable();
      });
    }
    // A run that stopped halfway skips the list when it is already there.
    if ((await knex('options').where({ list: LIST }).first('id')) !== undefined) return;
    const now = new Date();
    const at = now.toISOString().replace('T', ' ').replace('Z', '');
    await knex('options').insert(
      INTERESTS.map(([value, label, rules], position) => ({
        id: ulid(now.getTime(), position),
        list: LIST,
        value,
        label: JSON.stringify({ en: label }),
        position,
        system: true,
        providers: false,
        rules: JSON.stringify(rules),
        created_at: at,
        updated_at: at,
      })),
    );
  },

  async down(knex) {
    await knex('options').where({ list: LIST }).delete();
    await knex.schema.alterTable('options', (t) => {
      t.dropColumn('rules');
    });
    await knex.schema.alterTable('places', (t) => {
      t.dropColumn('visit_min');
    });
  },
};
