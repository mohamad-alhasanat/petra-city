// Choice lists (Q88, Mohamad 2026-11-07): every dropdown's options, edited in the dashboard (SYSTEM → Choice lists).
//
//   GET  /options                 every list, each in its order (signed-in dashboard users)
//   POST /options                 add an option to an open list (owner)
//   POST /options/order           a list's new order (owner)
//   POST /options/:id             rename an option; for an experience kind, whether providers may choose it (owner)
//   POST /options/:id/delete      delete one of Mohamad's own options that no record uses (owner; built-in ones stay)
//   GET  /account/options         the lists of the providers' forms (signed-in visitor accounts)
//
// Values never change once made (records keep them); only the words and the order do. The content pack carries the
// lists, so the app shows the same words.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  CreateOptionRequestSchema,
  OPTION_LISTS,
  OPTION_LIST_NAMES,
  OrderOptionsRequestSchema,
  RESERVED_ACTIVITY_KINDS,
  SaveOptionRequestSchema,
  isUlid,
  newId,
  optionValueOf,
} from '@petra-city/shared';
import type { LocalizedText, OptionList, OptionLists, OptionView } from '@petra-city/shared';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import { fromDbTime, toDbTime } from '../time.ts';

interface OptionRow {
  id: string;
  list: string;
  value: string;
  label: string | LocalizedText;
  position: number;
  system: number | boolean;
  providers: number | boolean;
  updated_at: string;
}

const view = (row: OptionRow): OptionView => ({
  id: row.id,
  value: row.value,
  label: (typeof row.label === 'string' ? (JSON.parse(row.label) as LocalizedText) : row.label).en,
  system: Boolean(row.system),
  providers: Boolean(row.providers),
  updated_at: fromDbTime(row.updated_at) as string,
});

/** Every list (or these), each in its order. */
export async function optionLists(db: Knex, lists: readonly OptionList[] = OPTION_LIST_NAMES): Promise<OptionLists> {
  const rows = (await db('options').whereIn('list', lists).orderBy(['list', 'position'])) as OptionRow[];
  const result: Record<string, OptionView[]> = Object.fromEntries(lists.map((l) => [l, []]));
  for (const row of rows) result[row.list]?.push(view(row));
  return result;
}

/** The values of a list (only those offered to providers, for an experience kind in a provider's form). */
export async function optionValues(db: Knex, list: OptionList, forProviders = false): Promise<Set<string>> {
  const query = db('options').where({ list });
  if (forProviders && list === 'activity_kind') query.where({ providers: true });
  return new Set((await query.pluck('value')) as string[]);
}

/** How many records use an option (it cannot be deleted while any does). */
async function uses(db: Knex, list: OptionList, value: string): Promise<number> {
  const count = async (table: string, where: Record<string, string>) =>
    Number(((await db(table).where(where).count({ n: '*' }).first()) as { n: number | string }).n);
  switch (list) {
    case 'activity_kind':
      return count('activities', { kind: value });
    case 'accommodation_type':
      return count('places', { category: 'accommodation', kind: value });
    case 'restaurant_type':
      return count('places', { category: 'food', kind: value });
    case 'transport_type':
      return count('amenities', { type: 'transport', kind: value });
    case 'price_unit':
      return (
        (await count('places', { price_unit: value })) +
        (await count('activities', { price_unit: value })) +
        (await count('amenities', { price_unit: value }))
      );
    case 'included_item':
      return usesInLists(db, ['included', 'not_included'], value);
    case 'language':
      return usesInLists(db, ['languages'], value);
    default:
      return 0;
  }
}

/** How many listings hold a value in one of these list columns (B1: kept as JSON lists, read here). */
async function usesInLists(db: Knex, columns: readonly string[], value: string): Promise<number> {
  let n = 0;
  for (const table of ['places', 'activities', 'amenities']) {
    const rows = (await db(table).select(columns)) as Record<string, unknown>[];
    for (const row of rows) {
      const held = columns.some((column) => {
        const raw = row[column];
        const values = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
        return Array.isArray(values) && values.includes(value);
      });
      if (held) n++;
    }
  }
  return n;
}

