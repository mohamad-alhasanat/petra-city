// Content editing (task 1.3): what each dashboard form may send, the status workflow, and the checks a record
// must pass before it is published. One definition: the API enforces it, the dashboard explains it.
//
// Field and problem messages are codes (`text_required`, `source_missing`…); the dashboard words them.
import { z } from 'zod';
import type { Permission } from './auth.ts';
import { can } from './auth.ts';
import { containsPosition } from './boundary.ts';
import { CONFIDENCE_VALUES, TBD_MARKER } from './content-check.ts';
import { PETRA_DISTRICT } from './district.ts';
import type { Activity, Alert, Amenity, ContentEvent, ContentStatus, Place, Role, SourceType, Trail } from './model.ts';
import {
  ACTIVITY_KINDS,
  ALERT_SEVERITIES,
  ALERT_TYPES,
  AMENITY_TYPES,
  DIFFICULTIES,
  IdSchema,
  NODE_TYPES,
  PLACE_CATEGORIES,
  SHADE_LEVELS,
  SOURCE_TYPES,
  TRAIL_PLACE_ROLES,
} from './model.ts';

// ── Building blocks ─────────────────────────────────────────────────────────────────────────────

/** A field the form left empty arrives as null; text is trimmed. */
function emptyToNull(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(emptyToNull, schema.nullable());

const isBlankText = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.values(value).every((v) => typeof v !== 'string' || v.trim() === ''));

const textObject = (max: number, required: boolean) =>
  z.strictObject({
    en: required
      ? z.string().trim().min(1, 'text_required').max(max, 'text_too_long')
      : z.string().trim().max(max, 'text_too_long'),
    ar: z.string().trim().max(max, 'text_too_long').optional(),
  });
/** Visitor-facing text that must be filled in (only `en` for now). */
const requiredText = (max: number) => textObject(max, true);
/** Visitor-facing text that may stay empty: an empty text is stored as null. */
const optionalText = (max: number) =>
  z.preprocess((value) => (isBlankText(value) ? null : value), textObject(max, false).nullable());

const UrlInput = z.url({ protocol: /^https?$/, error: 'url_invalid' }).max(2048, 'text_too_long');
const DateInput = z.iso.date({ error: 'date_invalid' });
const DateTimeInput = z.iso.datetime({ offset: false, error: 'datetime_invalid' });
const LngInput = z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid');
const LatInput = z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid');
const choice = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { error: 'choice_required' });

/** Provenance, on every form (CLAUDE.md). Drafts may leave it empty; publishing requires it. */
const provenanceInput = {
  source_id: optional(IdSchema),
  source_url: optional(UrlInput),
  verified_by: optional(z.string().max(120, 'text_too_long')),
  last_verified: optional(DateInput),
  confidence: choice(CONFIDENCE_VALUES),
};

const location = { lng: optional(LngInput), lat: optional(LatInput) };

type Refinement = z.core.$RefinementCtx;

/** A location is both numbers or neither. */
function locationComplete(value: { lng: number | null; lat: number | null }, ctx: Refinement) {
  if ((value.lng === null) !== (value.lat === null)) {
    ctx.addIssue({ code: 'custom', path: [value.lng === null ? 'lng' : 'lat'], message: 'location_incomplete' });
  }
}

function endsAfterStart(value: { starts_at: string | null; ends_at: string | null }, ctx: Refinement) {
  if (value.starts_at && value.ends_at && Date.parse(value.ends_at) < Date.parse(value.starts_at)) {
    ctx.addIssue({ code: 'custom', path: ['ends_at'], message: 'ends_before_start' });
  }
}

// ── What each form may send ─────────────────────────────────────────────────────────────────────
// IDs, status and bookkeeping are set by the API. Trail totals are computed from segments (task 1.5).
// Fields that arrive later: photos, audio, hours, event repeats and links between records (1.6), alert scope (1.6).

export const PlaceInputSchema = z
  .strictObject({
    name: requiredText(200),
    summary: optionalText(600),
    description: optionalText(20000),
    category: choice(PLACE_CATEGORIES),
    ...location,
    official_url: optional(UrlInput),
    ticket_info: optionalText(2000),
    ...provenanceInput,
  })
  .superRefine(locationComplete);

export const EventInputSchema = z
  .strictObject({
    title: requiredText(200),
    description: optionalText(20000),
    starts_at: optional(DateTimeInput),
    ends_at: optional(DateTimeInput),
    ...location,
    booking_url: optional(UrlInput),
    price_info: optionalText(2000),
    ...provenanceInput,
  })
  .superRefine((value, ctx) => {
    locationComplete(value, ctx);
    endsAfterStart(value, ctx);
  });

