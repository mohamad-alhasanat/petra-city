// Permanent deletion (Q90, Mohamad 2026-11-07): there is no archive anywhere. Deleting a record removes it from the
// database together with what belongs only to it, and its photos and recordings once nothing else uses them (their
// files too). Its change-log lines go with it; one line says who deleted what. The dashboard asks once more before it
// deletes (CLAUDE.md: never delete without Mohamad's confirmation); a provider's own account deletion, or Mohamad
// withdrawing an approval, deletes that provider's listings and offers (Mohamad's decision, Q90).
import type { Knex } from 'knex';
import { CONTENT_TYPES, isListingType, isOwnedType } from '@petra-city/shared';
import type { ContentType, LocalizedText } from '@petra-city/shared';
import { notify } from '../accounts/notifications.ts';
import { writeAudit } from '../audit.ts';
import { cancelPending, refundBooking } from '../payments/payments.ts';
import { toDbTime } from '../time.ts';
import { deleteDays } from './availability.ts';
import { dropUnusedSuggestions } from './options.ts';
import type { Storage } from '../storage/types.ts';

type Values = Record<string, unknown>;

/**
 * Where a photo or recording can be used: links, point photos, the app's covers, a business profile's logo and cover
 * (B3), and published copies.
 */
const MEDIA_LINKS = [
  { table: 'place_media', column: 'media_id' },
  { table: 'activity_media', column: 'media_id' },
  { table: 'amenity_media', column: 'media_id' },
  { table: 'trail_nodes', column: 'photo_media_id' },
  { table: 'safe_points', column: 'photo_media_id' },
  { table: 'app_visuals', column: 'media_id' },
  { table: 'providers', column: 'logo_media_id' },
  { table: 'providers', column: 'cover_media_id' },
] as const;
/** Published copies that may still show a photo (a place's gallery, a trail's route points, a profile's logo…). */
const PUBLISHED_COPIES = [
  { table: 'places', column: 'published_data' },
  { table: 'activities', column: 'published_data' },
  { table: 'amenities', column: 'published_data' },
  { table: 'trails', column: 'published_data' },
  { table: 'safe_points', column: 'published_data' },
  { table: 'providers', column: 'profile_published' },
] as const;

export interface Deleted {
  readonly type: string;
  readonly id: string;
  readonly title: string;
  /** It was in the app (a published copy existed): the content pack must be built again. */
  readonly live: boolean;
}

export interface DeleteResult {
  readonly deleted: readonly Deleted[];
  /** Photos and recordings no longer used, deleted from the database: their files are deleted next (deleteFiles). */
  readonly files: readonly string[];
  /** Upcoming bookings cancelled because their listing left Petra City (C2.1): their visitors are emailed next. */
  readonly bookings?: readonly string[];
}

/**
 * A listing leaves Petra City (C2.1): its upcoming bookings are cancelled and paid back in full (Q79; Part 6), each
 * visitor gets a notification (the email and the refund's receipt follow the deletion), one still being paid is not
 * paid (its payment page closes; nothing was charged), and every booking of it keeps its record without the link.
 */
async function releaseBookings(trx: Knex, type: string, id: string, at: Date): Promise<string[]> {
  const paying = (await trx('bookings')
    .where({ listing_type: type, listing_id: id, status: 'paying' })
    .select('id')) as { id: string }[];
  for (const b of paying) {
    await trx('bookings')
      .where({ id: b.id, status: 'paying' })
      .update({ status: 'unpaid', ended_at: toDbTime(at), updated_at: toDbTime(at) });
    await cancelPending(trx, b.id, at);
  }
  const upcoming = (await trx('bookings')
    .where({ listing_type: type, listing_id: id })
    .whereIn('status', ['waiting', 'confirmed'])
    .andWhere('starts_at', '>', toDbTime(at))
    .select('id', 'account_id', 'listing_name')) as { id: string; account_id: string | null; listing_name: string }[];
  if (upcoming.length > 0) {
    await trx('bookings')
      .whereIn(
        'id',
        upcoming.map((b) => b.id),
      )
      .update({
        status: 'cancelled',
        cancelled_by: 'petra_city',
        refund: 'full',
        ended_at: toDbTime(at),
        updated_at: toDbTime(at),
      });
  }
  for (const b of upcoming) {
    await refundBooking(trx, b.id, at);
    if (b.account_id) {
      await notify(
        trx,
        b.account_id,
        { kind: 'booking_cancelled', subject: b.listing_name, target_type: 'booking', target_id: b.id },
        at,
      );
    }
  }
  await trx('bookings').where({ listing_type: type, listing_id: id }).update({ listing_id: null });
  return upcoming.map((b) => b.id);
}

const parse = (value: unknown): unknown => (typeof value === 'string' ? JSON.parse(value) : value);
const titleOf = (type: string, row: Values): string => {
  const field = type in CONTENT_TYPES ? CONTENT_TYPES[type as ContentType].title : 'name';
  return (parse(row[field]) as LocalizedText | null)?.en ?? '';
};

