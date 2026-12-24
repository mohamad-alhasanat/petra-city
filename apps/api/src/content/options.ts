// Choice lists (Q88, Mohamad 2026-11-07): every dropdown's options, edited in the dashboard (SYSTEM → Choice lists).
//
//   GET  /options                 every list, each in its order, a provider's waiting options marked (signed-in users)
//   POST /options                 add an option to an open list (owner)
//   POST /options/order           a list's new order (owner)
//   POST /options/:id             rename an option (owner)
//   POST /options/:id/delete      delete an open list's option that no record uses (owner; not the needed ones, Q142)
//   GET  /options/suggestions     the providers' own options waiting for review, with who and where (owner, Part 4)
//   POST /options/:id/approve     a waiting option joins its list, renamed if words are given (owner, Part 4)
//   POST /options/:id/swap        one of Mohamad's options takes a waiting option's place on the listings (owner)
//   GET  /account/options         the lists of the providers' forms: every option, and the provider's own waiting ones
//   POST /account/options         a provider's own option for one of their lists (approved providers, Part 4)
//
// Values never change once made (records keep them); only the words and the order do. The content pack carries the
// lists, so the app shows the same words. Providers can choose every option: one Mohamad does not want is deleted
// (Q150, 2026-11-15); the options table's providers column is no longer used. A provider may add an option a list
// lacks (Q143 A, Part 4): their listing uses it at once, nobody else sees it until Mohamad approves it, and it goes
// when no listing uses it any more (Q90).
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  ApproveOptionRequestSchema,
  CONTENT_TYPES,
  CreateOptionRequestSchema,
  LISTING_RULES,
  OPTION_LISTS,
  OPTION_LIST_NAMES,
  OrderOptionsRequestSchema,
  SUGGESTION_LISTS,
  ANSWER_OPTION_LISTS,
  SaveOptionRequestSchema,
  SuggestOptionRequestSchema,
  SwapOptionRequestSchema,
  canDeleteOption,
  contactInText,
  isNeededOption,
  isOptionList,
  isUlid,
  newId,
  optionValueOf,
  sameOptionWords,
} from '@petra-city/shared';
import type {
  LocalizedText,
  NotificationTarget,
  OptionList,
  OptionLists,
  OptionSuggestionView,
  OptionView,
} from '@petra-city/shared';
import { notifyProvider } from '../accounts/notifications.ts';
import { myAccount, requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import { ownership, providerNote } from '../providers/own.ts';
import { findProviderByAccount } from '../providers/rows.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import type { PackBuilder } from './pack.ts';
import { parseJson } from './rows.ts';

interface OptionRow {
  id: string;
  list: string;
  value: string;
  label: string | LocalizedText;
  position: number;
  system: number | boolean;
  suggested_by?: string | null;
  waiting?: number | boolean | null;
  /** Trip interests only (Stage G1): JSON text in SQLite, a value in MySQL. */
  rules?: unknown;
  created_at: string;
  updated_at: string;
}

type ListingTable = 'places' | 'activities' | 'amenities';
type Values = Record<string, unknown>;

const wordsOf = (row: OptionRow): string =>
  (typeof row.label === 'string' ? (JSON.parse(row.label) as LocalizedText) : row.label).en;

const view = (row: OptionRow): OptionView => ({
  id: row.id,
  value: row.value,
  label: wordsOf(row),
  system: Boolean(row.system),
  waiting: Boolean(row.waiting),
  rules:
    row.rules === null || row.rules === undefined ? null : (parseJson(row.rules) as Record<string, unknown> | null),
  updated_at: fromDbTime(row.updated_at) as string,
});

/**
 * The lists of the providers' forms (Provider Mode): the types, the price units, what is included, the languages, and
 * a tour's lists and fitness levels (Stage F3).
 */
const PROVIDER_LISTS: readonly OptionList[] = [
  'activity_kind',
  'accommodation_type',
  'restaurant_type',
  'transport_type',
  'price_unit',
  'included_item',
  'language',
  'tour_transport',
  'bring_item',
  'not_suitable',
  'fitness',
  'dietary',
  'led_by',
  // Licence documents' types (Stage F6, Q202): applicants read it too. Providers cannot add their own to it.
  'document_type',
  // A place to stay's lists (Stage F8, Q224), and its official rating's words (Q165: shown to the provider, set by
  // Mohamad). Providers pick from them; they cannot add their own.
  'facility',
  'room_feature',
  'bed_type',
  'official_rating',
  // A restaurant's seating and features, and the meals it serves (Stage F10, Q241, Q242): providers pick from them;
  // they cannot add their own.
  'restaurant_feature',
  'meal',
  // A driver's Vehicle features and services (Stage H, Q339 A): drivers pick from them and add their own (Q143).
  'vehicle_feature',
];

/**
 * An activity's answers kept as values of a list (Stages F3, F4), by list: the answer's key in a tour's and a Things To
 * Do listing's answers. Who leads it holds one value, the others several.
 */
const ANSWER_LIST_KEYS: Partial<Record<OptionList, 'transport' | 'bring' | 'not_suitable' | 'dietary' | 'led_by'>> = {
  tour_transport: 'transport',
  bring_item: 'bring',
  not_suitable: 'not_suitable',
  dietary: 'dietary',
  led_by: 'led_by',
};
/**
 * The answer sets a listing's `details` may hold a value of these lists in: a tour's, a Things To Do listing's, and a
 * restaurant's own dietary options (Stage F10; its dishes' tags take Petra City's own options only).
 */
const ANSWER_SETS = ['tour', 'experience', 'restaurant'] as const;

/** The price units of a listing's further versions (Stage F5; JSON text in SQLite, JSON in MySQL). */
function versionUnits(raw: unknown): string[] {
  const list = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return Array.isArray(list)
    ? list.flatMap((v) =>
        v && typeof v === 'object' && typeof (v as Values).price_unit === 'string'
          ? [(v as Values).price_unit as string]
          : [],
      )
    : [];
}

/** A record's or published copy's `details` (JSON text in SQLite, JSON in MySQL), or null. */
function detailsOf(raw: unknown): Values | null {
  const value = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Values) : null;
}

