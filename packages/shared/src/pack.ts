// The content pack (task 1.7): what the visitor app downloads when online and uses offline (CLAUDE.md → Architecture).
//
//   content/manifest.json              the current version and every file, with its fingerprint (never cached)
//   content/v{n}/{name}.json           one file per kind of record: { "version": n, "records": [...] } (never changes)
//   content/v{n}/availability-{sha}.json  the providers' calendars (B2, Q93): written again, under a new name, each
//                                      time a day changes, with the manifest pointing to it (no new version)
//   content/v{n}/reviews-{sha}.json    visitors' reviews (D1): the same way, each time a review changes
//   content/v{n}/ranking-{sha}.json    the Petra City order's parts (Stage F1, Q170): the same way, each time a
//                                      listing, a review or a provider's answer to a booking changes
//   content/v{n}/departures-{sha}.json the new Driver's shared departures (Stage H3): the same way, each time one is
//                                      added, cancelled or decided at its deadline (seats left are read live)
//   content/media/{sha256}.{ext}       photos and audio, stored once by fingerprint (Q34; never changes)
//
// The app reads the manifest and downloads only files whose fingerprint it does not have yet. Every URL is built from
// CONTENT_BASE_URL. Records are each record's published copy (Q55): a change waiting for review never reaches the app.
import type { LocalizedText } from './model.ts';
import type { Position } from './geo.ts';

/** Raised when the pack's shape changes in a way an older app cannot read. */
export const PACK_SCHEMA = 1;

/** The files of a version, in this order. Records are the published copies; closures and alerts apply at once. */
export const PACK_FILES = [
  'places',
  'events',
  'activities',
  'amenities',
  'offers',
  'alerts',
  'trails',
  /** High ground marked on the dashboard's Safe points page (Q139, Q22): the map's Safe points layer. */
  'safe_points',
  'network',
  'closures',
  /** The choice lists' words (Q88). */
  'options',
  /** The app's visuals Mohamad set in the dashboard: slot → photo. */
  'visuals',
  /** The providers' calendars (B2): days sold out or not operating, applied at once (Q93). */
  'availability',
  /** The providers' approved business profiles (B3, Q95): the "Hosted by" card and the provider's page. */
  'hosts',
  /** Visitors' reviews of providers' listings (D1, Q122–Q125): written again whenever a review changes. */
  'reviews',
  /**
   * The Petra City order's parts of each listing on the five provider pages (Stage F1, Q170): guest rating, quality,
   * reliability in steps of 5%, and the first publish. Written again with the reviews and the calendar. App builds made
   * before keep it unread and stay A to Z.
   */
  'ranking',
  /**
   * The new Driver's shared departures (Stage H3): each live listing's coming departures, applied at once (Q332 A).
   * Written again whenever one is added, cancelled or decided; the seats and bags left are read live when booking. App
   * builds made before keep it unread.
   */
  'departures',
  /**
   * Petra City's settings the app reads (Stage F8): the pin stays' distances are measured from (Q228), when set. App
   * builds made before keep it unread.
   */
  'settings',
  'media',
] as const;
export type PackFileName = (typeof PACK_FILES)[number];

export interface PackFileEntry {
  readonly name: PackFileName;
  readonly url: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly records: number;
}

export interface PackMediaEntry {
  readonly id: string;
  readonly kind: 'image' | 'audio';
  readonly url: string;
  readonly sha256: string;
  readonly mime: string;
  readonly bytes: number;
}

/** content/manifest.json */
export interface PackManifest {
  readonly schema: typeof PACK_SCHEMA;
  readonly version: number;
  readonly built_at: string;
  readonly files: readonly PackFileEntry[];
  /** Every photo and recording the records use. Audio is an optional download (CLAUDE.md). */
  readonly media: readonly PackMediaEntry[];
}

/** Where a fact comes from, as the app may show it ("Last verified …"). Who checked it stays in the dashboard. */
export interface PackProvenance {
  readonly source: { readonly name: string; readonly type: string } | null;
  readonly source_url: string | null;
  readonly last_verified: string | null;
  readonly confidence: 'confirmed' | 'needs_check';
}

/** A record in a pack file: its published fields, its location as [lng, lat], and its provenance. */
export type PackRecord = PackProvenance & {
  readonly id: string;
  readonly published_at: string | null;
  readonly location?: Position | null;
  readonly [field: string]: unknown;
};

