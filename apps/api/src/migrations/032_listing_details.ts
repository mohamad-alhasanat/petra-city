import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/** The tables of the providers' listings (and Petra City's own records of the same kinds). */
const TABLES = ['places', 'activities', 'amenities'] as const;

/** The tour's fitness levels (Stage F3), a built-in choice list, with their first words. */
const FITNESS: readonly (readonly [string, string])[] = [
  ['easy', 'Easy'],
  ['moderate', 'Moderate'],
  ['challenging', 'Challenging'],
];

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
 * A listing's answers to its category's own questions (Stage F3, Mohamad approved 2026-11-19): one JSON field,
 * `details`, on the three listing tables, holding a tour's answers now and the other categories' from F4 on. Empty for
 * every record until someone answers. The fitness levels join the choice lists as a built-in list (Q88); how visitors
 * get around, what to bring and who it is not suitable for are open lists that start empty (CLAUDE.md: invent nothing).
 */
export const migration: Migration = {
  name: '032_listing_details',

  async up(knex) {
    for (const table of TABLES) {
      // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
      if ((await knex.schema.hasColumn(table, 'details')) !== true) {
        await knex.schema.alterTable(table, (t) => {
          t.json('details').nullable();
        });
      }
    }
    if ((await knex('options').where({ list: 'fitness' }).first('id')) === undefined) {
      const now = new Date();
      const at = now.toISOString().replace('T', ' ').replace('Z', '');
      await knex('options').insert(
        FITNESS.map(([value, label], position) => ({
          id: ulid(now.getTime(), position),
          list: 'fitness',
          value,
          label: JSON.stringify({ en: label }),
          position,
          system: true,
          providers: false,
          created_at: at,
          updated_at: at,
        })),
      );
    }
  },

  async down(knex) {
    await knex('options').where({ list: 'fitness' }).delete();
    for (const table of TABLES) {
      await knex.schema.alterTable(table, (t) => {
        t.dropColumn('details');
      });
    }
  },
};
