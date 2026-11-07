// Photos and audio (task 1.6). The browser converts photos to WebP before upload (CLAUDE.md: the server only receives
// finished files); audio is uploaded as recorded. Each file is stored once, by its SHA-256 fingerprint (Q34), in the
// private uploads folder: the API serves it to signed-in editors until a content pack publishes it (1.7).
//
//   POST /media/upload?kind=image&width=…&height=…   the file itself (image/webp, or audio/… with &duration=…)
//   GET  /media/:id                                  its details
//   GET  /media/:id/file                             the file (signed-in editors only)
//   POST /media/:id                                  save its description, credit and source
//   GET  /places/:id/media                           a place's gallery and audio
//   POST /places/:id/media                           attach a photo (gallery) or recording (audio_guide)
//   POST /places/:id/media/order                     the gallery's order (the first photo opens the place)
//   POST /places/:id/media/:mediaId/remove           detach it (the file and its record stay)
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
} from '@petra-city/shared';
import type { Media, MediaView, PlaceMediaView } from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import { deleteFiles, dropUnusedMedia } from './delete.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError, validate } from '../http.ts';
import { currentLevel } from '../monitoring/storage.ts';
import type { Storage } from '../storage/index.ts';
import { toDbTime } from '../time.ts';
import { canonical, fromRow, toRow } from './rows.ts';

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

  /** A change to a published place's media waits for review (Q55): the place returns to draft. */
  async function placeChanged(placeId: string, userId: string, at: string) {
    await db('places')
      .where({ id: placeId, status: 'published' })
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
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      // The same file again: the stored one is reused (Q34).
      const existing = (await db('media').where({ sha256 }).first()) as Values | undefined;
      if (existing) return res.json({ media: toMediaView(fromRow<Media>('media', existing)), reused: true });

      const { user } = me(res);
      const t = now();
      const at = toDbTime(t);
      const key = `media/${sha256}.${ext}`;
      await uploads.put(key, bytes, mime);
      const id = newId(t.getTime());
      await db('media').insert({
        id,
        kind,
        sha256,
        storage_key: key,
        mime,
        bytes: bytes.byteLength,
        width,
        height,
        duration_s: duration === null ? null : Math.round(duration * 100) / 100,
        alt: null,
        // Uploaded here: a real photo or recording. AI-generated art comes through the image library (images/).
        origin: 'real_photo',
        depicts_real_landmark: false,
        artistic_label: false,
        credit: null,
        source_id: null,
        source_url: null,
        verified_by: null,
        last_verified: null,
        confidence: 'needs_check',
        status: 'draft',
        created_by: user.id,
        updated_by: user.id,
        created_at: at,
        updated_at: at,
        published_at: null,
        revision: 1,
        published_data: null,
      });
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
      res.status(201).json({ media: toMediaView((await load(id)) as Media), reused: false });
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
      const places = (await db('place_media').where({ media_id: current.id }).distinct('place_id')) as {
        place_id: string;
      }[];
      for (const p of places) await placeChanged(p.place_id, user.id, toDbTime(t));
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

  // ── A place's photos and audio ──────────────────────────────────────────────────────────────

  async function place(id: string) {
    return isUlid(id)
      ? ((await db('places').where({ id }).first('id', 'status')) as { id: string; status: string } | undefined)
      : undefined;
  }

  router.get('/places/:id/media', requireUser, async (req, res) => {
    const found = await place(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    res.json(await placeMedia(db, found.id));
  });

  router.post('/places/:id/media', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(PlaceMediaLinkSchema, req, res);
    if (!body) return;
    const found = await place(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    const media = await load(body.media_id);
    if (!media)
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'media_id', message: 'media_unknown' }] });
    if (media.kind !== (body.role === 'gallery' ? 'image' : 'audio')) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'media_id', message: 'media_wrong_kind' }] });
    }
    const already = await db('place_media')
      .where({ place_id: found.id, media_id: media.id, role: body.role })
      .first('position');
    const { user } = me(res);
    const t = now();
    if (!already) {
      const last = (await db('place_media')
        .where({ place_id: found.id, role: body.role })
        .max({ p: 'position' })
        .first()) as { p: number | null } | undefined;
      await db('place_media').insert({
        place_id: found.id,
        media_id: media.id,
        role: body.role,
        position: (last?.p ?? -1) + 1,
      });
      await placeChanged(found.id, user.id, toDbTime(t));
      await writeAudit(
        db,
        { userId: user.id, action: 'place.media_add', entityType: 'places', entityId: found.id, after: body },
        t,
      );
    }
    res.json(await placeMedia(db, found.id));
  });

  router.post('/places/:id/media/order', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(PlaceMediaOrderSchema, req, res);
    if (!body) return;
    const found = await place(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    const current = (await placeMedia(db, found.id)).gallery.map((m) => m.id);
    if ([...body.media_ids].sort().join() !== [...current].sort().join()) {
      return sendError(res, 409, 'revision_conflict');
    }
    const { user } = me(res);
    const t = now();
    await db.transaction(async (trx) => {
      for (const [i, mediaId] of body.media_ids.entries()) {
        await trx('place_media')
          .where({ place_id: found.id, media_id: mediaId, role: 'gallery' })
          .update({ position: i });
      }
    });
    await placeChanged(found.id, user.id, toDbTime(t));
    await writeAudit(
      db,
      { userId: user.id, action: 'place.media_order', entityType: 'places', entityId: found.id, after: body },
      t,
    );
    res.json(await placeMedia(db, found.id));
  });

  router.post('/places/:id/media/:mediaId/remove', requirePermission('content.edit'), async (req, res) => {
    const found = await place(String(req.params.id));
    if (!found) return sendError(res, 404, 'not_found');
    const mediaId = String(req.params.mediaId);
    const { user } = me(res);
    const t = now();
    // The link goes; the photo itself is deleted permanently once nothing uses it, not even the place's live version
    // (Q90: no archive; the dashboard asks before removing).
    const removed = await db('place_media').where({ place_id: found.id, media_id: mediaId }).delete();
    if (removed === 0) return sendError(res, 404, 'not_found');
    await placeChanged(found.id, user.id, toDbTime(t));
    await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [mediaId])));
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'place.media_remove',
        entityType: 'places',
        entityId: found.id,
        before: { media_id: mediaId },
      },
      t,
    );
    res.json(await placeMedia(db, found.id));
  });

  return router;
}
