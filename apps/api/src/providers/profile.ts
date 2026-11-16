// A provider's business profile (B3, Mohamad 2026-11-09; Q95), from the app's Provider Mode:
//
//   GET  /account/provider/profile                        the profile being written, and where it stands
//   POST /account/provider/profile                        save it (with the revision seen), or `send` it for review
//   POST /account/provider/profile/photos/:slot           the logo or the cover photo (WebP made on the phone)
//   POST /account/provider/profile/photos/:slot/remove    remove the logo or the cover photo
//
// Only an approved provider, and only their own profile. What is sent waits for Mohamad's review (providers/routes.ts:
// publish or send back); the app keeps the approved copy meanwhile (Q55, Q86). No phone number, link or email in its
// words (Q89). Each change is in the change log, marked as the provider's.
import express from 'express';
import type { Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  PROFILE_PHOTOS,
  ProfileDraftSchema,
  ProfileInputSchema,
  SaveProfileRequestSchema,
  profileProblems,
  profileState,
} from '@petra-city/shared';
import type {
  FieldProblem,
  ListingPhoto,
  LocalizedText,
  PackHost,
  ProfileReview,
  ProfileVersion,
  ProviderProfileView,
  ProviderSchema,
  PublishedProfile,
} from '@petra-city/shared';
import type { z } from 'zod';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { deleteFiles, dropUnusedMedia } from '../content/delete.ts';
import { checkPhoto, intParam, storeMedia } from '../content/media.ts';
import { optionValues } from '../content/options.ts';
import { canonical, fromRow, toRow } from '../content/rows.ts';
import { readBody, sendError, validate } from '../http.ts';
import { currentLevel } from '../monitoring/storage.ts';
import type { Storage } from '../storage/types.ts';
import { toDbTime } from '../time.ts';
import { ownership, providerNote } from './own.ts';

/** A provider's row, as the shared schema reads it. */
export type ProviderRecord = z.infer<typeof ProviderSchema>;

/** A provider's row by id, read with its profile. */
export async function providerRecord(db: Knex, id: string): Promise<ProviderRecord | null> {
  const row = (await db('providers').where({ id }).first()) as Record<string, unknown> | undefined;
  return row ? fromRow<ProviderRecord>('providers', row) : null;
}

/** The profile as the provider wrote it; the name starts as the business name from the application. */
export function currentProfile(p: ProviderRecord): ProfileVersion {
  return {
    display_name: p.display_name ?? p.business_name,
    about: p.about?.en ?? '',
    languages: p.languages ?? [],
    logo_media_id: p.logo_media_id,
    cover_media_id: p.cover_media_id,
  };
}

/** The approved copy, as the dashboard compares it. */
function publishedVersion(p: ProviderRecord): ProfileVersion | null {
  const live = p.profile_published;
  if (!live) return null;
  return {
    display_name: live.display_name,
    about: live.about.en,
    languages: live.languages,
    logo_media_id: live.logo_media_id,
    cover_media_id: live.cover_media_id,
  };
}

/** The profile on the provider's page in the dashboard; null before it is first saved. */
export function profileReview(p: ProviderRecord): ProfileReview | null {
  if (p.profile_status === null) return null;
  const current = currentProfile(p);
  return {
    state: profileState(p.profile_status, p.profile_published !== null, p.profile_review_note),
    revision: p.profile_revision,
    review_note: p.profile_review_note,
    sent_at: p.profile_sent_at,
    current,
    live: publishedVersion(p),
    problems: profileProblems(current),
  };
}

/** The copy approved now (what the app will show). */
export function approvedCopy(p: ProviderRecord, at: Date): PublishedProfile {
  const current = currentProfile(p);
  return {
    display_name: current.display_name,
    about: { en: current.about },
    languages: [...current.languages],
    logo_media_id: current.logo_media_id,
    cover_media_id: current.cover_media_id,
    published_at: at.toISOString(),
  };
}

/** Every photo a profile uses: the ones written and the approved ones. */
export function profileMediaIds(p: ProviderRecord): string[] {
  const live = p.profile_published;
  return [p.logo_media_id, p.cover_media_id, live?.logo_media_id ?? null, live?.cover_media_id ?? null].filter(
    (id): id is string => id !== null,
  );
}

