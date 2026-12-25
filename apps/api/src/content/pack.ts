// The content pack (task 1.7): publishing turns each record's published copy into the static files the visitor app
// downloads (packages/shared/src/pack.ts has the format). The API writes them through the storage layer, so they can
// move to another store by changing STORAGE_DRIVER and CONTENT_BASE_URL. The app never calls the API or the database.
//
// When a trail or a place is published, its route or its photos are copied into its published copy (`snapshotFor`), so
// a later change waits for review like any other (Q55). Closures apply at once (task 1.5b) and are read live.
//
// Every record is checked again before it goes in (the same rules as `pnpm check:content`); one that fails is left
// out, with its reasons, so a single bad record never stops a safety update. Old versions are never deleted here:
// they are offered for cleanup with storage monitoring (task 1.10), and only removed after Mohamad confirms.
import { createHash } from 'node:crypto';
import type { Knex } from 'knex';
import {
  AUDIO_TYPES,
  CONTENT_TYPES,
  IMAGE_TYPES,
  LISTING_TYPES,
  PACK_FILES,
  PACK_SCHEMA,
  PETRA_DISTRICT,
  checkRecord,
  isBookedService,
  newId,
  petraDate,
  roomPhotosIn,
  stayOf,
  transportOf,
  CONTACT_FIELDS,
} from '@petra-city/shared';
import type {
  ContentType,
  ListingType,
  LocalizedText,
  Media,
  PackClosure,
  PackEdge,
  PackExclusion,
  PackAvailability,
  PackFileEntry,
  PackFileName,
  PackManifest,
  PackMedia,
  PackMediaEntry,
  PackNode,
  PackResult,
  PackRoute,
  Position,
  SegmentClosure,
  TrailEdge,
  TrailNode,
} from '@petra-city/shared';
import { writeAudit } from '../audit.ts';
import type { Storage } from '../storage/index.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { packDepartures } from '../bookings/departures.ts';
import { packAvailability } from './availability.ts';
import { pausedProviderIds } from '../providers/paused.ts';
import { packHosts } from '../providers/profile.ts';
import { packReviews } from '../reviews/pack.ts';
import { packRanking } from './ranking.ts';
import { packTripPlanner } from './planner.ts';
import { packSettings } from './stays.ts';
import { fromRow, parseJson } from './rows.ts';

type Values = Record<string, unknown>;

/** Where the pack lives inside the content store (the subdomain's web root on the server). */
export const PACK_PREFIX = 'content';
const MEDIA_EXT: Record<string, string> = { ...IMAGE_TYPES, ...AUDIO_TYPES };

// ── Copies taken when a record is published ─────────────────────────────────────────────────────────────────────

/** A photo or recording as copied into a published record: enough to put it in the pack later. */
export interface MediaCopy extends PackMedia {
  readonly sha256: string;
  readonly mime: string;
  readonly bytes: number;
}

async function mediaCopies(db: Knex, ids: readonly string[]): Promise<MediaCopy[]> {
  if (ids.length === 0) return [];
  const rows = (await db('media').whereIn('id', [...new Set(ids)])) as Values[];
  return rows.map((row) => {
    const m = fromRow<Media>('media', row);
    return {
      id: m.id,
      kind: m.kind,
      width: m.width,
      height: m.height,
      duration_s: m.duration_s,
      alt: m.alt,
      credit: m.credit,
      origin: m.origin,
      artistic_label: m.artistic_label,
      sha256: m.sha256,
      mime: m.mime,
      bytes: m.bytes,
    };
  });
}

/**
 * What a published record carries besides its own fields: a place's, experience's or service's photos, or a trail's
 * route and linked places.
 */