async function tableExists(trx: Knex, table: string): Promise<boolean> {
  return trx.schema.hasTable(table);
}

/** An earlier migration may drop photos before a later one adds a column that uses them. */
async function columnExists(trx: Knex, table: string, column: string): Promise<boolean> {
  return (await tableExists(trx, table)) && (await trx.schema.hasColumn(table, column));
}

/**
 * Photos and recordings among `ids` that nothing uses any more: deleted from the database. Returns their storage keys,
 * for deleteFiles once the transaction is done.
 */
export async function dropUnusedMedia(trx: Knex, ids: Iterable<string>): Promise<string[]> {
  const keys: string[] = [];
  for (const id of new Set(ids)) {
    let used = false;
    for (const link of MEDIA_LINKS) {
      if (!(await columnExists(trx, link.table, link.column))) continue;
      if (
        await trx(link.table)
          .where({ [link.column]: id })
          .first(link.column)
      ) {
        used = true;
        break;
      }
    }
    for (const copy of PUBLISHED_COPIES) {
      if (used) break;
      if (!(await columnExists(trx, copy.table, copy.column))) continue;
      if (await trx(copy.table).where(copy.column, 'like', `%${id}%`).first('id')) used = true;
    }
    if (used) continue;
    const media = (await trx('media').where({ id }).first('storage_key')) as { storage_key: string } | undefined;
    if (!media) continue;
    await trx('audit_log').where({ entity_type: 'media', entity_id: id }).delete();
    await trx('media').where({ id }).delete();
    keys.push(media.storage_key);
  }
  return keys;
}

/** Deletes the files of deleted photos and recordings from the private uploads (a missing file is no error). */
export async function deleteFiles(uploads: Storage | null, keys: readonly string[]): Promise<void> {
  if (!uploads) return;
  for (const key of keys) {
    try {
      await uploads.delete(key);
    } catch (error) {
      console.error(`File not deleted (${key}):`, error);
    }
  }
}

/**
 * Segments that no trail uses any more (with their closures), then points that no segment and no trail end uses.
 * Returns the photos of the deleted points.
 */
export async function dropUnusedNetwork(trx: Knex, edgeIds: Iterable<string>): Promise<string[]> {
  const photos: string[] = [];
  const nodeIds = new Set<string>();
  for (const id of new Set(edgeIds)) {
    if (await trx('trail_segments').where({ edge_id: id }).first('edge_id')) continue;
    const edge = (await trx('trail_edges').where({ id }).first('from_node_id', 'to_node_id')) as
      { from_node_id: string; to_node_id: string } | undefined;
    if (!edge) continue;
    await trx('segment_closures').where({ edge_id: id }).delete();
    await trx('audit_log').where({ entity_type: 'trail_edges', entity_id: id }).delete();
    await trx('trail_edges').where({ id }).delete();
    nodeIds.add(edge.from_node_id);
    nodeIds.add(edge.to_node_id);
  }
  photos.push(...(await dropUnusedNodes(trx, nodeIds)));
  return photos;
}

/** Points that no segment and no trail end uses: deleted. Returns their photos. */
export async function dropUnusedNodes(trx: Knex, nodeIds: Iterable<string>): Promise<string[]> {
  const photos: string[] = [];
  for (const id of new Set(nodeIds)) {
    const used =
      (await trx('trail_edges').where({ from_node_id: id }).orWhere({ to_node_id: id }).first('id')) ??
      (await trx('trails').where({ start_node_id: id }).orWhere({ end_node_id: id }).first('id'));
    if (used) continue;
    const node = (await trx('trail_nodes').where({ id }).first('photo_media_id')) as
      { photo_media_id: string | null } | undefined;
    if (!node) continue;
    await trx('audit_log').where({ entity_type: 'trail_nodes', entity_id: id }).delete();
    await trx('trail_nodes').where({ id }).delete();
    if (node.photo_media_id) photos.push(node.photo_media_id);
  }
  return photos;
}

/**
 * Deletes one content record and what belongs only to it, inside the caller's transaction:
 * - a place: its offers, its links to trails and photos (events and experiences there lose the link);
 * - an experience: its offers and photos; a service: its photos;
 * - a place, an experience or a service: its days in the calendar (B2);
 * - a trail: its route list and place links, and the segments and points no other trail uses.
 * Each record's change-log lines are deleted. Returns what was deleted and the files to delete afterwards.
 */