export const ActivityInputSchema = z
  .strictObject({
    title: requiredText(200),
    description: optionalText(20000),
    kind: choice(ACTIVITY_KINDS),
    provider: optional(z.string().max(200, 'text_too_long')),
    duration_min: optional(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(100000, 'number_invalid')),
    ...location,
    booking_url: optional(UrlInput),
    price_info: optionalText(2000),
    ...provenanceInput,
  })
  .superRefine(locationComplete);

export const AmenityInputSchema = z
  .strictObject({
    type: choice(AMENITY_TYPES),
    name: requiredText(200),
    ...location,
    notes: optionalText(2000),
    ...provenanceInput,
  })
  .superRefine(locationComplete);

export const AlertInputSchema = z
  .strictObject({
    type: choice(ALERT_TYPES),
    severity: choice(ALERT_SEVERITIES),
    title: requiredText(200),
    message: requiredText(5000),
    starts_at: optional(DateTimeInput),
    ends_at: optional(DateTimeInput),
    ...provenanceInput,
  })
  .superRefine(endsAfterStart);

export const TrailInputSchema = z.strictObject({
  name: requiredText(200),
  summary: optionalText(600),
  difficulty: optional(choice(DIFFICULTIES)),
  needs_guide: optional(z.boolean()),
  needs_extra_ticket: optional(z.boolean()),
  ...provenanceInput,
});

/**
 * The content types the dashboard edits, in menu order. The key is the table name.
 * `title` is the field shown in lists and in the change log.
 */
export const CONTENT_TYPES = {
  trails: { input: TrailInputSchema, title: 'name', location: false },
  places: { input: PlaceInputSchema, title: 'name', location: true },
  events: { input: EventInputSchema, title: 'title', location: true },
  activities: { input: ActivityInputSchema, title: 'title', location: true },
  amenities: { input: AmenityInputSchema, title: 'name', location: true },
  alerts: { input: AlertInputSchema, title: 'title', location: false },
} as const;

export type ContentType = keyof typeof CONTENT_TYPES;
export const CONTENT_TYPE_NAMES = Object.keys(CONTENT_TYPES) as ContentType[];
export const isContentType = (value: string): value is ContentType => Object.hasOwn(CONTENT_TYPES, value);
export type ContentInput<T extends ContentType> = z.infer<(typeof CONTENT_TYPES)[T]['input']>;

/** The record each content type stores. */
export interface ContentRecords {
  trails: Trail;
  places: Place;
  events: ContentEvent;
  activities: Activity;
  amenities: Amenity;
  alerts: Alert;
}
export type ContentRecord = ContentRecords[ContentType];

/** The fields a form edits, for a content type. */
export const editableFields = (type: ContentType): string[] => Object.keys(CONTENT_TYPES[type].input.shape);

// ── Requests ────────────────────────────────────────────────────────────────────────────────────

/** POST /content/:type (create) and POST /content/:type/:id (save). `data` is checked against the type's input. */
export const CreateContentRequestSchema = z.strictObject({ data: z.unknown() });
export const SaveContentRequestSchema = z.strictObject({
  revision: z.int().min(1),
  data: z.unknown(),
});
/** POST /content/:type/:id/:action. The revision is the one the person saw, so nobody acts on a version they did not see. */
export const ContentActionRequestSchema = z.strictObject({
  revision: z.int().min(1),
  note: optional(z.string().max(1000, 'text_too_long')),
});

export const SourceInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'text_required').max(200, 'text_too_long'),
  type: choice(SOURCE_TYPES),
  url: optional(UrlInput),
  terms_reviewed_at: optional(DateInput),
  notes: optional(z.string().max(5000, 'text_too_long')),
});
export type SourceInput = z.infer<typeof SourceInputSchema>;
export const CreateSourceRequestSchema = z.strictObject({ data: z.unknown() });
/** Sources have no revision number; the time of the version the person saw serves instead. */
export const SaveSourceRequestSchema = z.strictObject({
  updated_at: z.iso.datetime({ offset: false }),
  data: z.unknown(),
});

// ── Status workflow (Q52) ───────────────────────────────────────────────────────────────────────

export const CONTENT_ACTIONS = ['submit', 'withdraw', 'send_back', 'publish', 'discard', 'archive', 'restore'] as const;
export type ContentAction = (typeof CONTENT_ACTIONS)[number];

interface Transition {
  readonly from: readonly ContentStatus[];
  readonly to: ContentStatus;
  readonly permission: Permission;
  /** Only when a published version exists (it is what the record returns to). */
  readonly needsLive?: boolean;
}