export async function snapshotFor(db: Knex, type: ContentType, id: string): Promise<Values> {
  if (type === 'places') {
    const links = (await db('place_media').where({ place_id: id }).orderBy('position')) as {
      media_id: string;
      role: string;
    }[];
    const gallery = links.filter((l) => l.role === 'gallery').map((l) => l.media_id);
    const audio = links.filter((l) => l.role === 'audio_guide').map((l) => l.media_id);
    return { media: { gallery, audio, files: await mediaCopies(db, [...gallery, ...audio]) } };
  }
  // An experience's or a service's photos (M2.4).
  if (type === 'activities' || type === 'amenities') {
    const [table, key] = type === 'activities' ? ['activity_media', 'activity_id'] : ['amenity_media', 'amenity_id'];
    const gallery = (await db(table)
      .where({ [key]: id })
      .orderBy('position')
      .pluck('media_id')) as string[];
    return { media: { gallery, audio: [], files: await mediaCopies(db, gallery) } };
  }
  // A safe point's photo (Q139): copied so the pack carries the file.
  if (type === 'safe_points') {
    const point = (await db('safe_points').where({ id }).first('photo_media_id')) as
      { photo_media_id: string | null } | undefined;
    const photo = point?.photo_media_id ?? null;
    return { media: { files: await mediaCopies(db, photo ? [photo] : []) } };
  }
  if (type === 'trails') {
    const segments = (await db('trail_segments').where({ trail_id: id }).orderBy('position')) as {
      edge_id: string;
      direction: 'forward' | 'reverse';
    }[];
    const edgeRows = segments.length
      ? ((await db('trail_edges').whereIn(
          'id',
          segments.map((s) => s.edge_id),
        )) as Values[])
      : [];
    const edges = edgeRows.map((row) => packEdge(fromRow<TrailEdge>('trail_edges', row)));
    const nodeIds = [...new Set(edges.flatMap((e) => [e.from_node_id, e.to_node_id]))];
    const nodeRows = nodeIds.length ? ((await db('trail_nodes').whereIn('id', nodeIds)) as Values[]) : [];
    const nodes = nodeRows.map((row) => packNode(fromRow<TrailNode>('trail_nodes', row)));
    const places = (await db('trail_places').where({ trail_id: id }).select('place_id', 'role')) as Values[];
    const photos = nodes.map((n) => n.photo_media_id).filter((m): m is string => m !== null);
    return {
      route: { segments: segments.map((s) => ({ edge_id: s.edge_id, direction: s.direction })), edges, nodes },
      linked_places: places,
      media: { files: await mediaCopies(db, photos) },
    };
  }
  return {};
}

function packEdge(e: TrailEdge): PackEdge {
  return {
    id: e.id,
    from_node_id: e.from_node_id,
    to_node_id: e.to_node_id,
    geometry: { type: 'LineString', coordinates: e.geometry.coordinates.map((p) => [p[0], p[1]] as Position) },
    length_m: e.length_m,
    ascent_m: e.ascent_m,
    descent_m: e.descent_m,
    steps_count: e.steps_count,
    difficulty: e.difficulty,
    shade: e.shade,
    stroller_ok: e.stroller_ok,
    notes: e.notes,
  };
}

function packNode(n: TrailNode): PackNode {
  return {
    id: n.id,
    type: n.type,
    name: n.name,
    notes: n.notes,
    location: [n.lng, n.lat],
    elevation_m: n.elevation_m,
    photo_media_id: n.photo_media_id,
  };
}

// ── Building a pack ─────────────────────────────────────────────────────────────────────────────────────────────

/** Fields of a published copy the app does not need: bookkeeping, and who checked it (that stays in the dashboard). */
const INTERNAL = new Set([
  'status',
  'created_by',
  'updated_by',
  'created_at',
  'updated_at',
  'revision',
  'published_data',
  'verified_by',
  'source_id',
  // Why Mohamad sent a provider's listing back, and whether they are still writing a change: for the provider only.
  'review_note',
  'provider_draft',
  // A provider's phone, WhatsApp and website: for Petra City only, never shown to visitors (Q89).
  ...CONTACT_FIELDS,
  'lng',
  'lat',
  'route',
  'linked_places',
  'media',
]);

export interface Source {
  readonly name: string;
  readonly type: string;
}

/** A record as it goes into the pack, or why it would be left out. */
export interface PreparedRecord {
  readonly record: Values;
  /** Why it would be left out of the app; empty when it goes in. */
  readonly issues: readonly { readonly rule: string; readonly detail: string }[];
  readonly media: readonly MediaCopy[];
  readonly route: PackRoute | null;
}

/**
 * One record (its published copy, or for a preview its current version with a fresh snapshot) as the app gets it, and
 * the `pnpm check:content` rules it fails. The pack and the dashboard's preview (task 1.8) both use this.
 */
