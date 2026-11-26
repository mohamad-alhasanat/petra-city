// Places to stay, Petra City's part (Stage F8; Mohamad approved the canvas and the plan on 2026-11-25).
//
//   POST /content/places/:id/official-rating   a stay's official rating (owner only, Q164–Q167): written to the record
//                                              and its live copy at once, without review; the content pack is built
//                                              when the stay is in the app
//   GET  /settings/stay-distance               the pin stays' distances are measured from, and the pins to choose from
//   POST /settings/stay-distance               choose it, or none (owner only, Q228); the content pack is built
//
// A provider's save never writes the official rating (ListingInputSchema has no such field), and the dashboard's own
// form cannot either (PlaceInputSchema is strict): only this route does.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { OfficialRatingRequestSchema, StayDistanceRequestSchema, strayRoomPhotos } from '@petra-city/shared';
import type {
  FieldProblem,
  LocalizedText,
  StayAnswers,
  PackStayDistance,
  StayDistanceChoice,
  StayDistanceFrom,
  StayDistanceView,
} from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import { toDbTime } from '../time.ts';
import { optionValues } from './options.ts';
import type { PackBuilder } from './pack.ts';
import { parseJson } from './rows.ts';

type Values = Record<string, unknown>;

export interface StayDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly pack: PackBuilder | null;
}

const STAY_DISTANCE_KEY = 'stay_distance_from';

/**
 * What a place to stay's answers point at that is not there (Q88, Q226): a facility, room feature or bed type not in its
 * list (a provider's own waiting choices count for them, `chooser`), or a room photo its gallery does not hold (with
 * `gallery`: the listing's photo ids; null leaves the photos for later). `at` is the answers' path in the form.
 */
export async function stayKnownProblems(
  db: Knex,
  answers: StayAnswers | null | undefined,
  at: string,
  gallery: readonly string[] | null,
  chooser?: string | null,
): Promise<FieldProblem[]> {
  if (!answers) return [];
  const problems: FieldProblem[] = [];
  const facilities = answers.facilities ?? [];
  if (facilities.length > 0) {
    const known = await optionValues(db, 'facility', chooser);
    if (facilities.some((v) => !known.has(v))) problems.push({ field: `${at}.facilities`, message: 'choice_required' });
  }
  const rooms = answers.rooms ?? [];
  if (rooms.length > 0) {
    const features = await optionValues(db, 'room_feature', chooser);
    const beds = await optionValues(db, 'bed_type', chooser);
    rooms.forEach((r, i) => {
      if ((r.features ?? []).some((v) => !features.has(v))) {
        problems.push({ field: `${at}.rooms.${i}.features`, message: 'choice_required' });
      }
      if ((r.beds ?? []).some((b) => !beds.has(b.type))) {
        problems.push({ field: `${at}.rooms.${i}.beds`, message: 'choice_required' });
      }
    });
  }
  if (gallery) problems.push(...strayRoomPhotos(answers, gallery, at));
  return problems;
}

/** A record's name in English: a place's name, a service's name (JSON text in SQLite, JSON in MySQL). */
const nameOf = (raw: unknown): string => (parseJson(raw) as LocalizedText | null)?.en ?? '';

/** The pin chosen to measure stays' distances from, as saved (null: none). */
async function stayDistanceFrom(db: Knex): Promise<StayDistanceFrom | null> {
  const row = (await db('settings').where({ key: STAY_DISTANCE_KEY }).first('value')) as { value: string } | undefined;
  if (!row) return null;
  const value = parseJson(row.value) as StayDistanceFrom | null;
  return value && (value.type === 'places' || value.type === 'amenities') && typeof value.id === 'string'
    ? value
    : null;
}

/** The published copy of a place or service with a pin, as the app has it: its name and its position. */
async function livePin(
  db: Knex,
  from: StayDistanceFrom,
): Promise<{ readonly name: LocalizedText; readonly lng: number; readonly lat: number } | null> {
  const row = (await db(from.type).where({ id: from.id }).first('published_data')) as
    { published_data: unknown } | undefined;
  const copy = parseJson(row?.published_data ?? null) as Values | null;
  if (!copy || typeof copy.lng !== 'number' || typeof copy.lat !== 'number') return null;
  const name = parseJson(copy.name) as LocalizedText | null;
  return { name: name ?? { en: '' }, lng: copy.lng, lat: copy.lat };
}

