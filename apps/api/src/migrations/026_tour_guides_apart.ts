import { randomBytes } from 'node:crypto';
import type { Migration } from './helpers.ts';

/**
 * Mohamad, 2026-11-15 (Q149): the Tour Guides page no longer depends on an experience type; experience types are
 * Things To Do's own. "Guided tour" leaves the choice list (`options`, list `activity_kind`); `guided_tour` stays only
 * as the mark of a tour guide's tour, set automatically. If Mohamad renamed it, his name stays as an ordinary
 * experience type, in the same place in the list.
 *
 * Values written out, not imported (helpers.ts), so the migration never changes.
 */
const LIST = 'activity_kind';
const MARK = 'guided_tour';
const FIRST_NAME = 'Guided tour';

/** A ULID-shaped id (time first) without the shared package. */
function ulid(at: number): string {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let time = '';
  let t = at;
  for (let i = 0; i < 10; i++) {
    time = alphabet[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = randomBytes(16);
  let rand = '';
  for (let i = 0; i < 16; i++) rand += alphabet[(bytes[i] as number) % 32];
  return time + rand;
}

/** The value made from a name, as the dashboard makes it ("Hot-air balloon" → hot_air_balloon). */
function valueOf(name: string): string {
  const value = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
  return value || 'option';
}

const nameOf = (label: unknown): string => {
  const parsed = (typeof label === 'string' ? JSON.parse(label) : label) as { en?: unknown } | null;
  return typeof parsed?.en === 'string' ? parsed.en.trim() : '';
};

const dbTime = (now: Date) => now.toISOString().replace('T', ' ').replace('Z', '');

export const migration: Migration = {
  name: '026_tour_guides_apart',

  async up(knex) {
    const rows = (await knex('options').where({ list: LIST, value: MARK }).select('id', 'label', 'position')) as {
      id: string;
      label: unknown;
      position: number;
    }[];
    const row = rows[0];
    if (!row) return;
    const name = nameOf(row.label);
    await knex('options').where({ id: row.id }).delete();
    if (name === '' || name === FIRST_NAME) return;
    const taken = new Set((await knex('options').where({ list: LIST }).pluck('value')) as string[]);
    const base = valueOf(name);
    let value = base;
    for (let n = 2; taken.has(value) || value === MARK; n++) value = `${base}_${n}`;
    const now = new Date();
    await knex('options').insert({
      id: ulid(now.getTime()),
      list: LIST,
      value,
      label: JSON.stringify({ en: name }),
      position: row.position,
      system: false,
      providers: true,
      created_at: dbTime(now),
      updated_at: dbTime(now),
    });
  },

  async down(knex) {
    // "Guided tour" comes back at the end of the list; a name kept as an ordinary type stays.
    const there = (await knex('options').where({ list: LIST, value: MARK }).select('id')) as unknown[];
    if (there.length > 0) return;
    const positions = (await knex('options').where({ list: LIST }).pluck('position')) as number[];
    const now = new Date();
    await knex('options').insert({
      id: ulid(now.getTime()),
      list: LIST,
      value: MARK,
      label: JSON.stringify({ en: FIRST_NAME }),
      position: positions.length > 0 ? Math.max(...positions.map(Number)) + 1 : 0,
      system: true,
      providers: false,
      created_at: dbTime(now),
      updated_at: dbTime(now),
    });
  },
};