/** The values one answer holds in one answer set (a single value counts as one). */
function answerValuesOf(details: Values | null, set: string, key: string): string[] {
  const raw = ((details?.[set] ?? null) as Values | null)?.[key];
  return typeof raw === 'string' ? [raw] : listOf(raw);
}
const answersHold = (details: Values | null, key: string, value: string): boolean =>
  ANSWER_SETS.some((set) => answerValuesOf(details, set, key).includes(value));

/** Whether a place to stay's answers hold a facility, a room feature or a bed type (Stage F8). */
function stayHolds(details: Values | null, list: 'facility' | 'room_feature' | 'bed_type', value: string): boolean {
  const stay = (details?.stay ?? null) as Values | null;
  if (!stay) return false;
  if (list === 'facility') return listOf(stay.facilities).includes(value);
  const rooms = Array.isArray(stay.rooms) ? (stay.rooms as Values[]) : [];
  return rooms.some((r) =>
    list === 'room_feature'
      ? listOf(r.features).includes(value)
      : Array.isArray(r.beds) && (r.beds as Values[]).some((b) => b.type === value),
  );
}

/**
 * Whether a restaurant's answers hold a meal, a seating or feature option, or a dietary option: its own, or a tag of
 * one of its dishes (Stage F10).
 */
function restaurantHolds(
  details: Values | null,
  list: 'meal' | 'restaurant_feature' | 'dietary',
  value: string,
): boolean {
  const restaurant = (details?.restaurant ?? null) as Values | null;
  if (!restaurant) return false;
  if (list === 'meal') return listOf(restaurant.meals).includes(value);
  if (list === 'restaurant_feature') return listOf(restaurant.features).includes(value);
  if (listOf(restaurant.dietary).includes(value)) return true;
  const menu = Array.isArray(restaurant.menu) ? (restaurant.menu as Values[]) : [];
  return menu.some(
    (s) => Array.isArray(s.dishes) && (s.dishes as Values[]).some((d) => listOf(d.dietary).includes(value)),
  );
}

