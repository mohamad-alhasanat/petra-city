// Photos and audio (task 1.6). The browser converts photos to WebP before upload (CLAUDE.md: the server only receives
// finished files); audio is uploaded as recorded. Each file is stored once, by its SHA-256 fingerprint (Q34), in the
// private uploads folder: the API serves it to signed-in editors until a content pack publishes it (1.7).
//
//   POST /media/upload?kind=image&width=…&height=…   the file itself (image/webp, or audio/… with &duration=…)
//   GET  /media/:id                                  its details
//   GET  /media/:id/file                             the file (signed-in editors only)
//   POST /media/:id                                  save its description, credit and source
//   GET  /:type/:id/media                            a place's, experience's or service's gallery (and a place's audio)
//   POST /:type/:id/media                            attach a photo (gallery) or, to a place, a recording (audio_guide)
//   POST /:type/:id/media/order                      the gallery's order (the first photo opens the record)
//   POST /:type/:id/media/:mediaId/remove            detach it; a file nothing else uses is deleted (Q90)
// (:type is places, activities or amenities: experiences and services have photos too since M2.4.)
import { createHash } from 'node:crypto';
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  AUDIO_TYPES,
  IMAGE_TYPES,
  MAX_AUDIO_BYTES,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  MediaInputSchema,
  PartSaveRequestSchema,
  PlaceMediaLinkSchema,
  PlaceMediaOrderSchema,
  isUlid,
  newId,
  stayOf,
  withoutRoomPhoto,
} from '@petra-city/shared';
import type { Media, MediaView, PlaceMediaView } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { deleteFiles, dropUnusedMedia } from './delete.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError, validate } from '../http.ts';
import { currentLevel } from '../monitoring/storage.ts';
import type { Storage } from '../storage/index.ts';
import { toDbTime } from '../time.ts';
import { canonical, fromRow, parseJson, toRow } from './rows.ts';

type Values = Record<string, unknown>;

export interface MediaDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** The private uploads folder (UPLOADS_DIR). */
  readonly uploads: Storage;
}

const TYPES: Record<string, string> = { ...IMAGE_TYPES, ...AUDIO_TYPES };

/** The file really is what its type says (first bytes). */
function looksLike(mime: string, bytes: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  switch (mime) {
    case 'image/webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
    case 'audio/mpeg':
      return ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0);
    case 'audio/mp4':
      return ascii(4, 8) === 'ftyp';
    case 'audio/aac':
      return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf6) === 0xf0;
    case 'audio/ogg':
      return ascii(0, 4) === 'OggS';
    default:
      return false;
  }
}

const intParam = (value: unknown, min: number, max: number): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : null;
};

export function toMediaView(m: Media): MediaView {
  return {
    id: m.id,
    kind: m.kind,
    url: `/api/media/${m.id}/file`,
    mime: m.mime,
    bytes: m.bytes,
    width: m.width,
    height: m.height,
    duration_s: m.duration_s,
    alt: m.alt?.en ?? '',
    credit: m.credit,
    origin: m.origin,
    revision: m.revision,
  };
}

export interface Upload {
  readonly bytes: Uint8Array;
  readonly mime: string;
  readonly kind: 'image' | 'audio';
  readonly width: number | null;
  readonly height: number | null;
  readonly duration: number | null;
  /** The dashboard user who uploaded it; null for a provider's photo from the app (M2.4). */
  readonly createdBy: string | null;
  readonly credit?: string | null;
  readonly alt?: string | null;
}

/**
 * Stores a finished file once, by its fingerprint (Q34): the same file again reuses the stored one. A new file is a
 * real photo or recording (AI-generated art comes through the image library, images/).
 */
export async function storeMedia(
  db: Knex,
  uploads: Storage,
  upload: Upload,
  t: Date,
): Promise<{ media: Media; reused: boolean }> {
  const sha256 = createHash('sha256').update(upload.bytes).digest('hex');
  const existing = (await db('media').where({ sha256 }).first()) as Values | undefined;
  if (existing) return { media: fromRow<Media>('media', existing), reused: true };
  const ext = TYPES[upload.mime] as string;
  const at = toDbTime(t);
  const key = `media/${sha256}.${ext}`;
  await uploads.put(key, upload.bytes, upload.mime);
  const id = newId(t.getTime());
  await db('media').insert({
    id,
    kind: upload.kind,
    sha256,
    storage_key: key,
    mime: upload.mime,
    bytes: upload.bytes.byteLength,
    width: upload.width,
    height: upload.height,
    duration_s: upload.duration === null ? null : Math.round(upload.duration * 100) / 100,
    alt: upload.alt ? JSON.stringify({ en: upload.alt }) : null,
    origin: 'real_photo',
    depicts_real_landmark: false,
    artistic_label: false,
    credit: upload.credit ?? null,
    source_id: null,
    source_url: null,
    verified_by: null,
    last_verified: null,
    confidence: 'needs_check',
    status: 'draft',
    created_by: upload.createdBy,
    updated_by: upload.createdBy,
    created_at: at,
    updated_at: at,
    published_at: null,
    revision: 1,
    published_data: null,
  });
  return { media: fromRow<Media>('media', (await db('media').where({ id }).first()) as Values), reused: false };
}

