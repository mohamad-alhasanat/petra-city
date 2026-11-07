import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';
import { createTable, id, setColumnText, time } from './helpers.ts';

// Values and words written out, not imported (helpers.ts): a test checks the lists against packages/shared.
const ACTIVITY_KINDS = [
  'petra_by_night',
  'cooking',
  'turkish_bath',
  'bedouin_dinner',
  'horses',
  'craft_workshop',
  'siq_experience',
  'viator_tour',
  'guided_tour',
];
const PRICE_UNITS = ['person', 'night', 'trip', 'hour', 'group'];

/** The built-in options, with the words the dashboard used for them until now. */
const BUILT_IN: Record<string, [string, string][]> = {
  activity_kind: [
    ['petra_by_night', 'Petra by Night'],
    ['cooking', 'Cooking'],
    ['turkish_bath', 'Turkish bath'],
    ['bedouin_dinner', 'Bedouin dinner'],
    ['horses', 'Horses'],
    ['craft_workshop', 'Craft workshop'],
    ['siq_experience', 'The SIQ experience'],
    ['viator_tour', 'Viator tour'],
    ['guided_tour', 'Guided tour'],
  ],
  price_unit: [
    ['person', 'Per person'],
    ['night', 'Per night'],
    ['trip', 'Per trip'],
    ['hour', 'Per hour'],
    ['group', 'Per group'],
  ],
  place_category: [
    ['landmark', 'Archaeological site'],
    ['village', 'Village'],
    ['nature_viewpoint', 'Viewpoint'],
    ['food', 'Restaurant'],
    ['accommodation', 'Accommodation'],
    ['visitor_center', 'Visitor center'],
    ['other', 'Other'],
  ],
  amenity_type: [
    ['toilet', 'Toilets'],
    ['water', 'Water'],
    ['first_aid', 'First aid'],
    ['atm', 'ATM'],
    ['pharmacy', 'Pharmacy'],
    ['transport', 'Transport'],
    ['visitor_center', 'Visitor center'],
    ['sos', 'SOS'],
  ],
  alert_type: [
    ['flood', 'Flood'],
    ['heat', 'Heat'],
    ['closure', 'Closure'],
    ['other', 'Other'],
  ],
  alert_severity: [
    ['info', 'Information'],
    ['warning', 'Warning'],
    ['danger', 'Danger'],
  ],
  node_type: [
    ['junction', 'Junction'],
    ['stairs_start', 'Stairs start'],
    ['stairs_end', 'Stairs end'],
    ['viewpoint', 'Viewpoint'],
    ['water', 'Water'],
    ['toilet', 'Toilet'],
    ['first_aid', 'First aid'],
    ['safe_high_ground', 'Safe high ground'],
    ['ar_waypoint', 'AR waypoint'],
    ['exit', 'Exit'],
  ],
  difficulty: [
    ['easy', 'Easy'],
    ['moderate', 'Moderate'],
    ['hard', 'Hard'],
  ],
  shade: [
    ['none', 'No shade'],
    ['partial', 'Some shade'],
    ['full', 'Shaded'],
  ],
  provider_category: [
    ['transport', 'Driver / Transportation'],
    ['tour_guide', 'Tour Guide'],
    ['restaurant', 'Restaurant'],
    ['accommodation', 'Accommodation (hotel or camp)'],
    ['experience', 'Things To Do (activity or experience)'],
  ],
};
/** The experience kinds providers choose from until Mohamad changes it (Petra City's own and Tour Guides' excluded). */
const FOR_PROVIDERS = ['cooking', 'turkish_bath', 'bedouin_dinner', 'horses', 'craft_workshop'];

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

const PRICE_TABLES = ['places', 'activities', 'amenities'];

/**
 * Choice lists edited in the dashboard (Q88, Mohamad 2026-11-07): every dropdown's options in one table, seeded with
 * the built-in options and the words used until now. Experience kinds and price units become open lists (free text
 * columns, checked by the API against the table); places to stay, restaurants and transport services get a type
 * (`kind`) from their own open lists, empty until Mohamad adds options.
 */
export const migration: Migration = {
  name: '014_options',
  // SQLite rebuilds tables to turn enum columns into text, with foreign keys off: not inside a transaction.
  config: { transaction: false },

  async up(knex) {
    // A run that stopped halfway on MySQL (no undo for schema changes) skips what is done.
    if ((await knex.schema.hasTable('options')) !== true) {
      await createTable(knex, 'options', (t) => {
        id(t, 'id').primary();
        t.string('list', 40).notNullable();
        t.string('value', 64).notNullable();
        t.json('label').notNullable();
        t.integer('position').unsigned().notNullable();
        t.boolean('system').notNullable().defaultTo(false);
        t.boolean('providers').notNullable().defaultTo(false);
        time(t, 'created_at').notNullable();
        time(t, 'updated_at').notNullable();
        t.unique(['list', 'value']);
        t.index(['list', 'position']);
      });
      const now = new Date();
      const at = now.toISOString().replace('T', ' ').replace('Z', '');
      let n = 0;
      for (const [list, options] of Object.entries(BUILT_IN)) {
        await knex('options').insert(
          options.map(([value, label], position) => ({
            id: ulid(now.getTime(), n++),
            list,
            value,
            label: JSON.stringify({ en: label }),
            position,
            system: true,
            providers: list === 'activity_kind' && FOR_PROVIDERS.includes(value),
            created_at: at,
            updated_at: at,
          })),
        );
      }
    }
    await setColumnText(knex, 'activities', 'kind', { length: 64, nullable: false });
    for (const table of PRICE_TABLES) await setColumnText(knex, table, 'price_unit', { length: 32, nullable: true });
    for (const table of ['places', 'amenities']) {
      if ((await knex.schema.hasColumn(table, 'kind')) !== true) {
        await knex.schema.alterTable(table, (t) => {
          t.string('kind', 64).nullable();
        });
      }
    }
  },

  async down(knex) {
    for (const table of ['amenities', 'places']) {
      await knex.schema.alterTable(table, (t) => {
        t.dropColumn('kind');
      });
    }
    // Values outside the old lists cannot stay: they fall back to the nearest built-in meaning.
    await knex('activities').whereNotIn('kind', ACTIVITY_KINDS).update({ kind: 'viator_tour' });
    for (const table of PRICE_TABLES) {
      await knex(table).whereNotNull('price_unit').whereNotIn('price_unit', PRICE_UNITS).update({ price_unit: null });
      await setColumnText(knex, table, 'price_unit', { length: 32, nullable: true, values: PRICE_UNITS });
    }
    await setColumnText(knex, 'activities', 'kind', { length: 64, nullable: false, values: ACTIVITY_KINDS });
    await knex.schema.dropTable('options');
  },
};