export function optionRoutes({ db, now }: { db: Knex; now: () => Date }): Router {
  const router = express.Router();
  const manage = requirePermission('options.manage');

  const load = async (id: string) =>
    isUlid(id) ? ((await db('options').where({ id }).first()) as OptionRow | undefined) : undefined;

  router.get('/options', requireUser, async (_req, res) => {
    res.json({ lists: await optionLists(db) });
  });

  router.get('/account/options', requireAccount, async (_req, res) => {
    const lists = await optionLists(db, [
      'activity_kind',
      'accommodation_type',
      'restaurant_type',
      'transport_type',
      'price_unit',
      'included_item',
      'language',
    ]);
    // Providers see the experience kinds Mohamad offers them; never Petra City's own or Tour Guides'.
    lists.activity_kind = (lists.activity_kind ?? []).filter(
      (o) => o.providers && !(RESERVED_ACTIVITY_KINDS as readonly string[]).includes(o.value),
    );
    res.json({ lists });
  });

  router.post('/options', manage, async (req, res) => {
    const body = readBody(CreateOptionRequestSchema, req, res);
    if (!body) return;
    const list = body.list as OptionList;
    if (!OPTION_LISTS[list].open) return sendError(res, 409, 'not_allowed_now');
    const taken = new Set((await db('options').where({ list }).pluck('value')) as string[]);
    const base = optionValueOf(body.label);
    let value = base;
    for (let n = 2; taken.has(value); n++) value = `${base}_${n}`;
    const last = (await db('options').where({ list }).max({ p: 'position' }).first()) as { p: number | null };
    const t = now();
    const id = newId(t.getTime());
    await db('options').insert({
      id,
      list,
      value,
      label: JSON.stringify({ en: body.label }),
      position: (last?.p ?? -1) + 1,
      system: false,
      providers: list === 'activity_kind' ? (body.providers ?? true) : false,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
    });
    await writeAudit(
      db,
      { userId: me(res).user.id, action: 'option.create', entityType: 'options', entityId: id, after: { list, value } },
      t,
    );
    res.status(201).json({ lists: await optionLists(db) });
  });

  router.post('/options/order', manage, async (req, res) => {
    const body = readBody(OrderOptionsRequestSchema, req, res);
    if (!body) return;
    const current = (await db('options').where({ list: body.list }).pluck('id')) as string[];
    if ([...current].sort().join() !== [...body.ids].sort().join()) return sendError(res, 409, 'revision_conflict');
    const t = toDbTime(now());
    await db.transaction(async (trx) => {
      for (const [position, id] of body.ids.entries()) {
        await trx('options').where({ id }).update({ position, updated_at: t });
      }
    });
    res.json({ lists: await optionLists(db) });
  });

  router.post('/options/:id', manage, async (req, res) => {
    const body = readBody(SaveOptionRequestSchema, req, res);
    if (!body) return;
    const row = await load(String(req.params.id));
    if (!row) return sendError(res, 404, 'not_found');
    if (fromDbTime(row.updated_at) !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const t = now();
    await db('options')
      .where({ id: row.id })
      .update({
        label: JSON.stringify({ en: body.label }),
        ...(row.list === 'activity_kind' && body.providers !== undefined ? { providers: body.providers } : {}),
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'option.update',
        entityType: 'options',
        entityId: row.id,
        before: { label: view(row).label },
        after: { label: body.label },
      },
      t,
    );
    res.json({ lists: await optionLists(db) });
  });

  router.post('/options/:id/delete', manage, async (req, res) => {
    const row = await load(String(req.params.id));
    if (!row) return sendError(res, 404, 'not_found');
    if (row.system) return sendError(res, 409, 'option_built_in');
    const used = await uses(db, row.list as OptionList, row.value);
    if (used > 0) return sendError(res, 409, 'option_in_use', { count: used });
    await db('options').where({ id: row.id }).delete();
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'option.delete',
        entityType: 'options',
        entityId: row.id,
        before: { list: row.list, value: row.value, label: view(row).label },
      },
      now(),
    );
    res.json({ lists: await optionLists(db) });
  });

  return router;
}
