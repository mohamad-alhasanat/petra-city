import type { Knex } from 'knex';
import type { Migration } from './helpers.ts';
import { isMysql, rebuildSqliteTable } from './helpers.ts';

// Values written out, not imported (helpers.ts): a test checks them against CONTENT_STATUSES in packages/shared.
const STATUSES = ['draft', 'in_review', 'published'];
const WITH_ARCHIVE = [...STATUSES, 'archived'];
/** Every table with a workflow status. */
const STATUS_TABLES = [
  'media',
  'places',
  'trail_nodes',
  'trail_edges',
  'trails',
  'amenities',
  'events',
  'activities',
  'alerts',
  'offers',
];

async function setStatusValues(knex: Knex, table: string, values: readonly string[]) {
  if (isMysql(knex)) {
    await knex.schema.alterTable(table, (t) => {
      t.enu('status', [...values])
        .notNullable()
        .defaultTo('draft')
        .alter();
    });
    return;
  }
  const check = /`status` in ?\([^)]*\)/i;
  await rebuildSqliteTable(knex, table, (sql) => {
    if (!check.test(sql)) throw new Error(`${table}.status has no allowed-values check to change`);
    return sql.replace(check, '`status` in (' + values.map((v) => `'${v}'`).join(', ') + ')');
  });
}

/**
 * No archive (Q90, Mohamad 2026-11-07: "I do NOT want an archiving system anywhere in the app, dashboard, or database";
 * deleting is permanent). Records archived until now are deleted permanently, with what belonged only to them: a
 * place's offers, trail links and photo links (events and experiences there lose the link), an experience's offers, a
 * trail's route list and place links, the closures of unused segments. Points or photos still in use go back to draft.
 * Their change-log lines go too; one line records how many were deleted. The deploy backs up the database first.
 * Photo files on disk are left for the storage cleanup (a migration does not reach the file store).
 */
export const migration: Migration = {
  name: '013_no_archive',
  // SQLite rebuilds each table to change its allowed statuses, with foreign keys off: not inside a transaction.
  config: { transaction: false },

  async up(knex) {
    const archived = async (table: string) => (await knex(table).where({ status: 'archived' }).pluck('id')) as string[];
    const gone: { table: string; ids: string[] }[] = [];
    const drop = async (table: string, ids: string[]) => {
      if (ids.length === 0) return;
      for (let i = 0; i < ids.length; i += 500)
        await knex(table)
          .whereIn('id', ids.slice(i, i + 500))
          .delete();
      gone.push({ table, ids });
    };

    const places = await archived('places');
    const activities = await archived('activities');
    const offers = (await knex('offers')
      .where({ status: 'archived' })
      .orWhereIn('place_id', places)
      .orWhereIn('activity_id', activities)
      .pluck('id')) as string[];
    await drop('offers', offers);

    if (places.length > 0) {
      await knex('events').whereIn('place_id', places).update({ place_id: null });
      await knex('activities').whereIn('place_id', places).update({ place_id: null });
      await knex('trail_places').whereIn('place_id', places).delete();
      await knex('place_media').whereIn('place_id', places).delete();
    }
    await drop('places', places);
    await drop('activities', activities);
    for (const table of ['events', 'amenities', 'alerts']) await drop(table, await archived(table));

    const trails = await archived('trails');
    if (trails.length > 0) {
      await knex('trail_segments').whereIn('trail_id', trails).delete();
      await knex('trail_places').whereIn('trail_id', trails).delete();
    }
    await drop('trails', trails);

    // Archived segments are ones no trail used any more.
    const edges = await archived('trail_edges');
    if (edges.length > 0) {
      await knex('trail_segments').whereIn('edge_id', edges).delete();
      await knex('segment_closures').whereIn('edge_id', edges).delete();
    }
    await drop('trail_edges', edges);

    // Points: deleted when no segment and no trail end uses them; otherwise back to draft.
    const nodes: string[] = [];
    for (const id of await archived('trail_nodes')) {
      const used =
        (await knex('trail_edges').where({ from_node_id: id }).orWhere({ to_node_id: id }).first('id')) ??
        (await knex('trails').where({ start_node_id: id }).orWhere({ end_node_id: id }).first('id'));
      if (used) await knex('trail_nodes').where({ id }).update({ status: 'draft' });
      else nodes.push(id);
    }
    await drop('trail_nodes', nodes);

    // Photos and recordings: deleted when nothing links to them; otherwise back to draft.
    const media: string[] = [];
    for (const id of await archived('media')) {
      const used =
        (await knex('place_media').where({ media_id: id }).first('media_id')) ??
        (await knex('trail_nodes').where({ photo_media_id: id }).first('id'));
      if (used) await knex('media').where({ id }).update({ status: 'draft' });
      else media.push(id);
    }
    await drop('media', media);

    for (const { table, ids } of gone) {
      for (let i = 0; i < ids.length; i += 500) {
        await knex('audit_log')
          .where({ entity_type: table })
          .whereIn('entity_id', ids.slice(i, i + 500))
          .delete();
      }
    }
    if (gone.length > 0) {
      await knex('audit_log').insert({
        at: new Date().toISOString().replace('T', ' ').replace('Z', ''),
        user_id: null,
        action: 'migration.no_archive',
        entity_type: 'content',
        entity_id: null,
        before: null,
        after: JSON.stringify(Object.fromEntries(gone.map((g) => [g.table, g.ids.length]))),
        note: 'Archived records deleted permanently (Q90)',
      });
    }

    for (const table of STATUS_TABLES) await setStatusValues(knex, table, STATUSES);
  },

  async down(knex) {
    for (const table of STATUS_TABLES) await setStatusValues(knex, table, WITH_ARCHIVE);
  },
};