/** The details with `from` swapped for `to` in every answer set; null when nothing changed. */
function swapInDetails(details: Values | null, key: string, from: string, to: string): Values | null {
  if (!details) return null;
  const next: Values = { ...details };
  let changed = false;
  for (const set of ANSWER_SETS) {
    const answers = details[set];
    if (!answers || typeof answers !== 'object') continue;
    const raw = (answers as Values)[key];
    if (typeof raw === 'string') {
      if (raw !== from) continue;
      next[set] = { ...(answers as Values), [key]: to };
      changed = true;
    } else if (listOf(raw).includes(from)) {
      next[set] = { ...(answers as Values), [key]: [...new Set(listOf(raw).map((v) => (v === from ? to : v)))] };
      changed = true;
    }
  }
  return changed ? next : null;
}

/**
 * Which options a reader may choose: every one (undefined: the dashboard, which also shows the waiting ones, marked),
 * Petra City's own only (null), or those and one provider's own waiting ones (their id).
 */
type Chooser = string | null | undefined;

function forChooser(query: Knex.QueryBuilder, chooser: Chooser): Knex.QueryBuilder {
  if (chooser === undefined) return query;
  return query.where((q) => {
    void q.where({ waiting: false });
    if (chooser) void q.orWhere({ suggested_by: chooser });
  });
}

/** Every list (or these), each in its order. */
export async function optionLists(
  db: Knex,
  lists: readonly OptionList[] = OPTION_LIST_NAMES,
  chooser?: Chooser,
): Promise<OptionLists> {
  const rows = (await forChooser(db('options').whereIn('list', lists), chooser).orderBy([
    'list',
    'position',
  ])) as OptionRow[];
  const result: Record<string, OptionView[]> = Object.fromEntries(lists.map((l) => [l, []]));
  for (const row of rows) result[row.list]?.push(view(row));
  return result;
}

/** The values of a list a reader may choose (see Chooser). */
export async function optionValues(db: Knex, list: OptionList, chooser?: Chooser): Promise<Set<string>> {
  return new Set((await forChooser(db('options').where({ list }), chooser).pluck('value')) as string[]);
}

/** The restaurants whose answers hold a value of one of their lists (Stage F10). */
async function restaurantsHolding(
  db: Knex,
  list: 'meal' | 'restaurant_feature' | 'dietary',
  value: string,
): Promise<Values[]> {
  const rows = (await db('places').where({ category: 'food' }).whereNotNull('details')) as Values[];
  return rows.filter((row) => restaurantHolds(detailsOf(row.details), list, value));
}