export async function deleteRecord(
  trx: Knex,
  type: ContentType,
  id: string,
  at: Date = new Date(),
): Promise<DeleteResult> {
  const row = (await trx(type).where({ id }).first()) as Values | undefined;
  if (!row) return { deleted: [], files: [], bookings: [] };
  const deleted: Deleted[] = [];
  const media: string[] = [];
  const bookings: string[] = [];

  const cascade = async (childType: ContentType, childId: string) => {
    const child = await deleteRecord(trx, childType, childId, at);
    deleted.push(...child.deleted);
    bookings.push(...(child.bookings ?? []));
  };

  if (type === 'places') {
    for (const offer of (await trx('offers').where({ place_id: id }).select('id')) as { id: string }[]) {
      await cascade('offers', offer.id);
    }
    await trx('events').where({ place_id: id }).update({ place_id: null });
    await trx('activities').where({ place_id: id }).update({ place_id: null });
    await trx('trail_places').where({ place_id: id }).delete();
    media.push(...((await trx('place_media').where({ place_id: id }).pluck('media_id')) as string[]));
    await trx('place_media').where({ place_id: id }).delete();
  }
  if (type === 'activities') {
    for (const offer of (await trx('offers').where({ activity_id: id }).select('id')) as { id: string }[]) {
      await cascade('offers', offer.id);
    }
    if (await tableExists(trx, 'activity_media')) {
      media.push(...((await trx('activity_media').where({ activity_id: id }).pluck('media_id')) as string[]));
      await trx('activity_media').where({ activity_id: id }).delete();
    }
  }
  // A safe point's photo (Q139), once nothing else uses it.
  if (type === 'safe_points' && typeof row.photo_media_id === 'string') media.push(row.photo_media_id);
  if (type === 'amenities' && (await tableExists(trx, 'amenity_media'))) {
    media.push(...((await trx('amenity_media').where({ amenity_id: id }).pluck('media_id')) as string[]));
    await trx('amenity_media').where({ amenity_id: id }).delete();
  }
  // The calendar's days (migration 017; an earlier migration may delete records before the table exists).
  if (isListingType(type) && (await tableExists(trx, 'listing_availability'))) await deleteDays(trx, type, id);
  // Its bookings (migration 021): the upcoming ones are cancelled; every one keeps its record.
  if (isListingType(type) && (await tableExists(trx, 'bookings')))
    bookings.push(...(await releaseBookings(trx, type, id, at)));
  // Its shared departures (Stage H3, migration 045): deleted with it; their bookings keep their own copy of the ride.
  if (type === 'amenities' && (await columnExists(trx, 'bookings', 'departure_id'))) {
    const departures = (await trx('transport_departures').where({ listing_id: id }).pluck('id')) as string[];
    if (departures.length > 0) {
      await trx('bookings').whereIn('departure_id', departures).update({ departure_id: null });
      await trx('transport_departures').whereIn('id', departures).delete();
    }
  }
  // Its reviews (migration 023, D1): deleted with it (Q90).
  if (isListingType(type) && (await tableExists(trx, 'reviews'))) {
    await trx('reviews').where({ listing_type: type, listing_id: id }).delete();
  }
  let edges: string[] = [];
  if (type === 'trails') {
    edges = (await trx('trail_segments').where({ trail_id: id }).pluck('edge_id')) as string[];
    await trx('trail_segments').where({ trail_id: id }).delete();
    await trx('trail_places').where({ trail_id: id }).delete();
  }

  await trx('audit_log').where({ entity_type: type, entity_id: id }).delete();
  await trx(type).where({ id }).delete();
  deleted.push({
    type,
    id,
    title: titleOf(type, row),
    live: row.published_data !== null && row.published_data !== undefined,
  });

  if (type === 'trails') {
    const startEnd = [row.start_node_id, row.end_node_id].filter((n): n is string => typeof n === 'string');
    media.push(...(await dropUnusedNetwork(trx, edges)));
    media.push(...(await dropUnusedNodes(trx, startEnd)));
  }
  // A provider's own options that only this listing used (Part 4, Q90).
  if (isListingType(type) && typeof row.provider_id === 'string') await dropUnusedSuggestions(trx, row.provider_id);
  const files = await dropUnusedMedia(trx, media);
  return { deleted, files, bookings };
}

/** One change-log line per deleted record: who deleted what, and nothing of its content. */
export async function logDeleted(
  db: Knex,
  result: DeleteResult,
  { userId, note }: { userId: string | null; note?: string | null },
  at: Date,
): Promise<void> {
  for (const item of result.deleted) {
    await writeAudit(
      db,
      {
        userId,
        action: 'content.delete',
        entityType: item.type,
        entityId: item.id,
        after: { title: item.title },
        note: note ?? null,
      },
      at,
    );
  }
}

/** Deletes every listing and offer of a provider (their account deleted, or their approval withdrawn: Q90). */
export async function deleteProviderListings(
  trx: Knex,
  providerId: string,
  at: Date = new Date(),
): Promise<DeleteResult> {
  const deleted: Deleted[] = [];
  const files: string[] = [];
  const bookings: string[] = [];
  // Offers first: a listing's own offers go with it anyway.
  for (const type of ['offers', 'places', 'activities', 'amenities'] as const) {
    if (!isOwnedType(type)) continue;
    for (const id of (await trx(type).where({ provider_id: providerId }).pluck('id')) as string[]) {
      const result = await deleteRecord(trx, type, id, at);
      deleted.push(...result.deleted);
      files.push(...result.files);
      bookings.push(...(result.bookings ?? []));
    }
  }
  return { deleted, files, bookings };
}