/** The pins the owner can choose from: every place and service in the app with a location, by name. */
async function distanceChoices(db: Knex): Promise<StayDistanceChoice[]> {
  const choices: StayDistanceChoice[] = [];
  for (const type of ['places', 'amenities'] as const) {
    const rows = (await db(type)
      .whereNotNull('published_data')
      .whereNotNull('lng')
      .whereNotNull('lat')
      .select('id', 'name')) as { id: string; name: unknown }[];
    for (const row of rows) choices.push({ type, id: row.id, name: nameOf(row.name) });
  }
  return choices.sort((a, b) => a.name.localeCompare(b.name));
}

async function distanceView(db: Knex): Promise<StayDistanceView> {
  const from = await stayDistanceFrom(db);
  const choices = await distanceChoices(db);
  const chosen = from ? (choices.find((c) => c.type === from.type && c.id === from.id) ?? null) : null;
  return { from: chosen, choices };
}

/**
 * The pack's `settings` file (Stage F8): the pin stays' distances are measured from (Q228), with its name, while it is
 * in the app with a location. None chosen, or gone from the app: no distances.
 */
export async function packSettings(db: Knex): Promise<PackStayDistance[]> {
  if ((await db.schema.hasTable('settings')) !== true) return [];
  const from = await stayDistanceFrom(db);
  const pin = from ? await livePin(db, from) : null;
  return pin ? [{ id: 'stay_distance', name: pin.name, lng: pin.lng, lat: pin.lat }] : [];
}

export function stayRoutes({ db, now, pack }: StayDependencies): Router {
  const router = express.Router();

  router.post('/content/places/:id/official-rating', requirePermission('ratings.manage'), async (req, res) => {
    const body = readBody(OfficialRatingRequestSchema, req, res);
    if (!body) return;
    const id = String(req.params.id);
    const row = (await db('places').where({ id }).first('id', 'category', 'official_rating', 'published_data')) as
      Values | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    // A place to stay's (Q164): not a restaurant's or a sight's.
    if (row.category !== 'accommodation') return sendError(res, 409, 'not_allowed_now');
    const value = body.official_rating;
    // A value of the list Mohamad keeps (Q88): the stars, "not rated", or one of his own classes.
    if (value !== null && !(await optionValues(db, 'official_rating', null)).has(value)) {
      return sendError(res, 400, 'invalid_request', {
        fields: [{ field: 'official_rating', message: 'choice_required' }],
      });
    }
    const before = (row.official_rating ?? null) as string | null;
    if (before === value) return res.json({ official_rating: value, pack: null });
    const { user } = me(res);
    const t = now();
    // The live copy too, so it reaches the app without waiting for a review (plan approved 2026-11-25).
    const copy = parseJson(row.published_data ?? null) as Values | null;
    await db('places')
      .where({ id })
      .update({
        official_rating: value,
        ...(copy ? { published_data: JSON.stringify({ ...copy, official_rating: value }) } : {}),
      });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'content.official_rating',
        entityType: 'places',
        entityId: id,
        before: { official_rating: before },
        after: { official_rating: value },
      },
      t,
    );
    const result = copy && pack ? await pack.build(user.id, 'places.official_rating') : null;
    res.json({ official_rating: value, pack: result });
  });

  router.get('/settings/stay-distance', requireUser, async (_req, res) => {
    res.json(await distanceView(db));
  });

  router.post('/settings/stay-distance', requirePermission('settings.manage'), async (req, res) => {
    const body = readBody(StayDistanceRequestSchema, req, res);
    if (!body) return;
    const { from } = body;
    // A place or service in the app, with a location (Q228).
    if (from && !(await livePin(db, from))) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'from', message: 'location_missing' }] });
    }
    const { user } = me(res);
    const t = now();
    const before = await stayDistanceFrom(db);
    await db.transaction(async (trx) => {
      await trx('settings').where({ key: STAY_DISTANCE_KEY }).delete();
      if (from) {
        await trx('settings').insert({
          key: STAY_DISTANCE_KEY,
          value: JSON.stringify({ type: from.type, id: from.id }),
          updated_at: toDbTime(t),
          updated_by: user.id,
        });
      }
    });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'settings.stay_distance',
        entityType: 'settings',
        entityId: STAY_DISTANCE_KEY,
        before,
        after: from,
      },
      t,
    );
    const result = pack ? await pack.build(user.id, 'settings.stay_distance') : null;
    res.json({ ...(await distanceView(db)), pack: result });
  });

  return router;
}