/**
 * - submit: an editor sends a draft for review.
 * - withdraw: an editor takes it back to draft.
 * - send_back: the owner returns it to draft, with a note.
 * - publish: the owner publishes (from review, or a draft of his own).
 * - discard: throw away unpublished changes; the record returns to its published version.
 * - archive: the owner takes the record out of the app. Nothing is ever deleted.
 * - restore: the owner brings an archived record back as a draft.
 */
export const TRANSITIONS: Record<ContentAction, Transition> = {
  submit: { from: ['draft'], to: 'in_review', permission: 'content.submit_for_review' },
  withdraw: { from: ['in_review'], to: 'draft', permission: 'content.edit' },
  send_back: { from: ['in_review'], to: 'draft', permission: 'content.publish' },
  publish: { from: ['draft', 'in_review'], to: 'published', permission: 'content.publish' },
  discard: { from: ['draft', 'in_review'], to: 'published', permission: 'content.edit', needsLive: true },
  archive: { from: ['draft', 'in_review', 'published'], to: 'archived', permission: 'content.archive' },
  restore: { from: ['archived'], to: 'draft', permission: 'content.archive' },
};

/** The actions a role may take on a record in this status. `live`: a published version exists. */
export function allowedActions(role: Role, status: ContentStatus, live: boolean): ContentAction[] {
  const actions = CONTENT_ACTIONS.filter((action) => {
    const t = TRANSITIONS[action];
    return t.from.includes(status) && can(role, t.permission) && (!t.needsLive || live);
  });
  // The owner sends back (with a note) rather than withdraws.
  return actions.includes('send_back') ? actions.filter((action) => action !== 'withdraw') : actions;
}

/** Archived records are read-only until restored. Saving a published record makes a draft of the change. */
export const canEdit = (role: Role, status: ContentStatus): boolean =>
  status !== 'archived' && can(role, 'content.edit');

// ── Checks before publishing ────────────────────────────────────────────────────────────────────

export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

export interface PublishContext {
  /** The type of the record's source, or null when it has none. */
  readonly sourceType: SourceType | null;
  /** Trails only: how many segments the trail has. */
  readonly segmentCount?: number;
  /** Trails only: some point of the route lies outside Petra District. */
  readonly routeOutside?: boolean;
}

function findTbd(value: unknown, path: string, found: FieldProblem[]) {
  if (typeof value === 'string') {
    if (value.includes(TBD_MARKER)) found.push({ field: path, message: 'tbd_present' });
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => findTbd(item, `${path}.${i}`, found));
  } else if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) findTbd(item, `${path}.${key}`, found);
  }
}

const isBlank = (value: unknown) => value === null || value === undefined || value === '';

/**
 * True when a record's location (if it has one) lies inside Petra District or on its line (CLAUDE.md: scope).
 * Records without a location are not outside.
 */
export function locationInDistrict(record: Readonly<Record<string, unknown>>): boolean {
  const { lng, lat } = record;
  if (typeof lng !== 'number' || typeof lat !== 'number') return true;
  return containsPosition(PETRA_DISTRICT, [lng, lat]);
}

/**
 * Why a record cannot be published yet; empty when it can. The full content-pack checks follow in task 1.7.
 *
 * Alerts are safety: they are never blocked by these content rules (docs/DATA_MODEL.md → alerts).
 */
export function publishProblems(
  type: ContentType,
  record: Readonly<Record<string, unknown>>,
  context: PublishContext,
): FieldProblem[] {
  if (type === 'alerts') return [];
  const problems: FieldProblem[] = [];
  if (isBlank(record.source_id)) problems.push({ field: 'source_id', message: 'source_missing' });
  // A field recording has no web page; every other source needs the link to the page the fact came from.
  if (isBlank(record.source_url) && context.sourceType !== 'field') {
    problems.push({ field: 'source_url', message: 'source_url_missing' });
  }
  if (isBlank(record.verified_by)) problems.push({ field: 'verified_by', message: 'verified_by_missing' });
  if (isBlank(record.last_verified)) problems.push({ field: 'last_verified', message: 'last_verified_missing' });
  // A place or a service without a location cannot be shown on the map.
  if ((type === 'places' || type === 'amenities') && isBlank(record.lng)) {
    problems.push({ field: 'lng', message: 'location_missing' });
  }
  // Everything in the app lies inside Petra District.
  if (!locationInDistrict(record)) problems.push({ field: 'lng', message: 'outside_boundary' });
  if (type === 'events' && isBlank(record.starts_at) && isBlank(record.recurrence)) {
    problems.push({ field: 'starts_at', message: 'starts_at_missing' });
  }
  if (type === 'trails' && (context.segmentCount ?? 0) === 0) {
    problems.push({ field: 'segments', message: 'segments_missing' });
  }
  if (type === 'trails' && context.routeOutside) problems.push({ field: 'segments', message: 'outside_boundary' });
  for (const field of editableFields(type)) findTbd(record[field], field, problems);
  return problems;
}

