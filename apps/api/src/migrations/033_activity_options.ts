import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/**
 * The first options of two open choice lists (Stage F4, Mohamad approved 2026-11-19): a food experience's dietary
 * options (Q187) and who leads an experience (Q191), the approved plan's four each, with their first words. Open lists:
 * Mohamad renames, adds to or deletes them in Choice lists, and providers can add their own (Part 4).
 */
const LISTS: Readonly<Record<'dietary' | 'led_by', readonly (readonly [string, string])[]>> = {
  dietary: [
    ['vegetarian', 'Vegetarian'],
    ['vegan', 'Vegan'],
    ['halal', 'Halal'],
    ['gluten_free', 'Gluten-free'],
  ],
  led_by: [
    ['guide', 'Guide'],
    ['instructor', 'Instructor'],
    ['chef', 'Chef'],
    ['host', 'Host'],
  ],
};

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

export const migration: Migration = {
  name: '033_activity_options',

  async up(knex) {
    const now = new Date();
    const at = now.toISOString().replace('T', ' ').replace('Z', '');
    let n = 0;
    for (const [list, options] of Object.entries(LISTS)) {
      // A run that stopped halfway skips a list already there.
      if ((await knex('options').where({ list }).first('id')) !== undefined) continue;
      await knex('options').insert(
        options.map(([value, label], position) => ({
          id: ulid(now.getTime(), n++),
          list,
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
    await knex('options').whereIn('list', Object.keys(LISTS)).delete();
  },
};