/** A segment of the path network (network.json → edges), as it was when its trail was last published. */
export interface PackEdge {
  readonly id: string;
  readonly from_node_id: string;
  readonly to_node_id: string;
  readonly geometry: { readonly type: 'LineString'; readonly coordinates: readonly Position[] };
  readonly length_m: number | null;
  readonly ascent_m: number | null;
  readonly descent_m: number | null;
  readonly steps_count: number | null;
  readonly difficulty: string | null;
  readonly shade: string | null;
  readonly stroller_ok: boolean | null;
  readonly notes: LocalizedText | null;
}

/** A point of the path network (network.json → nodes). */
export interface PackNode {
  readonly id: string;
  readonly type: string;
  readonly name: LocalizedText | null;
  readonly notes: LocalizedText | null;
  readonly location: Position;
  readonly elevation_m: number | null;
  readonly photo_media_id: string | null;
}

/** A segment closed now (closures.json): it applies from the next pack, without waiting for review. */
export interface PackClosure {
  readonly id: string;
  readonly edge_id: string;
  readonly reason: LocalizedText;
  readonly starts_at: string;
  readonly ends_at: string | null;
}

/** A photo or recording's details (media.json). */
export interface PackMedia {
  readonly id: string;
  readonly kind: 'image' | 'audio';
  readonly width: number | null;
  readonly height: number | null;
  readonly duration_s: number | null;
  readonly alt: LocalizedText | null;
  readonly credit: string | null;
  readonly origin: 'real_photo' | 'ai_generated';
  /** Whether a generated image resembles a real landmark. Recorded only: no label is shown (Mohamad, 2026-11-05, Q38). */
  readonly artistic_label: boolean;
}

/** Why a published record was left out of a pack (the dashboard puts the rule into words). */
export interface PackExclusion {
  readonly type: string;
  readonly id: string;
  readonly title: string;
  readonly reasons: readonly { readonly rule: string; readonly detail: string }[];
}

/** The answer after a pack is built (or could not be). */
export interface PackResult {
  readonly ok: boolean;
  readonly version: number | null;
  /** Why the pack could not be built (ok: false). */
  readonly error: string | null;
  readonly excluded: readonly PackExclusion[];
  /** Files that could not be copied into the pack (missing from the uploads folder). */
  readonly missing_media: readonly string[];
}

/** GET /content-pack */
export interface PackStatus {
  readonly current: {
    readonly version: number;
    readonly built_at: string;
    readonly built_by: string | null;
    readonly manifest_url: string;
    readonly files: readonly PackFileEntry[];
    readonly media: number;
    readonly bytes: number;
    readonly excluded: readonly PackExclusion[];
    readonly missing_media: readonly string[];
  } | null;
  readonly versions: readonly {
    readonly version: number;
    readonly status: 'building' | 'published' | 'failed';
    readonly at: string;
    readonly by: string | null;
    readonly bytes: number | null;
    readonly notes: string | null;
  }[];
}

/** A trail's route in a pack record's published copy: its segments in walking order, and their segments and points. */
export interface PackRoute {
  readonly segments: readonly { readonly edge_id: string; readonly direction: 'forward' | 'reverse' }[];
  readonly edges: readonly PackEdge[];
  readonly nodes: readonly PackNode[];
}

/** GET /content/:type/:id/preview (task 1.8): the current saved version, as the app would get it if published now. */
export interface PackPreview {
  readonly record: PackRecord;
  /** Why it would be left out of the app (the content pack's checks); empty when it would go in. */
  readonly issues: readonly { readonly rule: string; readonly detail: string }[];
  /** Its photos and recordings, with addresses only signed-in editors can open (drafts are private). */
  readonly media: readonly (PackMedia & { readonly url: string })[];
  readonly route: PackRoute | null;
  /** Closures active now on the trail's segments. */
  readonly closures: readonly PackClosure[];
  /** A trail's linked places, with their names. */
  readonly places: readonly { readonly id: string; readonly title: string; readonly role: string }[];
}

/**
 * A live listing's coming shared departures in the content pack (Stage H3; departures-{sha}.json): open for seats
 * until their deadline, or running. Their seats and bags left are read live (GET /bookings/departures).
 */
export interface PackDepartures {
  /** The listing's id. */
  readonly id: string;
  readonly listing_id: string;
  readonly departures: readonly PackDeparture[];
}

export interface PackDeparture {
  readonly id: string;
  readonly route_id: string;
  readonly day: string;
  readonly start_time: string;
  readonly starts_at: string;
  readonly ends_at: string;
  readonly min_passengers: number;
  readonly decide_hours: number;
  readonly decides_at: string;
  readonly status: 'scheduled' | 'runs';
}