/** The file really is a WebP photo of an allowed size (a provider's photo, M2.4); the reason when it is not. */
export function checkPhoto(bytes: Uint8Array | null, mime: string, width: number | null, height: number | null) {
  if (!bytes || mime !== 'image/webp' || !looksLike(mime, bytes)) return 'file_type';
  if (bytes.byteLength > MAX_IMAGE_BYTES) return 'file_too_big';
  if (width === null || height === null) return 'file_size_unknown';
  return null;
}

export { intParam };

/** Where each kind of record keeps its photos (a place also its recordings). */
export const GALLERIES = {
  places: { table: 'place_media', key: 'place_id', audio: true },
  activities: { table: 'activity_media', key: 'activity_id', audio: false },
  amenities: { table: 'amenity_media', key: 'amenity_id', audio: false },
} as const;
export type GalleryType = keyof typeof GALLERIES;
export const isGalleryType = (type: string): type is GalleryType => Object.hasOwn(GALLERIES, type);

/** A record's gallery (in order) and, for a place, its audio: for the publish check and the editors. */
export async function recordMedia(db: Knex, type: GalleryType, id: string): Promise<PlaceMediaView> {
  const g = GALLERIES[type];
  const rows = (await db(g.table)
    .join('media', 'media.id', `${g.table}.media_id`)
    .where({ [`${g.table}.${g.key}`]: id })
    .orderBy(`${g.table}.position`)
    .select('media.*', g.audio ? `${g.table}.role` : db.raw("'gallery' as role"))) as (Values & { role: string })[];
  const views = rows.map((row) => ({ role: row.role, view: toMediaView(fromRow<Media>('media', row)) }));
  return {
    gallery: views.filter((v) => v.role === 'gallery').map((v) => v.view),
    audio: views.filter((v) => v.role === 'audio_guide').map((v) => v.view),
  };
}

/** Adds a photo at the end of a record's gallery (nothing when it is there already); true when added. */
export async function addToGallery(db: Knex, type: GalleryType, id: string, mediaId: string): Promise<boolean> {
  const g = GALLERIES[type];
  const role = g.audio ? { role: 'gallery' } : {};
  const already = await db(g.table)
    .where({ [g.key]: id, media_id: mediaId, ...role })
    .first('position');
  if (already) return false;
  const last = (await db(g.table)
    .where({ [g.key]: id, ...role })
    .max({ p: 'position' })
    .first()) as { p: number | null } | undefined;
  await db(g.table).insert({ [g.key]: id, media_id: mediaId, ...role, position: (last?.p ?? -1) + 1 });
  return true;
}

/** A place's gallery (in order) and audio, for the publish check and the editor. */
export async function placeMedia(db: Knex, placeId: string): Promise<PlaceMediaView> {
  const rows = (await db('place_media')
    .join('media', 'media.id', 'place_media.media_id')
    .where({ place_id: placeId })
    .orderBy('place_media.position')
    .select('media.*', 'place_media.role')) as (Values & { role: string })[];
  const views = rows.map((row) => ({ role: row.role, view: toMediaView(fromRow<Media>('media', row)) }));
  return {
    gallery: views.filter((v) => v.role === 'gallery').map((v) => v.view),
    audio: views.filter((v) => v.role === 'audio_guide').map((v) => v.view),
  };
}