/** The profile's columns, emptied: the provider's approval withdrawn. Returns the photos it used, to drop next. */
export async function clearProfile(db: Knex, id: string): Promise<{ media: string[]; wasLive: boolean }> {
  const p = await providerRecord(db, id);
  if (!p || p.profile_status === null) return { media: [], wasLive: false };
  await db('providers')
    .where({ id })
    .update({
      display_name: null,
      about: null,
      languages: null,
      logo_media_id: null,
      cover_media_id: null,
      profile_status: null,
      profile_published: null,
      profile_review_note: null,
      profile_sent_at: null,
      profile_revision: p.profile_revision + 1,
    });
  return { media: profileMediaIds(p), wasLive: p.profile_published !== null };
}

/** The content pack's hosts: every approved provider's approved profile (B3, Q95). */
export async function packHosts(db: Knex): Promise<PackHost[]> {
  const rows = (await db('providers')
    .where({ status: 'approved' })
    .whereNotNull('profile_published')
    .orderBy('id')) as Record<string, unknown>[];
  return rows.map((row) => {
    const p = fromRow<ProviderRecord>('providers', row);
    const live = p.profile_published as PublishedProfile;
    return {
      id: p.id,
      category: p.category,
      name: live.display_name,
      about: live.about,
      languages: live.languages,
      logo: live.logo_media_id,
      cover: live.cover_media_id,
    };
  });
}

/** A photo as the provider's app reads it (their own photos, through their session). */
async function photoView(db: Knex, id: string | null): Promise<ListingPhoto | null> {
  if (!id) return null;
  const m = (await db('media').where({ id }).first('id', 'width', 'height')) as
    { id: string; width: number | null; height: number | null } | undefined;
  return m ? { id: m.id, url: `/account/media/${m.id}/file`, width: m.width, height: m.height } : null;
}

export async function profileView(db: Knex, p: ProviderRecord): Promise<ProviderProfileView> {
  const current = currentProfile(p);
  return {
    category: p.category,
    state: profileState(p.profile_status, p.profile_published !== null, p.profile_review_note),
    live: p.profile_published !== null,
    review_note: p.profile_review_note,
    revision: p.profile_revision,
    profile: { display_name: current.display_name, about: current.about, languages: [...current.languages] },
    logo: await photoView(db, current.logo_media_id),
    cover: await photoView(db, current.cover_media_id),
  };
}

export interface ProfileDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** The private uploads, where the photos are kept (null: photos cannot be added). */
  readonly uploads?: Storage | null;
}

const invalid = (res: Response, fields: readonly FieldProblem[]) => sendError(res, 400, 'invalid_request', { fields });

