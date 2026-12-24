import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/**
 * The first options of the new choice list, a driver's Vehicle features and services (Stage H; Mohamad, 2026-12-24,
 * Q339 A: the design's four, Child seat left out, Q333 C), which Mohamad renames, adds to or deletes in Choice lists, and
 * drivers add their own to (Q143). Visitors see them as bullets on the driver's page.
 */
const LIST = 'vehicle_feature';
const OPTIONS: readonly (readonly [string, string])[] = [
  ['air_conditioning', 'Air conditioning'],
  ['wifi', 'Wi-Fi'],
  ['usb_chargers', 'USB chargers'],
  ['phone_holder', 'Phone holder'],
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
 * The new Driver (Stage H1; Mohamad approved the design on 2026-12-24, Q303–Q339). Its answers (the rides, the routes
 * with their points, the car, its features) are in the `details` column amenities have had since migration 032
 * (`details.transport`): no column or table changes. This adds the new list's first options (above).
 */
export const migration: Migration = {
  name: '044_vehicle_features',

  async up(knex) {
    // A run that stopped halfway skips the list when it is already there.
    if ((await knex('options').where({ list: LIST }).first('id')) !== undefined) return;
    const now = new Date();
    const at = now.toISOString().replace('T', ' ').replace('Z', '');
    await knex('options').insert(
      OPTIONS.map(([value, label], position) => ({
        id: ulid(now.getTime(), position),
        list: LIST,
        value,
        label: JSON.stringify({ en: label }),
        position,
        system: true,
        providers: false,
        created_at: at,
        updated_at: at,
      })),
    );
  },

  async down(knex) {
    await knex('options').where({ list: LIST }).delete();
  },
};