export function mediaRoutes({ db, now, uploads }: MediaDependencies): Router {
  const router = express.Router();

  async function load(id: string): Promise<Media | null> {
    if (!isUlid(id)) return null;
    const row = (await db('media').where({ id }).first()) as Values | undefined;
    return row ? fromRow<Media>('media', row) : null;
  }

  /** A change to a published record's photos waits for review (Q55): the record returns to draft. */
  async function recordChanged(type: GalleryType, recordId: string, userId: string, at: string) {
    await db(type)
      .where({ id: recordId, status: 'published' })
      .update({ status: 'draft', updated_by: userId, updated_at: at });
  }

  router.post(
    '/media/upload',
    requirePermission('content.edit'),
    express.raw({ type: Object.keys(TYPES), limit: MAX_AUDIO_BYTES }),
    async (req, res) => {
      const mime =
        String(req.get('content-type') ?? '')
          .split(';')[0]
          ?.trim() ?? '';
      const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
      const kind = req.query.kind === 'audio' ? 'audio' : req.query.kind === 'image' ? 'image' : null;
      const ext = TYPES[mime];
      if (!bytes || !kind || !ext || (kind === 'image') !== mime.startsWith('image/') || !looksLike(mime, bytes)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_type' }] });
      }
      if (bytes.byteLength > (kind === 'image' ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_too_big' }] });
      }
      const width = kind === 'image' ? intParam(req.query.width, 1, MAX_IMAGE_EDGE) : null;
      const height = kind === 'image' ? intParam(req.query.height, 1, MAX_IMAGE_EDGE) : null;
      const duration = kind === 'audio' ? Number(req.query.duration) : null;
      if (kind === 'image' && (width === null || height === null)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_size_unknown' }] });
      }
      if (duration !== null && !(Number.isFinite(duration) && duration > 0 && duration < 36000)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_size_unknown' }] });
      }

      // At 95% of the disk, new files wait until space is freed (task 1.10).
      if ((await currentLevel(db)) === 'full') return sendError(res, 507, 'storage_full');
      const { user } = me(res);
      const t = now();
      const stored = await storeMedia(
        db,
        uploads,
        { bytes, mime, kind, width, height, duration, createdBy: user.id },
        t,
      );
      if (stored.reused) return res.json({ media: toMediaView(stored.media), reused: true });
      const id = stored.media.id;
      await writeAudit(
        db,
        {
          userId: user.id,
          action: 'media.upload',
          entityType: 'media',
          entityId: id,
          after: { kind, mime, bytes: bytes.byteLength },
        },
        t,
      );
      res.status(201).json({ media: toMediaView(stored.media), reused: false });
    },
  );

  router.get('/media/:id', requireUser, async (req, res) => {
    const found = await load(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    res.json({ media: toMediaView(found) });
  });

  router.get('/media/:id/file', requireUser, async (req, res) => {
    const found = await load(String(req.params.id));
    const bytes = found ? await uploads.get(found.storage_key) : null;
    if (!found || !bytes) return sendError(res, 404, 'not_found');
    // A file never changes (its name is its fingerprint): the browser may keep it, but only for this editor.
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.type(found.mime).send(Buffer.from(bytes));
  });

  router.post('/media/:id', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(PartSaveRequestSchema, req, res);
    if (!body) return;
    const data = validate(MediaInputSchema, body.data, res);
    if (!data) return;
    const current = await load(String(req.params.id));
    if (!current) return sendError(res, 404, 'not_found');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const before = current as unknown as Values;
    const changed = Object.keys(data).filter((k) => canonical((data as Values)[k]) !== canonical(before[k]));
    const { user } = me(res);
    if (changed.length > 0) {
      const t = now();
      const updated = await db('media')
        .where({ id: current.id, revision: body.revision })
        .update({
          ...toRow('media', Object.fromEntries(changed.map((k) => [k, (data as Values)[k]]))),
          updated_by: user.id,
          updated_at: toDbTime(t),
          revision: body.revision + 1,
        });
      if (updated !== 1) return sendError(res, 409, 'revision_conflict');
      for (const type of Object.keys(GALLERIES) as GalleryType[]) {
        const g = GALLERIES[type];
        const ids = (await db(g.table).where({ media_id: current.id }).distinct(g.key).pluck(g.key)) as string[];
        for (const recordId of ids) await recordChanged(type, recordId, user.id, toDbTime(t));
      }
      await writeAudit(
        db,
        {
          userId: user.id,
          action: 'media.update',
          entityType: 'media',
          entityId: current.id,
          before: Object.fromEntries(changed.map((k) => [k, before[k]])),
          after: Object.fromEntries(changed.map((k) => [k, (data as Values)[k]])),
        },
        t,
      );
    }
    res.json({ media: toMediaView((await load(current.id)) as Media) });
  });

  // ── A record's photos (and a place's audio) ─────────────────────────────────────────────────

  for (const type of Object.keys(GALLERIES) as GalleryType[]) {
    const g = GALLERIES[type];
    const record = async (id: string) =>
      isUlid(id) ? ((await db(type).where({ id }).first('id')) as { id: string } | undefined) : undefined;

    router.get(`/${type}/:id/media`, requireUser, async (req, res) => {
      const found = await record(String(req.params.id));
      if (!found) return sendError(res, 404, 'not_found');
      res.json(await recordMedia(db, type, found.id));
    });

    router.post(`/${type}/:id/media`, requirePermission('content.edit'), async (req, res) => {
      const body = readBody(PlaceMediaLinkSchema, req, res);
      if (!body) return;
      const found = await record(String(req.params.id));
      if (!found) return sendError(res, 404, 'not_found');
      const media = await load(body.media_id);
      if (!media)
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'media_id', message: 'media_unknown' }] });
      if (media.kind !== (body.role === 'gallery' ? 'image' : 'audio') || (!g.audio && body.role !== 'gallery')) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'media_id', message: 'media_wrong_kind' }] });
      }
      const { user } = me(res);
      const t = now();
      let added: boolean;
      if (body.role === 'gallery') {
        added = await addToGallery(db, type, found.id, media.id);
      } else {
        const already = await db(g.table)
          .where({ [g.key]: found.id, media_id: media.id, role: body.role })
          .first();
        if (!already) {
          const last = (await db(g.table)
            .where({ [g.key]: found.id, role: body.role })
            .max({ p: 'position' })
            .first()) as { p: number | null } | undefined;
          await db(g.table).insert({
            [g.key]: found.id,
            media_id: media.id,
            role: body.role,
            position: (last?.p ?? -1) + 1,
          });
        }
        added = !already;
      }
      if (added) {
        await recordChanged(type, found.id, user.id, toDbTime(t));
        await writeAudit(
          db,
          { userId: user.id, action: `${type}.media_add`, entityType: type, entityId: found.id, after: body },
          t,
        );
      }
      res.json(await recordMedia(db, type, found.id));
    });

    router.post(`/${type}/:id/media/order`, requirePermission('content.edit'), async (req, res) => {
      const body = readBody(PlaceMediaOrderSchema, req, res);
      if (!body) return;
      const found = await record(String(req.params.id));
      if (!found) return sendError(res, 404, 'not_found');
      const current = (await recordMedia(db, type, found.id)).gallery.map((m) => m.id);
      if ([...body.media_ids].sort().join() !== [...current].sort().join()) {
        return sendError(res, 409, 'revision_conflict');
      }
      const { user } = me(res);
      const t = now();
      await db.transaction(async (trx) => {
        for (const [i, mediaId] of body.media_ids.entries()) {
          await trx(g.table)
            .where({ [g.key]: found.id, media_id: mediaId, ...(g.audio ? { role: 'gallery' } : {}) })
            .update({ position: i });
        }
      });
      await recordChanged(type, found.id, user.id, toDbTime(t));
      await writeAudit(
        db,
        { userId: user.id, action: `${type}.media_order`, entityType: type, entityId: found.id, after: body },
        t,
      );
      res.json(await recordMedia(db, type, found.id));
    });

    router.post(`/${type}/:id/media/:mediaId/remove`, requirePermission('content.edit'), async (req, res) => {
      const found = await record(String(req.params.id));
      if (!found) return sendError(res, 404, 'not_found');
      const mediaId = String(req.params.mediaId);
      const { user } = me(res);
      const t = now();
      // The link goes; the photo itself is deleted permanently once nothing uses it, not even the record's live
      // version (Q90: no archive; the dashboard asks before removing).
      const removed = await db(g.table)
        .where({ [g.key]: found.id, media_id: mediaId })
        .delete();
      if (removed === 0) return sendError(res, 404, 'not_found');
      // A place to stay's room types no longer show it (Stage F8, Q226).
      if (type === 'places') {
        const row = (await db('places').where({ id: found.id }).first('details')) as { details: unknown } | undefined;
        const pruned = withoutRoomPhoto(stayOf({ details: parseJson(row?.details ?? null) }), mediaId);
        if (pruned) {
          await db('places')
            .where({ id: found.id })
            .update({ details: JSON.stringify({ stay: pruned }) });
        }
      }
      await recordChanged(type, found.id, user.id, toDbTime(t));
      await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [mediaId])));
      await writeAudit(
        db,
        {
          userId: user.id,
          action: `${type}.media_remove`,
          entityType: type,
          entityId: found.id,
          before: { media_id: mediaId },
        },
        t,
      );
      res.json(await recordMedia(db, type, found.id));
    });
  }

  return router;
}