/** The listings that hold a value of a list: by their type (kind) or in their lists of details. */
async function listingsUsing(
  db: Knex,
  list: OptionList,
  value: string,
): Promise<{ type: ListingTable; id: string; row: Values }[]> {
  const found: { type: ListingTable; id: string; row: Values }[] = [];
  const add = (type: ListingTable, rows: Values[]) => {
    for (const row of rows) found.push({ type, id: String(row.id), row });
  };
  // A restaurant's, a place to stay's or a transport's types (Part 5): its first is also its kind.
  const holding = (rows: Values[]) => rows.filter((row) => row.kind === value || listOf(row.kinds).includes(value));
  switch (list) {
    case 'activity_kind':
      add('activities', (await db('activities').where({ kind: value })) as Values[]);
      break;
    case 'accommodation_type':
      add('places', holding((await db('places').where({ category: 'accommodation' })) as Values[]));
      break;
    case 'restaurant_type':
      add('places', holding((await db('places').where({ category: 'food' })) as Values[]));
      break;
    case 'transport_type':
      add('amenities', holding((await db('amenities').where({ type: 'transport' })) as Values[]));
      break;
    case 'price_unit':
      for (const type of ['places', 'activities', 'amenities'] as const)
        add(type, (await db(type).where({ price_unit: value })) as Values[]);
      // A further version's unit (Stage F5).
      add(
        'activities',
        ((await db('activities').whereNotNull('versions')) as Values[]).filter(
          (row) => row.price_unit !== value && versionUnits(row.versions).includes(value),
        ),
      );
      break;
    case 'tour_transport':
    case 'bring_item':
    case 'not_suitable':
    case 'dietary':
    case 'led_by': {
      // A tour's or a Things To Do listing's answers (Stages F3, F4): in its `details`.
      const key = ANSWER_LIST_KEYS[list] as string;
      add(
        'activities',
        ((await db('activities').whereNotNull('details')) as Values[]).filter((row) =>
          answersHold(detailsOf(row.details), key, value),
        ),
      );
      // A restaurant's dietary options and its dishes' tags (Stage F10): in its `details` too.
      if (list === 'dietary') add('places', await restaurantsHolding(db, list, value));
      break;
    }
    case 'meal':
    case 'restaurant_feature':
      // A restaurant's answers (Stage F10): in its `details`.
      add('places', await restaurantsHolding(db, list, value));
      break;
    case 'facility':
    case 'room_feature':
    case 'bed_type':
      // A place to stay's answers (Stage F8): in its `details`.
      add(
        'places',
        ((await db('places').where({ category: 'accommodation' }).whereNotNull('details')) as Values[]).filter((row) =>
          stayHolds(detailsOf(row.details), list, value),
        ),
      );
      break;
    case 'official_rating':
      // A place to stay's official rating (Stage F8, Q165).
      add('places', (await db('places').where({ official_rating: value })) as Values[]);
      break;
    case 'included_item':
    case 'language': {
      const columns = list === 'language' ? ['languages'] : ['included', 'not_included'];
      for (const type of ['places', 'activities', 'amenities'] as const) {
        const rows = (await db(type)) as Values[];
        add(
          type,
          rows.filter((row) => columns.some((column) => listOf(row[column]).includes(value))),
        );
      }
      break;
    }
    default:
      break;
  }
  return found;
}

/** A JSON list column's values (B1: kept as JSON text in SQLite, JSON in MySQL). */
function listOf(raw: unknown): string[] {
  const values = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
  return Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string') : [];
}

/** How many records use an option (it cannot be deleted while any does). */
async function uses(db: Knex, list: OptionList, value: string): Promise<number> {
  // A licence document's type (Stage F6, Q202): documents hold it, not listings.
  if (list === 'document_type') {
    const counted = (await db('provider_documents').where({ type: value }).count({ n: '*' }).first()) as
      { n: number | string } | undefined;
    return Number(counted?.n ?? 0);
  }
  return (await listingsUsing(db, list, value)).length;
}

/**
 * A provider's waiting options that no listing uses any more (they chose another, or the listing is gone): deleted,
 * as a photo is when nothing uses it (Q90). Only that provider's (or every provider's, without an id).
 */
export async function dropUnusedSuggestions(db: Knex, providerId?: string | null): Promise<number> {
  // Migrations before 028 may delete records: the columns are not there yet.
  if ((await db.schema.hasColumn('options', 'waiting')) !== true) return 0;
  let query = db('options').where({ waiting: true });
  if (providerId) query = query.where({ suggested_by: providerId });
  const rows = (await query.select('id', 'list', 'value')) as { id: string; list: string; value: string }[];
  let dropped = 0;
  for (const row of rows) {
    if (!isOptionList(row.list) || (await uses(db, row.list, row.value)) > 0) continue;
    await db('options').where({ id: row.id }).delete();
    dropped++;
  }
  return dropped;
}