export function prepareRecord(type: ContentType, id: string, pd: Values, source: Source | null): PreparedRecord {
  const location: Position | null = typeof pd.lng === 'number' && typeof pd.lat === 'number' ? [pd.lng, pd.lat] : null;
  const route = (pd.route as PackRoute | undefined) ?? null;

  // Alerts are safety: they are never held back by content rules.
  const issues =
    type === 'alerts'
      ? []
      : checkRecord(
          {
            ...pd,
            status: 'published',
            source: source?.name ?? null,
            source_type: source?.type ?? null,
            location,
            route: route ? { edges: route.edges, nodes: route.nodes } : undefined,
          },
          PETRA_DISTRICT,
          `${type}/${id}`,
        ).map((i) => ({ rule: i.rule, detail: i.message }));
  // A trip booked the old way (Stage F7) is replaced by the new Driver's routes (Stage H, Q317 A): out of the app until
  // its driver adds routes and Petra City publishes them. Its bookings already made still run. Its reason says it all,
  // so no detail.
  const oldTrip = type === 'amenities' && isBookedService(transportOf(pd)?.service);
  const allIssues = oldTrip ? [...issues, { rule: 'old_trip', detail: '' }] : issues;

  const record: Values = {};
  for (const [key, value] of Object.entries(pd)) if (!INTERNAL.has(key)) record[key] = value;
  // A provider's own website stays with Petra City too (Q89); Petra City's own records keep their official site.
  if (typeof pd.provider_id === 'string') delete record.official_url;
  if (CONTENT_TYPES[type].location) record.location = location;
  record.source = source;
  record.confidence = pd.confidence ?? 'needs_check';
  if (type === 'places' || type === 'activities' || type === 'amenities') {
    const m = pd.media as { gallery?: string[]; audio?: string[] } | undefined;
    record.gallery = m?.gallery ?? [];
    if (type === 'places') record.audio = m?.audio ?? [];
    // A place to stay's room types show only photos of its own gallery as published (Stage F8, Q226).
    const stay = type === 'places' ? stayOf(record) : null;
    if (stay?.rooms) {
      const gallery = record.gallery as string[];
      const rooms = stay.rooms.map((r) => ({ ...r, photos: roomPhotosIn(r, gallery) }));
      record.details = { ...(record.details as Values), stay: { ...stay, rooms } };
    }
  }
  if (type === 'trails') {
    record.segments = route?.segments ?? [];
    record.places = pd.linked_places ?? [];
  }
  const media = ((pd.media as { files?: MediaCopy[] } | undefined)?.files ?? []) as MediaCopy[];
  return { record, issues: allIssues, media, route };
}

/** A listing in the app: its table, owner and first publish, and its record as the app gets it. */
export interface LiveListing {
  readonly type: ListingType;
  readonly id: string;
  readonly providerId: string | null;
  /** Its first publish (migration 031), ISO; null when it was never recorded. */
  readonly firstPublishedAt: string | null;
  readonly record: Values;
}

/**
 * Every listing a pack built now would carry (places, experiences and services): each published copy prepared as the
 * pack prepares it, leaving out the ones the pack would leave out. The ranking file and a provider's place in the list
 * use it, so they count exactly the listings phones have.
 */
/**
 * Every live listing, as the app has it: a business whose listings are out of the app for its licence documents
 * (Stage F6, Q173) is left out.
 */
export async function liveListings(db: Knex, now: Date): Promise<LiveListing[]> {
  const paused = await pausedProviderIds(db, now);
  const sources = new Map(
    ((await db('sources').select('id', 'name', 'type')) as (Source & { id: string })[]).map((s) => [
      s.id,
      { name: s.name, type: s.type },
    ]),
  );
  const listings: LiveListing[] = [];
  for (const type of LISTING_TYPES) {
    const rows = (await db(type)
      .whereNotNull('published_data')
      .select('id', 'provider_id', 'first_published_at', 'published_data')) as Values[];
    for (const row of rows) {
      if (typeof row.provider_id === 'string' && paused.has(row.provider_id)) continue;
      let pd = parseJson(row.published_data) as Values | null;
      if (!pd) continue;
      // As the build: a place published before task 1.7 takes its photos as they are now.
      if (type === 'places' && pd.media === undefined) pd = { ...pd, ...(await snapshotFor(db, type, String(row.id))) };
      const source = typeof pd.source_id === 'string' ? (sources.get(pd.source_id) ?? null) : null;
      const prepared = prepareRecord(type, String(row.id), pd, source);
      if (prepared.issues.length > 0) continue;
      listings.push({
        type,
        id: String(row.id),
        providerId: typeof row.provider_id === 'string' ? row.provider_id : null,
        firstPublishedAt: row.first_published_at ? fromDbTime(row.first_published_at as string) : null,
        record: prepared.record,
      });
    }
  }
  return listings;
}