export function profileRoutes({ db, now, uploads = null }: ProfileDependencies): Router {
  const router = express.Router();
  const { approvedProvider } = ownership(db);

  /** A change to the photos: a profile waiting for review keeps waiting; any other becomes the provider's draft. */
  const nextStatus = (p: ProviderRecord) => (p.profile_status === 'in_review' ? 'in_review' : 'draft');

  router.get('/account/provider/profile', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    res.json(await profileView(db, (await providerRecord(db, provider.id)) as ProviderRecord));
  });

  router.post('/account/provider/profile', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(SaveProfileRequestSchema, req, res);
    if (!body) return;
    const send = body.send === true;
    const parsed = validate(send ? ProfileInputSchema : ProfileDraftSchema, body.data, res);
    if (!parsed) return;
    const problems = send ? profileProblems(parsed) : [];
    // Petra City's languages only: a provider's own waiting option is for their listings (Part 4).
    const known = await optionValues(db, 'language', null);
    if (parsed.languages.some((v) => !known.has(v))) problems.push({ field: 'languages', message: 'choice_required' });
    if (problems.length > 0) return invalid(res, problems);

    const p = (await providerRecord(db, provider.id)) as ProviderRecord;
    if (p.profile_revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const columns: Record<string, unknown> = {
      display_name: parsed.display_name,
      about: parsed.about === '' ? null : ({ en: parsed.about } satisfies LocalizedText),
      languages: parsed.languages.length === 0 ? null : [...parsed.languages],
    };
    const changed = Object.keys(columns).filter(
      (key) => canonical(columns[key]) !== canonical(p[key as keyof ProviderRecord]),
    );
    // Nothing changed: a draft stays as it is, and so does what already waits for review.
    if (changed.length === 0 && p.profile_status !== null && (!send || p.profile_status === 'in_review')) {
      return res.json(await profileView(db, p));
    }

    const t = now();
    const updated = await db('providers')
      .where({ id: p.id, profile_revision: body.revision })
      .update({
        ...toRow('providers', Object.fromEntries(changed.map((key) => [key, columns[key]]))),
        profile_status: send ? 'in_review' : 'draft',
        // A reason it was sent back stays in view until it is sent again.
        profile_review_note: send ? null : p.profile_review_note,
        profile_sent_at: send ? toDbTime(t) : p.profile_sent_at && toDbTime(new Date(p.profile_sent_at)),
        profile_revision: body.revision + 1,
        updated_at: toDbTime(t),
      });
    if (updated !== 1) return sendError(res, 409, 'revision_conflict');
    await writeAudit(
      db,
      {
        userId: null,
        action: send ? 'profile.send' : 'profile.save',
        entityType: 'providers',
        entityId: p.id,
        before: Object.fromEntries(changed.map((key) => [key, p[key as keyof ProviderRecord]])),
        after: {
          ...Object.fromEntries(changed.map((key) => [key, columns[key]])),
          status: send ? 'in_review' : 'draft',
        },
        note: providerNote(provider),
      },
      t,
    );
    res.json(await profileView(db, (await providerRecord(db, p.id)) as ProviderRecord));
  });

  const slotOf = (value: unknown) => (PROFILE_PHOTOS as readonly string[]).find((s) => s === String(value)) ?? null;

  router.post(
    '/account/provider/profile/photos/:slot',
    requireAccount,
    express.raw({ type: 'image/webp', limit: MAX_IMAGE_BYTES }),
    async (req, res) => {
      const provider = await approvedProvider(res);
      if (!provider) return;
      const slot = slotOf(req.params.slot);
      if (!slot) return sendError(res, 404, 'not_found');
      if (!uploads) return sendError(res, 503, 'database_unavailable');
      const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
      const mime =
        String(req.get('content-type') ?? '')
          .split(';')[0]
          ?.trim() ?? '';
      const width = intParam(req.query.width, 1, MAX_IMAGE_EDGE);
      const height = intParam(req.query.height, 1, MAX_IMAGE_EDGE);
      const problem = checkPhoto(bytes, mime, width, height);
      if (problem) return invalid(res, [{ field: 'file', message: problem }]);
      if ((await currentLevel(db)) === 'full') return sendError(res, 507, 'storage_full');

      const t = now();
      const p = (await providerRecord(db, provider.id)) as ProviderRecord;
      const name = currentProfile(p).display_name;
      const { media } = await storeMedia(
        db,
        uploads,
        {
          bytes: bytes as Uint8Array,
          mime,
          kind: 'image',
          width,
          height,
          duration: null,
          createdBy: null,
          // Their own photo (Q81), described with their name until Mohamad writes more.
          credit: provider.business_name,
          alt: slot === 'logo' ? `${name}: logo` : `${name}: cover photo`,
        },
        t,
      );
      const column = slot === 'logo' ? 'logo_media_id' : 'cover_media_id';
      const previous = p[column];
      await db('providers')
        .where({ id: p.id })
        .update({
          [column]: media.id,
          profile_status: nextStatus(p),
          profile_revision: p.profile_revision + 1,
          updated_at: toDbTime(t),
        });
      await writeAudit(
        db,
        {
          userId: null,
          action: 'profile.photo',
          entityType: 'providers',
          entityId: p.id,
          note: providerNote(provider),
        },
        t,
      );
      // The photo it replaces, unless the approved copy still shows it.
      if (previous && previous !== media.id) {
        await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [previous])));
      }
      res.status(201).json(await profileView(db, (await providerRecord(db, p.id)) as ProviderRecord));
    },
  );

  router.post('/account/provider/profile/photos/:slot/remove', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const slot = slotOf(req.params.slot);
    if (!slot) return sendError(res, 404, 'not_found');
    const p = (await providerRecord(db, provider.id)) as ProviderRecord;
    const column = slot === 'logo' ? 'logo_media_id' : 'cover_media_id';
    const previous = p[column];
    if (!previous) return sendError(res, 404, 'not_found');
    const t = now();
    await db('providers')
      .where({ id: p.id })
      .update({
        [column]: null,
        profile_status: nextStatus(p),
        profile_revision: p.profile_revision + 1,
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      { userId: null, action: 'profile.photo', entityType: 'providers', entityId: p.id, note: providerNote(provider) },
      t,
    );
    await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [previous])));
    res.json(await profileView(db, (await providerRecord(db, p.id)) as ProviderRecord));
  });

  return router;
}