/** The waiting options, oldest first, with who typed them and the listings that use them (Choice lists, Part 4). */
export async function optionSuggestions(db: Knex): Promise<OptionSuggestionView[]> {
  const rows = (await db('options').where({ waiting: true }).orderBy('created_at', 'asc')) as OptionRow[];
  const result: OptionSuggestionView[] = [];
  for (const row of rows) {
    if (!isOptionList(row.list)) continue;
    const provider = row.suggested_by
      ? ((await db('providers').where({ id: row.suggested_by }).first('id', 'business_name')) as
          { id: string; business_name: string } | undefined)
      : undefined;
    const listings = (await listingsUsing(db, row.list, row.value)).map(({ type, id, row: listing }) => {
      const title = listing[CONTENT_TYPES[type].title];
      const name = typeof title === 'string' ? (JSON.parse(title) as LocalizedText) : (title as LocalizedText | null);
      return { type, id, name: name?.en ?? '' };
    });
    result.push({
      id: row.id,
      list: row.list,
      value: row.value,
      label: wordsOf(row),
      created_at: fromDbTime(row.created_at) as string,
      updated_at: fromDbTime(row.updated_at) as string,
      provider: provider ? { id: provider.id, name: provider.business_name } : null,
      listings,
    });
  }
  return result;
}

/**
 * One of Mohamad's options takes a waiting option's place on every listing that holds it, in the record and in its
 * published copy (the app's version), so nothing keeps the old words. Each record changed gets a new revision. The
 * records changed, and whether any is live, come back.
 */
async function replaceValue(
  db: Knex,
  list: OptionList,
  from: string,
  to: string,
  at: Date,
): Promise<{ type: ListingTable; id: string; live: boolean }[]> {
  const answerKey = ANSWER_LIST_KEYS[list];
  const kindList = !answerKey && list !== 'included_item' && list !== 'language' && list !== 'price_unit';
  const columns = list === 'language' ? ['languages'] : list === 'included_item' ? ['included', 'not_included'] : [];
  const swapIn = (values: string[]) => [...new Set(values.map((v) => (v === from ? to : v)))];
  const changed: { type: ListingTable; id: string; live: boolean }[] = [];
  for (const { type, id, row } of await listingsUsing(db, list, from)) {
    const update: Values = {};
    if (kindList) {
      // Several types (Part 5): swapped among them, the first kept as the kind.
      const kinds = listOf(row.kinds);
      if (kinds.includes(from)) {
        const next = swapIn(kinds);
        update.kinds = JSON.stringify(next);
        update.kind = next[0] ?? null;
      } else if (row.kind === from) update.kind = to;
    }
    for (const column of columns) {
      const values = listOf(row[column]);
      if (values.includes(from)) update[column] = JSON.stringify(swapIn(values));
    }
    // An activity's answers (Stages F3, F4): swapped in its `details`.
    const details = answerKey ? swapInDetails(detailsOf(row.details), answerKey, from, to) : null;
    if (details) update.details = JSON.stringify(details);
    const rawCopy = row.published_data;
    const copy = typeof rawCopy === 'string' ? (JSON.parse(rawCopy) as Values) : ((rawCopy ?? null) as Values | null);
    let copyChanged = false;
    if (copy) {
      if (kindList) {
        const kinds = listOf(copy.kinds);
        if (kinds.includes(from)) {
          copy.kinds = swapIn(kinds);
          copy.kind = (copy.kinds as string[])[0] ?? null;
          copyChanged = true;
        } else if (copy.kind === from) {
          copy.kind = to;
          copyChanged = true;
        }
      }
      for (const column of columns) {
        const values = listOf(copy[column]);
        if (values.includes(from)) {
          copy[column] = swapIn(values);
          copyChanged = true;
        }
      }
      const copyDetails = answerKey ? swapInDetails(detailsOf(copy.details), answerKey, from, to) : null;
      if (copyDetails) {
        copy.details = copyDetails;
        copyChanged = true;
      }
      if (copyChanged) update.published_data = JSON.stringify(copy);
    }
    if (Object.keys(update).length === 0) continue;
    await db(type)
      .where({ id })
      .update({ ...update, revision: Number(row.revision ?? 1) + 1, updated_at: toDbTime(at) });
    changed.push({ type, id, live: copyChanged });
  }
  return changed;
}

