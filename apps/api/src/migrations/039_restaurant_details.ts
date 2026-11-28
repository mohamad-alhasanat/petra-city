import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/**
 * The first options of the two new choice lists (Stage F10; Mohamad approved the canvas and the plan on 2026-11-27,
 * Q241 A, Q242 A): the meals a restaurant serves, built in (the Meals filter works with them: Mohamad renames and
 * reorders them, never adds or deletes), and a restaurant's seating and features, the starter options on the F10 canvas
 * (board 9), which Mohamad renames, adds to or deletes in Choice lists.
 */
const LISTS: Readonly<Record<'meal' | 'restaurant_feature', readonly (readonly [string, string])[]>> = {
  meal: [
    ['breakfast', 'Breakfast'],
    ['lunch', 'Lunch'],
    ['dinner', 'Dinner'],
    ['coffee_desserts', 'Coffee and desserts'],
  ],
  restaurant_feature: [
    ['indoor_seating', 'Indoor seating'],
    ['outdoor_terrace', 'Outdoor terrace'],
    ['rooftop', 'Rooftop'],
    ['view', 'View'],
    ['family_area', 'Family area'],
    ['private_room', 'Private room'],
    ['takeaway', 'Takeaway'],
    ['delivery', 'Delivery'],
    ['wifi', 'Wi-Fi'],
    ['parking', 'Parking'],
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

/**
 * Restaurants' details (Stage F10; Mohamad, 2026-11-27, Q238–Q245).
 *
 * A restaurant's answers and menu are in the `details` column places have had since migration 032
 * (`details.restaurant`): no column or table changes. This adds the two new lists' first options (above).
 */
export const migration: Migration = {
  name: '039_restaurant_details',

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
