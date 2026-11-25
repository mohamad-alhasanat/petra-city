import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';
import { createTable, id, time } from './helpers.ts';

/**
 * The first options of the four new choice lists (Stage F8; Mohamad approved 2026-11-25, Q224 A, Q164): a place to
 * stay's facilities, a room type's features and bed types, as on the F8 canvas (board 8), and the official ratings built
 * in (5 to 1 stars, not rated), with their first words. Mohamad renames, adds to or deletes them in Choice lists; the
 * official ratings' built-in ones stay (the app reads their stars), his own classes join them.
 */
const LISTS: Readonly<
  Record<'facility' | 'room_feature' | 'bed_type' | 'official_rating', readonly (readonly [string, string])[]>
> = {
  facility: [
    ['wifi', 'Wi-Fi'],
    ['parking', 'Parking'],
    ['restaurant', 'Restaurant'],
    ['swimming_pool', 'Swimming pool'],
    ['garden_or_terrace', 'Garden or terrace'],
    ['front_desk_24h', '24-hour front desk'],
    ['luggage_storage', 'Luggage storage'],
    ['laundry', 'Laundry'],
    ['lift', 'Lift'],
    ['visitor_centre_shuttle', 'Shuttle to the Visitor Centre'],
  ],
  room_feature: [
    ['private_bathroom', 'Private bathroom'],
    ['shared_bathroom', 'Shared bathroom'],
    ['air_conditioning', 'Air conditioning'],
    ['heating', 'Heating'],
    ['balcony_or_terrace', 'Balcony or terrace'],
    ['kitchen', 'Kitchen'],
    ['fridge', 'Fridge'],
    ['kettle', 'Kettle'],
    ['tv', 'TV'],
    ['wheelchair_room', 'Wheelchair-accessible room'],
  ],
  bed_type: [
    ['single_bed', 'Single bed'],
    ['double_bed', 'Double bed'],
    ['large_double_bed', 'Large double bed'],
    ['bunk_bed', 'Bunk bed'],
    ['sofa_bed', 'Sofa bed'],
    ['floor_mattress', 'Floor mattress'],
  ],
  official_rating: [
    ['stars_5', '5 stars'],
    ['stars_4', '4 stars'],
    ['stars_3', '3 stars'],
    ['stars_2', '2 stars'],
    ['stars_1', '1 star'],
    ['not_rated', 'Not rated'],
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
 * Places to stay's details (Stage F8; Mohamad approved the canvas and the plan on 2026-11-25; Q220–Q228).
 *
 * `places.official_rating`: a place to stay's official rating (Q164–Q167), a value of the `official_rating` list, set
 * only by Mohamad from the place's certificate. A provider's save never writes it; his change goes to the live copy too.
 * The stay's own answers and room types are in the `details` column it has had since migration 032 (`details.stay`).
 *
 * `settings`: Petra City's own settings, one row each (key → JSON value), set by the owner in the dashboard. The first:
 * the pin a place to stay's distance is measured from (Q228).
 *
 * The four new choice lists' first options (above).
 */
export const migration: Migration = {
  name: '037_stay_details',

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    if ((await knex.schema.hasColumn('places', 'official_rating')) !== true) {
      await knex.schema.alterTable('places', (t) => {
        t.string('official_rating', 64).nullable();
      });
    }

    if ((await knex.schema.hasTable('settings')) !== true) {
      await createTable(knex, 'settings', (t) => {
        t.string('key', 64).primary();
        t.text('value').notNullable();
        time(t, 'updated_at').notNullable();
        // The dashboard user who set it (null once their account is gone).
        id(t, 'updated_by').nullable();
      });
    }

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
    await knex.schema.dropTableIfExists('settings');
    await knex.schema.alterTable('places', (t) => {
      t.dropColumn('official_rating');
    });
  },
};