/** The first listing that uses an option, for the provider's notification to open. */
async function firstListing(
  db: Knex,
  list: OptionList,
  value: string,
): Promise<{ target_type: NotificationTarget | null; target_id: string | null }> {
  const first = (await listingsUsing(db, list, value))[0];
  return { target_type: first?.type ?? null, target_id: first?.id ?? null };
}

export function optionRoutes({
  db,
  now,
  pack = null,
}: {
  db: Knex;
  now: () => Date;
  /** Builds the content pack after a swap changed a live listing (null: no pack, as in some tests). */
  pack?: PackBuilder | null;
}): Router {
  const router = express.Router();
  const manage = requirePermission('options.manage');
  const { approvedProvider } = ownership(db);

  const load = async (id: string) =>
    isUlid(id) ? ((await db('options').where({ id }).first()) as OptionRow | undefined) : undefined;

  /** The answer of a decision on Choice lists: every list and what still waits. */
  const decided = async () => ({ lists: await optionLists(db), suggestions: await optionSuggestions(db) });

  router.get('/options', requireUser, async (_req, res) => {
    res.json({ lists: await optionLists(db) });
  });

  router.get('/options/suggestions', manage, async (_req, res) => {
    res.json({ suggestions: await optionSuggestions(db) });
  });

  router.get('/account/options', requireAccount, async (_req, res) => {
    // Every option of these lists (Q150), and an approved provider's own waiting ones (Part 4).
    const provider = await findProviderByAccount(db, myAccount(res).account.id);
    const chooser = provider?.status === 'approved' ? provider.id : null;
    res.json({ lists: await optionLists(db, PROVIDER_LISTS, chooser) });
  });

  router.post('/account/options', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(SuggestOptionRequestSchema, req, res);
    if (!body) return;
    const list = body.list as OptionList;
    // Their category's types, what is included, the languages (Q143), and the lists of their category's own questions
    // (Stages F3, F4): never price units, which bookings count with.
    const { kindList, questions } = LISTING_RULES[provider.category];
    const answerList = questions !== null && ANSWER_OPTION_LISTS[questions].includes(list);
    if (
      !SUGGESTION_LISTS.includes(list) ||
      (list !== kindList && list !== 'included_item' && list !== 'language' && !answerList)
    ) {
      return sendError(res, 409, 'not_allowed_now');
    }
    const words = body.label.trim().replace(/\s+/g, ' ');
    // No phone numbers, links or emails (Q89), as in a listing's text.
    if (contactInText(words)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'label', message: 'contact_in_text' }] });
    }
    const lists = async () => optionLists(db, PROVIDER_LISTS, provider.id);
    // Words the provider can already choose: that option, not another one.
    const choosable = (await forChooser(db('options').where({ list }), provider.id)) as OptionRow[];
    const same = choosable.find((row) => sameOptionWords(wordsOf(row), words));
    if (same) return res.json({ option: view(same), lists: await lists() });

    const taken = new Set((await db('options').where({ list }).pluck('value')) as string[]);
    const base = optionValueOf(words);
    let value = base;
    for (let n = 2; taken.has(value); n++) value = `${base}_${n}`;
    const last = (await db('options').where({ list }).max({ p: 'position' }).first()) as { p: number | null };
    const t = now();
    const id = newId(t.getTime());
    await db('options').insert({
      id,
      list,
      value,
      label: JSON.stringify({ en: words }),
      position: (last?.p ?? -1) + 1,
      system: false,
      providers: false,
      suggested_by: provider.id,
      waiting: true,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
    });
    await writeAudit(
      db,
      {
        userId: null,
        action: 'option.suggest',
        entityType: 'options',
        entityId: id,
        after: { list, value, label: words },
        note: providerNote(provider),
      },
      t,
    );
    const row = (await load(id)) as OptionRow;
    res.status(201).json({ option: view(row), lists: await lists() });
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

  router.post('/options/:id/approve', manage, async (req, res) => {
    const body = readBody(ApproveOptionRequestSchema, req, res);
    if (!body) return;
    const row = await load(String(req.params.id));
    if (!row || !isOptionList(row.list)) return sendError(res, 404, 'not_found');
    if (!row.waiting) return sendError(res, 409, 'not_allowed_now');
    if (fromDbTime(row.updated_at) !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const before = wordsOf(row);
    const after = body.label ?? before;
    const renamed = after !== before;
    const t = now();
    await db('options')
      .where({ id: row.id })
      .update({ label: JSON.stringify({ en: after }), waiting: false, updated_at: toDbTime(t) });
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'option.approve',
        entityType: 'options',
        entityId: row.id,
        before: { label: before },
        after: { label: after },
      },
      t,
    );
    if (row.suggested_by) {
      await notifyProvider(
        db,
        row.suggested_by,
        {
          kind: renamed ? 'option_renamed' : 'option_approved',
          subject: before,
          note: renamed ? after : null,
          ...(await firstListing(db, row.list, row.value)),
        },
        t,
      );
    }
    res.json(await decided());
  });

  router.post('/options/:id/swap', manage, async (req, res) => {
    const body = readBody(SwapOptionRequestSchema, req, res);
    if (!body) return;
    const row = await load(String(req.params.id));
    if (!row || !isOptionList(row.list)) return sendError(res, 404, 'not_found');
    if (!row.waiting) return sendError(res, 409, 'not_allowed_now');
    if (fromDbTime(row.updated_at) !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const target = await load(body.to);
    // One of Mohamad's options of the same list.
    if (!target || target.list !== row.list || target.waiting) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'to', message: 'choice_required' }] });
    }
    const list = row.list;
    const t = now();
    const where = await firstListing(db, list, row.value);
    const changed = await replaceValue(db, list, row.value, target.value, t);
    await db('options').where({ id: row.id }).delete();
    await writeAudit(
      db,
      {
        userId: me(res).user.id,
        action: 'option.swap',
        entityType: 'options',
        entityId: row.id,
        before: { list, value: row.value, label: wordsOf(row) },
        after: { value: target.value, label: wordsOf(target) },
      },
      t,
    );
    if (row.suggested_by) {
      await notifyProvider(
        db,
        row.suggested_by,
        { kind: 'option_swapped', subject: wordsOf(row), note: wordsOf(target), ...where },
        t,
      );
    }
    // A live listing changed: the app gets it with a new content pack.
    const result = changed.some((c) => c.live) && pack ? await pack.build(me(res).user.id, 'option.swap') : null;
    res.json({ ...(await decided()), pack: result });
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
      .update({ label: JSON.stringify({ en: body.label }), updated_at: toDbTime(t) });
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
    const list = isOptionList(row.list) ? row.list : null;
    // An open list's option can go, built in or not (Q142), except those the app works with.
    if (!list || !canDeleteOption(list, row.value)) {
      return sendError(res, 409, list && isNeededOption(list, row.value) ? 'option_needed' : 'option_built_in');
    }
    const used = await uses(db, list, row.value);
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
    res.json({ lists: await optionLists(db), suggestions: await optionSuggestions(db) });
  });

  return router;
}