export interface PackDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** The private uploads folder, where published files are copied from. */
  readonly uploads: Storage | null;
  /** The public content store (STORAGE_DRIVER, CONTENT_BASE_URL). */
  readonly content: Storage;
}

export interface PackBuilder {
  /** Builds the next version from every published copy. Never throws: a failure is reported in the result. */
  build(userId: string | null, reason: string): Promise<PackResult>;
  /**
   * The calendar changed (B2: a provider's day applies at once, Q93): writes the calendar file again and points the
   * manifest to it, with no new version (a version per day changed would fill the hosting). Never throws.
   */
  refreshAvailability(): Promise<{ readonly ok: boolean; readonly error: string | null }>;
  /** A review was written, changed or deleted (D1, Q123: it shows at once): the same for the reviews file. */
  refreshReviews(): Promise<{ readonly ok: boolean; readonly error: string | null }>;
  /**
   * A provider answered a booking, or it expired or was cancelled (Stage F1): the ranking file (and the other files that
   * change between versions) written again when it changed.
   */
  refreshRanking(): Promise<{ readonly ok: boolean; readonly error: string | null }>;
  /**
   * A driver added or cancelled a shared departure, or one was decided at its deadline (Stage H3, Q332 A: at once):
   * the departures file (and the other files that change between versions) written again when it changed.
   */
  refreshDepartures(): Promise<{ readonly ok: boolean; readonly error: string | null }>;
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const encode = (value: unknown) => new TextEncoder().encode(`${JSON.stringify(value)}\n`);
const titleOf = (type: ContentType, pd: Values): string =>
  ((pd[CONTENT_TYPES[type].title] as LocalizedText | null)?.en ?? '').trim();

/** Cache rules for Apache or LiteSpeed (local driver): the manifest is always fresh; versions and media never change. */
const HTACCESS_ROOT = `# Written by the Petra City API (content pack). The manifest must never be cached.
Options -Indexes
<IfModule mod_headers.c>
  <Files "manifest.json">
    Header set Cache-Control "no-cache, max-age=0"
  </Files>
</IfModule>
`;
const HTACCESS_IMMUTABLE = `# Written by the Petra City API (content pack). These files never change.
Options -Indexes
<IfModule mod_headers.c>
  Header set Cache-Control "public, max-age=31536000, immutable"
</IfModule>
`;

export function createPackBuilder({ db, now, uploads, content }: PackDependencies): PackBuilder {
  // One build at a time in this process; versions from other processes are handled by their numbers.
  let queue: Promise<unknown> = Promise.resolve();

  async function nextVersion(at: string): Promise<{ id: string; n: number }> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const last = (await db('content_versions').max({ n: 'n' }).first()) as { n: number | null } | undefined;
      const n = Number(last?.n ?? 0) + 1;
      const id = newId(now().getTime());
      try {
        await db('content_versions').insert({ id, n, status: 'building', created_at: at });
        return { id, n };
      } catch {
        // Another process took this number: try the next one.
      }
    }
    throw new Error('Could not reserve a version number');
  }

  async function writeHtaccess(n: number): Promise<void> {
    if (content.driver !== 'local') return;
    if (!(await content.stat(`${PACK_PREFIX}/.htaccess`))) {
      await content.put(`${PACK_PREFIX}/.htaccess`, HTACCESS_ROOT, 'text/plain');
    }
    if (!(await content.stat(`${PACK_PREFIX}/media/.htaccess`))) {
      await content.put(`${PACK_PREFIX}/media/.htaccess`, HTACCESS_IMMUTABLE, 'text/plain');
    }
    await content.put(`${PACK_PREFIX}/v${n}/.htaccess`, HTACCESS_IMMUTABLE, 'text/plain');
  }

  /**
   * Writes the calendar file into a version's folder, named by its fingerprint: a new file each time the days change,
   * so a file never changes once written (version folders are cached as unchanging), and an old one goes with its
   * version when Mohamad confirms the cleanup in Storage.
   */
  async function writeAvailability(n: number, records: readonly PackAvailability[]): Promise<PackFileEntry> {
    return writeLive(n, 'availability', records);
  }

  /**
   * A file that changes between versions (the calendar, the reviews, the ranking, the shared departures), written under
   * its fingerprint's name.
   */
  async function writeLive(
    n: number,
    name: 'availability' | 'reviews' | 'ranking' | 'departures',
    records: readonly unknown[],
  ): Promise<PackFileEntry> {
    const body = encode({ version: n, records });
    const hash = sha256(body);
    const key = `${PACK_PREFIX}/v${n}/${name}-${hash.slice(0, 16)}.json`;
    if (!(await content.stat(key))) await content.put(key, body, 'application/json');
    return {
      name,
      url: content.url(key),
      sha256: hash,
      bytes: body.byteLength,
      records: records.length,
    };
  }

  async function refresh(): Promise<{ ok: boolean; error: string | null }> {
    try {
      const bytes = await content.get(`${PACK_PREFIX}/manifest.json`);
      // Nothing published yet: the first version takes the days.
      if (!bytes) return { ok: true, error: null };
      const manifest = JSON.parse(new TextDecoder().decode(bytes)) as PackManifest;
      // The calendar (B2), the reviews (D1), the ranking (Stage F1) and the shared departures (Stage H3): each written
      // again when it changed.
      const entries = [
        await writeAvailability(manifest.version, await packAvailability(db, petraDate(now()))),
        await writeLive(manifest.version, 'reviews', await packReviews(db)),
        await writeLive(manifest.version, 'ranking', await packRanking(db, await liveListings(db, now()), now())),
        await writeLive(manifest.version, 'departures', await packDepartures(db, now())),
      ];
      const changed = entries.filter(
        (entry) => !manifest.files.some((f) => f.name === entry.name && f.sha256 === entry.sha256),
      );
      if (changed.length === 0) return { ok: true, error: null };
      const next: PackManifest = {
        ...manifest,
        files: [...manifest.files.filter((f) => !changed.some((c) => c.name === f.name)), ...changed],
      };
      await content.put(`${PACK_PREFIX}/manifest.json`, encode(next), 'application/json');
      // The version's record keeps the manifest phones are given.
      await db('content_versions')
        .where({ n: manifest.version, status: 'published' })
        .update({ manifest: JSON.stringify(next) });
      return { ok: true, error: null };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Calendar, reviews, ranking or departures file update failed: ${message}`);
      return { ok: false, error: message };
    }
  }

  async function run(userId: string | null, reason: string): Promise<PackResult> {
    const started = now();
    const at = toDbTime(started);
    let version: { id: string; n: number } | null = null;
    try {
      version = await nextVersion(at);
      const { n } = version;
      const sources = new Map(
        ((await db('sources').select('id', 'name', 'type')) as (Source & { id: string })[]).map((s) => [
          s.id,
          { name: s.name, type: s.type },
        ]),
      );

      const files = Object.fromEntries(PACK_FILES.map((f) => [f, [] as unknown[]])) as unknown as Record<
        PackFileName,
        unknown[]
      >;
      const excluded: PackExclusion[] = [];
      const media = new Map<string, MediaCopy>();
      const edges = new Map<string, { edge: PackEdge; at: string }>();
      const nodes = new Map<string, { node: PackNode; at: string }>();

      // Licence documents (Stage F6, Q173): a business past its 30 days without a checked one has its listings and
      // offers out of the app until one is checked.
      const paused = await pausedProviderIds(db, started);
      for (const type of Object.keys(CONTENT_TYPES) as ContentType[]) {
        const owned = (LISTING_TYPES as readonly string[]).includes(type) || type === 'offers';
        const rows = (await db(type)
          .whereNotNull('published_data')
          .select('id', 'status', 'published_data', ...(owned ? ['provider_id'] : []))) as Values[];
        for (const row of rows) {
          if (owned && typeof row.provider_id === 'string' && paused.has(row.provider_id)) continue;
          let pd = parseJson(row.published_data) as Values | null;
          if (!pd) continue;
          // An offer past its last day stays out (the app also hides it on that day, offline). One that starts later
          // goes in: the app shows it from its first day, even if no new pack is built then.
          if (type === 'offers' && typeof pd.ends_on === 'string' && pd.ends_on < petraDate(started)) continue;
          // Published before task 1.7: its photos or route were not copied into the published copy then. They are
          // taken as they are now, and kept in the copy when nothing is waiting for review (then they are the same).
          if ((type === 'places' && pd.media === undefined) || (type === 'trails' && pd.route === undefined)) {
            pd = { ...pd, ...(await snapshotFor(db, type, String(row.id))) };
            if (row.status === 'published') {
              await db(type)
                .where({ id: row.id })
                .update({ published_data: JSON.stringify(pd) });
            }
          }
          const source = typeof pd.source_id === 'string' ? (sources.get(pd.source_id) ?? null) : null;
          const prepared = prepareRecord(type, String(row.id), pd, source);
          if (prepared.issues.length > 0) {
            excluded.push({ type, id: String(row.id), title: titleOf(type, pd), reasons: prepared.issues });
            continue;
          }
          for (const copy of prepared.media) media.set(copy.id, copy);
          if (prepared.route) {
            const when = String(pd.published_at ?? '');
            // A segment shared by several trails: the copy from the trail published last.
            for (const edge of prepared.route.edges) {
              const seen = edges.get(edge.id);
              if (!seen || seen.at < when) edges.set(edge.id, { edge, at: when });
            }
            for (const node of prepared.route.nodes) {
              const seen = nodes.get(node.id);
              if (!seen || seen.at < when) nodes.set(node.id, { node, at: when });
            }
          }
          files[type].push(prepared.record);
        }
      }

      files.network = [
        { nodes: [...nodes.values()].map((v) => v.node), edges: [...edges.values()].map((v) => v.edge) },
      ];
      // Closures apply at once, without review (task 1.5b): every one not reopened and not over yet.
      const closureRows = edges.size
        ? ((await db('segment_closures')
            .whereIn('edge_id', [...edges.keys()])
            .whereNull('reopened_at')) as Values[])
        : [];
      files.closures = closureRows
        .map((row) => fromRow<SegmentClosure>('segment_closures', row))
        .filter((c) => c.ends_at === null || Date.parse(c.ends_at) > started.getTime())
        .map((c): PackClosure => ({
          id: c.id,
          edge_id: c.edge_id,
          reason: c.reason,
          starts_at: c.starts_at,
          ends_at: c.ends_at,
        }));

      // The choice lists' words, so the app shows what Mohamad named them (Q88).
      files.options = ((await db('options').orderBy(['list', 'position'])) as Values[]).map((row) => ({
        id: `${String(row.list)}:${String(row.value)}`,
        list: row.list,
        value: row.value,
        label: parseJson(row.label),
        position: Number(row.position),
        // What a Trip interests option includes (Stage G1, Q284); only that list has it.
        ...(row.rules === null || row.rules === undefined ? {} : { rules: parseJson(row.rules) }),
      }));

      // The providers' approved business profiles (B3, Q95), and their logos and covers.
      const hosts = await packHosts(db);
      files.hosts = hosts;
      for (const copy of await mediaCopies(
        db,
        hosts.flatMap((h) => [h.logo, h.cover]).filter((id): id is string => id !== null),
      ))
        media.set(copy.id, copy);

      // Petra City's settings the app reads (Stage F8): the pin stays' distances are measured from (Q228); the trip
      // planner's numbers (Stage G1, Q283, Q290–Q300), always there (the starting numbers until saved).
      files.settings = [...(await packSettings(db)), await packTripPlanner(db)];

      // The app's visuals set in the dashboard, and their photos.
      const visuals = (await db('app_visuals').select('slot', 'media_id')) as { slot: string; media_id: string }[];
      files.visuals = visuals.map((v) => ({ id: v.slot, slot: v.slot, media_id: v.media_id }));
      for (const copy of await mediaCopies(
        db,
        visuals.map((v) => v.media_id),
      ))
        media.set(copy.id, copy);

      // Photos and audio: copied once into the public store, named by their fingerprint (Q34).
      const mediaEntries: PackMediaEntry[] = [];
      const missing: string[] = [];
      for (const copy of media.values()) {
        const ext = MEDIA_EXT[copy.mime];
        const key = `${PACK_PREFIX}/media/${copy.sha256}.${ext}`;
        if (!(await content.stat(key))) {
          const bytes = uploads ? await uploads.get(`media/${copy.sha256}.${ext}`) : null;
          if (!bytes) {
            missing.push(copy.id);
            continue;
          }
          await content.put(key, bytes, copy.mime);
        }
        mediaEntries.push({
          id: copy.id,
          kind: copy.kind,
          url: content.url(key),
          sha256: copy.sha256,
          mime: copy.mime,
          bytes: copy.bytes,
        });
      }
      files.media = [...media.values()]
        .filter((c) => !missing.includes(c.id))
        .map((c): PackMedia => ({
          id: c.id,
          kind: c.kind,
          width: c.width,
          height: c.height,
          duration_s: c.duration_s,
          alt: c.alt,
          credit: c.credit,
          origin: c.origin,
          artistic_label: c.artistic_label,
        }));

      // The version's files, then the manifest that points to them. The calendar is read last, so a day changed
      // during the build is in it.
      await writeHtaccess(n);
      const entries: PackFileEntry[] = [];
      const availability = await packAvailability(db, petraDate(started));
      const reviews = await packReviews(db);
      const ranking = await packRanking(db, await liveListings(db, started), started);
      const departures = await packDepartures(db, started);
      for (const name of PACK_FILES) {
        if (name === 'availability') {
          entries.push(await writeAvailability(n, availability));
          continue;
        }
        if (name === 'reviews') {
          entries.push(await writeLive(n, 'reviews', reviews));
          continue;
        }
        if (name === 'ranking') {
          entries.push(await writeLive(n, 'ranking', ranking));
          continue;
        }
        if (name === 'departures') {
          entries.push(await writeLive(n, 'departures', departures));
          continue;
        }
        const records = name === 'network' ? files.network : files[name];
        const body = encode(name === 'network' ? { version: n, ...(records[0] as Values) } : { version: n, records });
        const key = `${PACK_PREFIX}/v${n}/${name}.json`;
        await content.put(key, body, 'application/json');
        entries.push({
          name,
          url: content.url(key),
          sha256: sha256(body),
          bytes: body.byteLength,
          records: name === 'network' ? edges.size : records.length,
        });
      }
      const manifest: PackManifest = {
        schema: PACK_SCHEMA,
        version: n,
        built_at: started.toISOString(),
        files: entries,
        media: mediaEntries,
      };

      // A newer version finished first (another process): it already holds everything this one has.
      const newer = await db('content_versions').where('n', '>', n).where({ status: 'published' }).first('n');
      const notes = JSON.stringify({ reason, excluded, missing_media: missing });
      if (newer) {
        await db('content_versions')
          .where({ id: version.id })
          .update({ status: 'failed', notes: JSON.stringify({ reason, error: 'superseded' }) });
        return { ok: true, version: Number((newer as { n: number }).n), error: null, excluded, missing_media: missing };
      }
      await content.put(`${PACK_PREFIX}/manifest.json`, encode(manifest), 'application/json');
      const bytes = entries.reduce((sum, f) => sum + f.bytes, 0);
      await db('content_versions')
        .where({ id: version.id })
        .update({
          status: 'published',
          manifest: JSON.stringify(manifest),
          files: entries.length,
          bytes,
          published_by: userId,
          published_at: toDbTime(now()),
          notes,
        });
      await writeAudit(
        db,
        {
          userId,
          action: 'pack.build',
          entityType: 'content_versions',
          entityId: version.id,
          after: { version: n, reason, bytes, excluded: excluded.length, missing_media: missing.length },
        },
        now(),
      );
      return { ok: true, version: n, error: null, excluded, missing_media: missing };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`Content pack build failed: ${message}`);
      if (version) {
        await db('content_versions')
          .where({ id: version.id })
          .update({ status: 'failed', notes: JSON.stringify({ reason, error: message }) })
          .catch(() => undefined);
      }
      return { ok: false, version: null, error: message, excluded: [], missing_media: [] };
    }
  }

  // Builds and calendar updates take turns, so a manifest is never written by two at once in this process.
  return {
    build(userId, reason) {
      const result = queue.then(() => run(userId, reason));
      queue = result.catch(() => undefined);
      return result;
    },
    refreshAvailability() {
      const result = queue.then(() => refresh());
      queue = result.catch(() => undefined);
      return result;
    },
    refreshReviews() {
      const result = queue.then(() => refresh());
      queue = result.catch(() => undefined);
      return result;
    },
    refreshRanking() {
      const result = queue.then(() => refresh());
      queue = result.catch(() => undefined);
      return result;
    },
    refreshDepartures() {
      const result = queue.then(() => refresh());
      queue = result.catch(() => undefined);
      return result;
    },
  };
}