// ── Answers ─────────────────────────────────────────────────────────────────────────────────────

/** GET /content/:type → one line per record. */
export interface ContentListItem {
  readonly id: string;
  readonly title: string;
  readonly status: ContentStatus;
  /** A published version is in the app (or will be, at the next content pack). */
  readonly live: boolean;
  readonly confidence: (typeof CONFIDENCE_VALUES)[number];
  readonly last_verified: string | null;
  readonly updated_at: string;
  readonly updated_by_name: string | null;
}

/** GET /content/:type/:id */
export interface ContentDetail<T extends ContentType = ContentType> {
  readonly record: ContentRecords[T];
  readonly live: boolean;
  readonly created_by_name: string | null;
  readonly updated_by_name: string | null;
  /** What still stops publishing, for the version that is saved. */
  readonly problems: readonly FieldProblem[];
  /** The status actions the signed-in person may take now. */
  readonly actions: readonly ContentAction[];
  readonly editable: boolean;
}

/** GET /content/summary → how many records of each type are in each status. */
export type ContentSummary = Record<ContentType, Partial<Record<ContentStatus, number>>>;

/** GET /audit → one line of the change log. */
export interface ChangeLogEntry {
  readonly id: number;
  readonly at: string;
  readonly user_name: string | null;
  readonly action: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  /** The record's current title, when it still exists. */
  readonly title: string | null;
  /** For a save: which fields changed. */
  readonly fields: readonly string[];
  readonly note: string | null;
}

// ── Trail points and segments (task 1.5b) ───────────────────────────────────────────────────────
// Their shape comes from the route import (1.5a); here only their details are edited.

/** A point of the path network: what it is (stairs, viewpoint, safe high ground…), its name and notes. */
export const NodeInputSchema = z.strictObject({
  type: choice(NODE_TYPES),
  name: optionalText(200),
  notes: optionalText(2000),
  ...provenanceInput,
});
export type NodeInput = z.infer<typeof NodeInputSchema>;

/**
 * A segment's details. Length is measured from the line, never typed. Ascent and descent start from the elevation
 * model (needs check); a value typed here replaces it (Q12: Mohamad confirms or corrects).
 */
export const EdgeInputSchema = z.strictObject({
  steps_count: optional(z.int({ error: 'number_invalid' }).min(0, 'number_invalid').max(100000, 'number_invalid')),
  difficulty: optional(choice(DIFFICULTIES)),
  shade: optional(choice(SHADE_LEVELS)),
  stroller_ok: optional(z.boolean()),
  ascent_m: optional(z.number({ error: 'number_invalid' }).min(0, 'number_invalid').max(5000, 'number_invalid')),
  descent_m: optional(z.number({ error: 'number_invalid' }).min(0, 'number_invalid').max(5000, 'number_invalid')),
  notes: optionalText(2000),
  ...provenanceInput,
});
export type EdgeInput = z.infer<typeof EdgeInputSchema>;

export const PartSaveRequestSchema = z.strictObject({ revision: z.int().min(1), data: z.unknown() });
export const RevisionRequestSchema = z.strictObject({ revision: z.int().min(1) });

/** Add a point on a segment, where the editor clicked (the segment is split there). */
export const SplitEdgeRequestSchema = z.strictObject({
  revision: z.int().min(1),
  at: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  type: choice(NODE_TYPES),
});

/** Owner only (Q52): close a segment for now, with a reason; open again later. */
export const CloseSegmentRequestSchema = z.strictObject({
  reason: requiredText(500),
  ends_at: optional(DateTimeInput),
});

export const TrailPlaceRequestSchema = z.strictObject({
  place_id: IdSchema,
  role: choice(TRAIL_PLACE_ROLES),
});

/** GET /trails/:id/places */
export interface TrailPlaceLink {
  readonly place_id: string;
  readonly role: (typeof TRAIL_PLACE_ROLES)[number];
  readonly title: string;
  readonly status: ContentStatus;
}

/** A closure as the editor sees it. */
export interface ClosureView {
  readonly id: string;
  readonly reason: string;
  readonly starts_at: string;
  readonly ends_at: string | null;
  readonly reopened_at: string | null;
  readonly created_by_name: string | null;
  /** Closed right now. */
  readonly active: boolean;
}

/** GET /trail-nodes/:id and /trail-edges/:id: the record and the trails that use it. */
export interface TrailPartDetail<T> {
  readonly record: T;
  readonly trails: readonly { readonly id: string; readonly title: string }[];
  readonly closures?: readonly ClosureView[];
}
