// The trip planner, Petra City's part (Stage G1; Mohamad approved the plan on 2026-12-11).
//
//   GET  /settings/trip-planner   the planner's numbers (Q283, Q290–Q300), whether Mohamad saved his own, and the tours
//                                 and Things To Do listings left out of plans for having no How long (Q292)
//   POST /settings/trip-planner   save the numbers (owner only); the content pack is built
//   POST /options/:id/rules       what a Trip interests option includes (owner only, Q284); the content pack is built
//
// Plans are made on the phone from the content pack (Q279): the pack's settings file carries these numbers, and its
// options file each interest's rules.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  SaveInterestRulesRequestSchema,
  TRIP_PLANNER_DEFAULTS,
  TRIP_PLANNER_KEY,
  TripPlannerRequestSchema,
  tripPlannerSettingsOf,
} from '@petra-city/shared';
import type {
  LeftOutListing,
  LocalizedText,
  PackTripPlanner,
  TripPlannerSettings,
  TripPlannerView,
} from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { optionLists, optionValues } from './options.ts';
import type { PackBuilder } from './pack.ts';
import { parseJson } from './rows.ts';

export interface PlannerDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly pack: PackBuilder | null;
}

const TRIP_INTEREST_LIST = 'trip_interest';

/** The numbers Mohamad saved, or null when he has not (the starting numbers are used). */
async function savedSettings(db: Knex): Promise<TripPlannerSettings | null> {
  if ((await db.schema.hasTable('settings')) !== true) return null;
  const row = (await db('settings').where({ key: TRIP_PLANNER_KEY }).first('value')) as { value: unknown } | undefined;
  return row ? tripPlannerSettingsOf(parseJson(row.value)) : null;
}

/** The pack's trip planner record: the saved numbers, or the starting ones. */
export async function packTripPlanner(db: Knex): Promise<PackTripPlanner> {
  return { id: TRIP_PLANNER_KEY, ...((await savedSettings(db)) ?? TRIP_PLANNER_DEFAULTS) };
}

const english = (value: unknown): string => (parseJson(value) as LocalizedText | null)?.en ?? '';

/** Published tours and Things To Do listings without How long: plans leave them out (Q292). */
async function leftOut(db: Knex): Promise<LeftOutListing[]> {
  const rows = (await db('activities')
    .leftJoin('providers', 'providers.id', 'activities.provider_id')
    .whereNotNull('activities.published_data')
    .select(
      'activities.id as id',
      'activities.published_data as published_data',
      'providers.business_name as business_name',
      'providers.profile_published as profile_published',
    )) as { id: string; published_data: unknown; business_name: string | null; profile_published: unknown }[];
  const listings: LeftOutListing[] = [];
  for (const row of rows) {
    const copy = parseJson(row.published_data) as Record<string, unknown> | null;
    if (!copy || (typeof copy.duration_min === 'number' && copy.duration_min > 0)) continue;
    const profile = parseJson(row.profile_published ?? null) as { display_name?: string } | null;
    listings.push({
      id: row.id,
      name: english(copy.title),
      provider: row.business_name === null ? null : profile?.display_name || row.business_name,
    });
  }
  return listings.sort((a, b) => a.name.localeCompare(b.name));
}

async function plannerView(db: Knex): Promise<TripPlannerView> {
  const saved = await savedSettings(db);
  return { settings: saved ?? TRIP_PLANNER_DEFAULTS, saved: saved !== null, left_out: await leftOut(db) };
}

export function plannerRoutes({ db, now, pack }: PlannerDependencies): Router {
  const router = express.Router();

  router.get('/settings/trip-planner', requireUser, async (_req, res) => {
    res.json(await plannerView(db));
  });

  router.post('/settings/trip-planner', requirePermission('settings.manage'), async (req, res) => {
    const body = readBody(TripPlannerRequestSchema, req, res);
    if (!body) return;
    const { user } = me(res);
    const t = now();
    const before = await savedSettings(db);
    await db.transaction(async (trx) => {
      await trx('settings').where({ key: TRIP_PLANNER_KEY }).delete();
      await trx('settings').insert({
        key: TRIP_PLANNER_KEY,
        value: JSON.stringify(body.settings),
        updated_at: toDbTime(t),
        updated_by: user.id,
      });
    });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'settings.trip_planner',
        entityType: 'settings',
        entityId: TRIP_PLANNER_KEY,
        before,
        after: body.settings,
      },
      t,
    );
    const result = pack ? await pack.build(user.id, 'settings.trip_planner') : null;
    res.json({ ...(await plannerView(db)), pack: result });
  });

  router.post('/options/:id/rules', requirePermission('options.manage'), async (req, res) => {
    const body = readBody(SaveInterestRulesRequestSchema, req, res);
    if (!body) return;
    const row = (await db('options')
      .where({ id: String(req.params.id) })
      .first('id', 'list', 'value', 'rules', 'updated_at')) as
      { id: string; list: string; value: string; rules: unknown; updated_at: string } | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    if (row.list !== TRIP_INTEREST_LIST) return sendError(res, 409, 'not_allowed_now');
    if (fromDbTime(row.updated_at) !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const { rules } = body;
    // Only Things To Do types of the list, and trails that exist (Q88).
    const kinds = await optionValues(db, 'activity_kind', null);
    const fields: { field: string; message: string }[] = [];
    if ((rules.kinds ?? []).some((k) => !kinds.has(k)))
      fields.push({ field: 'rules.kinds', message: 'choice_required' });
    if (rules.trail_ids.length > 0) {
      const found = (await db('trails')
        .whereIn('id', [...rules.trail_ids])
        .pluck('id')) as string[];
      if (found.length !== new Set(rules.trail_ids).size) {
        fields.push({ field: 'rules.trail_ids', message: 'choice_required' });
      }
    }
    if (fields.length > 0) return sendError(res, 400, 'invalid_request', { fields });
    const { user } = me(res);
    const t = now();
    await db('options')
      .where({ id: row.id })
      .update({ rules: JSON.stringify(rules), updated_at: toDbTime(t) });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'option.rules',
        entityType: 'options',
        entityId: row.id,
        before: { value: row.value, rules: row.rules === null ? null : parseJson(row.rules) },
        after: { value: row.value, rules },
      },
      t,
    );
    const result = pack ? await pack.build(user.id, 'option.rules') : null;
    res.json({ lists: await optionLists(db), pack: result });
  });

  return router;
}
