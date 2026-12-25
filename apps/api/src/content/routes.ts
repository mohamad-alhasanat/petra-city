// Content editing (task 1.3): lists, records, saving and the status workflow, plus sources and the change log.
//
//   GET  /content/summary              how many records of each type (and each place category, service type) are in
//                                      each status
//   GET  /content/:type                one line per record (newest change first), with its category or type
//   POST /content/:type                create a draft
//   GET  /content/:type/:id            one record, with what stops publishing and the actions allowed now
//   POST /content/:type/:id            save (needs the revision the person saw)
//   POST /content/:type/:id/delete     delete permanently (owner; Q90: there is no archive)
//   POST /content/:type/:id/:action    submit, withdraw, send_back, publish, discard
//   GET  /sources                      every source
//   POST /sources                      add a source
//   GET  /sources/:id                  one source
//   POST /sources/:id                  save a source (needs the updated_at the person saw)
//   GET  /audit                        the change log, newest first (?before=<id> for older lines)
//
// Rules (Q52, Q55, Q90): editors draft and send for review; only the owner publishes, sends back and deletes.
// Saving a published record makes a draft of the change; the published copy (published_data) stays in the
// app until the change is published. Every change is written to the change log.
//
// A service provider's listing or offer (M2) is a record like any other, with its provider shown. Sending it back
// keeps the reason for the provider (review_note); publishing or sending back emails them.
import express from 'express';
import type { Request, Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  CONTENT_ACTIONS,
  CONTENT_STATUSES,
  CONTENT_TYPES,
  CONTENT_TYPE_NAMES,
  ContentActionRequestSchema,
  RevisionRequestSchema,
  CreateContentRequestSchema,
  CreateSourceRequestSchema,
  MAX_PINS,
  SaveContentRequestSchema,
  SaveRouteRequestSchema,
  SaveSourceRequestSchema,
  SourceInputSchema,
  TRANSITIONS,
  allowedActions,
  availabilityId,
  can,
  canEdit,
  categoryOf,
  editableFields,
  groupFieldOf,
  isContentType,
  isOwnedType,
  isBookedService,
  isRoutesService,
  roomPhotosIn,
  stayOf,
  stayPrice,
  transportOf,
  transportPrice,
  kindListOf,
  TOUR_GUIDE_KIND,
  OWNED_CONTENT_TYPES,
  isUlid,
  newId,
  OFFER_PLACE_CATEGORIES,
  isListingType,
  isRankedCategory,
  listingFromRecord,
  listingQuality,
  payoutNumber,
  petraDate,
  publishProblems,
} from '@petra-city/shared';
import type {
  ChangeLogEntry,
  ContentAction,
  ContentDetail,
  ContentListItem,
  ContentRecord,
  ContentStatus,
  ContentSummary,
  ContentType,
  ElevationGrid,
  FieldProblem,
  ListingOwner,
  ListingRank,
  ListingToReview,
  ListingsToReviewView,
  NotificationTarget,
  OptionList,
  LocalizedText,
  QualityLevel,
  RecommendedPick,
  Role,
  RouteSaveSummary,
  Source,
  SourceType,
  TourAnswers,
  Trail,
  ExperienceAnswers,
  StayAnswers,
  RestaurantAnswers,
} from '@petra-city/shared';
import type { z } from 'zod';
import { listingPublished, listingSentBack } from '../accounts/emails.ts';
import { notifyProvider } from '../accounts/notifications.ts';
import type { Storage } from '../storage/types.ts';
import { emailCancelledBookings } from '../bookings/routes.ts';
import { departureSaveProblems } from '../bookings/departures.ts';
import { bookedRoomProblems } from '../bookings/stays.ts';
import { deleteFiles, deleteRecord, logDeleted } from './delete.ts';
import { optionValues } from './options.ts';
import { answersKnownProblems } from './tour.ts';
import { restaurantKnownProblems } from './restaurants.ts';
import { stayKnownProblems } from './stays.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission, requireUser } from '../auth/guard.ts';
import { readBody, sendError, validate } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { documentsBlockPublish } from '../providers/documents.ts';
import { pausedProviderIds, providerPaused } from '../providers/paused.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { isGalleryType, recordMedia } from './media.ts';
import { liveListings, snapshotFor } from './pack.ts';
import { listingRanks } from './ranking.ts';
import { markedDays } from './availability.ts';
import type { PackBuilder } from './pack.ts';
import { RouteError, networkView, routeFacts, saveRoute, trailRoute } from './network-store.ts';
import { canonical, fromRow, isTimeColumn, parseJson, toRow } from './rows.ts';

/** A provider's own changes to a listing or offer that count as sending it (providers/listings.ts). */
const PROVIDER_CHANGES = [
  'listing.send',
  'listing.create',
  'listing.update',
  'listing.photo_add',
  'listing.photo_remove',
] as const;

export interface ContentDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** The district elevation file (Q57), for trail ascent and descent; null when missing. */
  readonly elevation?: ElevationGrid | null;
  /** Builds the content pack after publishing (task 1.7); null when no content store is set. */
  readonly pack?: PackBuilder | null;
  /** Tells a provider their listing was published or sent back (M2); null when MAIL_FROM is not set. */
  readonly mailer?: Mailer | null;
  /** The private uploads, where a deleted record's photos and recordings are deleted from (Q90). */
  readonly uploads?: Storage | null;
}

/** More records than this per type is far beyond Petra's content; the list stays one page. */
const LIST_LIMIT = 2000;

/** Where each content type keeps its photos (places: the gallery role; experiences and services since M2.4). */
const PHOTO_LINKS: Partial<Record<ContentType, { table: string; column: string; gallery?: boolean }>> = {
  places: { table: 'place_media', column: 'place_id', gallery: true },
  activities: { table: 'activity_media', column: 'activity_id' },
  amenities: { table: 'amenity_media', column: 'amenity_id' },
};

/** A listing's details kept as lists of a choice list's values (B1, Q96). */
const LIST_FIELDS: readonly (readonly [string, OptionList])[] = [
  ['included', 'included_item'],
  ['not_included', 'included_item'],
  ['languages', 'language'],
];
const CHANGE_LOG_PAGE = 50;
/** What editors see in the change log: content and sources (not the owner's user management). */
const EDITOR_LOG_TYPES = [...CONTENT_TYPE_NAMES, 'sources', 'trail_nodes', 'trail_edges', 'media', 'stale_check'];

type Values = Record<string, unknown>;

const titleOf = (value: unknown): string => {
  const text = parseJson(value) as LocalizedText | null;
  return text?.en ?? '';
};

/** A provider's listing they are still writing (B1): saved, not sent for review yet. */
const providerDraft = (record: object): boolean => (record as { provider_draft?: unknown }).provider_draft === true;

const pick = (values: Readonly<Values>, keys: readonly string[]): Values =>
  Object.fromEntries(keys.filter((key) => key in values).map((key) => [key, values[key]]));

export function contentRoutes({
  db,
  now,
  elevation = null,
  pack = null,
  mailer = null,
  uploads = null,
}: ContentDependencies): Router {
  const router = express.Router();

  function typeParam(req: Request, res: Response): ContentType | null {
    const type = String(req.params.type ?? '');
    if (isContentType(type)) return type;
    sendError(res, 404, 'not_found');
    return null;
  }

  async function load(type: ContentType, id: string): Promise<ContentRecord | null> {
    if (!isUlid(id)) return null;
    const row = (await db(type).where({ id }).first()) as Values | undefined;
    return row ? fromRow<ContentRecord>(type, row) : null;
  }

  async function userNames(ids: readonly (string | null)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((id): id is string => id !== null))];
    if (unique.length === 0) return new Map();
    const rows = (await db('users').whereIn('id', unique).select('id', 'name')) as { id: string; name: string }[];
    return new Map(rows.map((row) => [row.id, row.name]));
  }

  /** The providers who own these records (M2), by provider id; their contact only for the owner (`withContact`). */
  async function owners(
    ids: readonly (string | null | undefined)[],
    withContact = false,
  ): Promise<Map<string, ListingOwner & { email: string }>> {
    const unique = [...new Set(ids.filter((id): id is string => typeof id === 'string'))];
    if (unique.length === 0) return new Map();
    const rows = (await db('providers')
      .join('accounts', 'accounts.id', 'providers.account_id')
      .whereIn('providers.id', unique)
      .select(
        'providers.id',
        'providers.business_name',
        'providers.category',
        'providers.status',
        'providers.phone',
        'providers.whatsapp',
        'accounts.name as account_name',
        'accounts.email as account_email',
      )) as (Omit<ListingOwner, 'contact'> & {
      phone: string;
      whatsapp: string | null;
      account_name: string;
      account_email: string;
    })[];
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          business_name: row.business_name,
          category: row.category,
          status: row.status,
          contact: withContact
            ? {
                phone: row.phone,
                whatsapp: row.whatsapp,
                account_name: row.account_name,
                account_email: row.account_email,
              }
            : null,
          email: row.account_email,
        },
      ]),
    );
  }

  /** A provider as the dashboard shows them (without the email kept for telling them). */
  const ownerView = ({ email: _email, ...owner }: ListingOwner & { email: string }): ListingOwner => owner;

  const providerIdOf = (record: ContentRecord): string | null =>
    ((record as unknown as Values).provider_id as string | null | undefined) ?? null;

  /** Every live listing's place in the Petra City order of its page (Stage F2, Q181), by `type:id`. */
  async function ranksNow(): Promise<Map<string, ListingRank>> {
    return listingRanks(db, await liveListings(db, now()), now());
  }

  /**
   * The other listings of a listing's page ticked Recommended, as they are now in the dashboard (Stage F2), A to Z; null
   * when it is not on one of the five provider pages. Only listings count: an event's tick is for Explore's row.
   */
  async function picksOf(type: ContentType, id: string | null, record: Values): Promise<RecommendedPick[] | null> {
    if (!isListingType(type)) return null;
    const page = categoryOf(type, record);
    if (!isRankedCategory(page)) return null;
    const group = groupFieldOf(type);
    const rows = (await db(type)
      .where({ recommended: true })
      .select(
        'id',
        `${CONTENT_TYPES[type].title} as title`,
        group ? { list_group: group } : db.raw('null as list_group'),
      )) as Values[];
    return rows
      .filter((row) => String(row.id) !== id && categoryOf(type, group ? { [group]: row.list_group } : {}) === page)
      .map((row) => ({ type, id: String(row.id), title: titleOf(row.title) }))
      .sort((a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  }

  /**
   * At most 3 Recommended picks per provider page (Stage F2, Q171): a save that newly ticks Recommended is refused
   * while 3 other listings of its page are ticked, naming them. A tick already there stays, and unticking always works.
   * Answers true when it refused.
   */
  async function picksFull(
    type: ContentType,
    id: string | null,
    data: Values,
    before: Values | null,
    res: Response,
  ): Promise<boolean> {
    if (data.recommended !== true || before?.recommended === true) return false;
    const picks = await picksOf(type, id, { ...(before ?? {}), ...data });
    if (picks === null || picks.length < MAX_PINS) return false;
    sendError(res, 400, 'invalid_request', { fields: [{ field: 'recommended', message: 'recommended_full' }], picks });
    return true;
  }

  /**
   * Tells a provider about Mohamad's decision on their listing or offer: in the app's inbox (B4) and by email. A failed
   * email never stops the action.
   */
  async function tellProvider(type: ContentType, record: ContentRecord, action: ContentAction, note: string | null) {
    const providerId = providerIdOf(record);
    if (!providerId || (action !== 'publish' && action !== 'send_back')) return;
    const title = titleOf((record as unknown as Values)[CONTENT_TYPES[type].title]);
    const offer = type === 'offers';
    await notifyProvider(
      db,
      providerId,
      {
        kind:
          action === 'publish'
            ? offer
              ? 'offer_live'
              : 'listing_live'
            : offer
              ? 'offer_sent_back'
              : 'listing_sent_back',
        subject: title,
        note: action === 'send_back' ? note : null,
        target_type: type as NotificationTarget,
        target_id: record.id,
      },
      now(),
    );
    if (!mailer) return;
    const owner = (await owners([providerId])).get(providerId);
    if (!owner) return;
    const message =
      action === 'publish' ? listingPublished(owner.email, title) : listingSentBack(owner.email, title, note ?? '');
    try {
      await mailer(message);
    } catch (error) {
      console.error('Listing decision email not sent:', error);
    }
  }

  async function sourceType(id: string | null): Promise<SourceType | null> {
    if (!id) return null;
    const row = (await db('sources').where({ id }).first('type')) as { type: SourceType } | undefined;
    return row?.type ?? null;
  }

  async function offerFacts(record: Values): Promise<{ providerLive: boolean; today: string }> {
    const [table, id] =
      typeof record.activity_id === 'string' ? ['activities', record.activity_id] : ['places', record.place_id];
    const provider =
      typeof id === 'string' ? await db(table).where({ id }).whereNotNull('published_data').first('id') : undefined;
    return { providerLive: provider !== undefined, today: petraDate(new Date()) };
  }

  async function problemsFor(type: ContentType, record: ContentRecord): Promise<FieldProblem[]> {
    // Trails: how many segments, and whether the route leaves the district.
    const route = type === 'trails' ? await routeFacts(db, record.id) : {};
    // Places, experiences and services: the gallery in order, for the photo checks (task 1.6; M2.4).
    const gallery = isGalleryType(type)
      ? {
          gallery: (await recordMedia(db, type, record.id)).gallery.map((m) => ({
            origin: m.origin,
            hasAlt: m.alt.trim() !== '',
          })),
        }
      : {};
    // Offers: whether the provider is in the app, and today's date in Petra (an ended offer is not published).
    const offer = type === 'offers' ? await offerFacts(record as unknown as Values) : {};
    // A provider's listing on Tour Guides, Transportation or Accommodation: a checked licence document first (Stage F6).
    const values = record as unknown as Values;
    const documents =
      isListingType(type) && typeof values.provider_id === 'string'
        ? {
            documentsMissing: await documentsBlockPublish(
              db,
              values.provider_id,
              values.published_data !== null,
              now(),
            ),
          }
        : {};
    return publishProblems(type, values, {
      sourceType: await sourceType(record.source_id),
      ...route,
      ...gallery,
      ...offer,
      ...documents,
    });
  }

  async function ownerOf(providerId: string, role: Role): Promise<ListingOwner | null> {
    const found = (await owners([providerId], can(role, 'providers.review'))).get(providerId);
    return found ? ownerView(found) : null;
  }

  async function detail(type: ContentType, record: ContentRecord, role: Role): Promise<ContentDetail> {
    const names = await userNames([record.created_by, record.updated_by]);
    const live = record.published_data !== null;
    // A provider still writing it (B1): nothing to decide until they send it.
    const writing = providerDraft(record);
    const providerId = providerIdOf(record);
    return {
      record,
      live,
      out_of_app: live && providerId !== null && (await providerPaused(db, providerId, now())),
      provider: providerId ? await ownerOf(providerId, role) : null,
      created_by_name: record.created_by ? (names.get(record.created_by) ?? null) : null,
      updated_by_name: record.updated_by ? (names.get(record.updated_by) ?? null) : null,
      problems: await problemsFor(type, record),
      actions: writing ? [] : allowedActions(role, record.status, live),
      can_delete: can(role, 'content.delete'),
      editable: canEdit(role, record.status),
      // The days its provider marked in the calendar (B2), from today in Petra.
      availability: isListingType(type) ? await markedDays(db, type, record.id, petraDate(now())) : null,
      // Its place on its page as visitors see it now, and the page's other Recommended picks (Stage F2).
      rank: isListingType(type) && live ? ((await ranksNow()).get(availabilityId(type, record.id)) ?? null) : null,
      picks: await picksOf(type, record.id, record as unknown as Values),
    };
  }

  /** The form's fields, checked against the type's input schema. Times are normalized to full ISO. */
  function readInput(type: ContentType, data: unknown, res: Response): Values | null {
    const input = validate(CONTENT_TYPES[type].input as z.ZodType<Values>, data, res);
    if (!input) return null;
    for (const [key, value] of Object.entries(input)) {
      if (typeof value === 'string' && isTimeColumn(type, key)) input[key] = new Date(value).toISOString();
    }
    // A place to stay with its room types (Stage F8) is priced from its cheapest one per night (Q225), as the app sends it.
    if (type === 'places' && input.category === 'accommodation') {
      const answers = stayOf(input);
      if (answers) {
        const price = stayPrice(answers);
        input.price_fils = price?.price_fils ?? null;
        input.price_unit = price?.price_unit ?? null;
      }
    }
    // A transport trip visitors book (Stage F7) is priced from its cheapest vehicle, as the app sends it (listings.ts).
    if (type === 'amenities' && input.type === 'transport') {
      const answers = transportOf(input);
      const price = transportPrice(answers);
      if (isRoutesService(answers?.service)) {
        // The new Driver (Stage H), as the app sends it: priced from its cheapest whole car, else its cheapest seat;
        // booked in its working hours, up to the pickup (Q338), and confirmed at once (Q329).
        Object.assign(input, {
          price_fils: price?.price_fils ?? null,
          price_unit: price?.price_unit ?? null,
          booking_timing: 'opening_hours',
          start_times: null,
          book_until_hours: 0,
          instant_confirm: true,
        });
      } else if (isBookedService(answers?.service)) {
        input.price_fils = price?.price_fils ?? null;
        input.price_unit = price?.price_unit ?? null;
      } else {
        // Not booked in the app: no booking rules.
        Object.assign(input, {
          booking_timing: null,
          start_times: null,
          book_until_hours: null,
          instant_confirm: false,
        });
      }
    }
    return input;
  }

  /**
   * Links to other records (a place, an experience, alert trails and segments) must point at records that exist (task
   * 1.6). An offer comes from a restaurant or a place to stay, or from an experience (Q75).
   */
  async function linksKnown(type: ContentType, data: Values, res: Response, id?: string): Promise<boolean> {
    if (!(await optionsKnown(type, data, res, id))) return false;
    if (!(await sourceKnown(data.source_id, res))) return false;
    if (typeof data.place_id === 'string') {
      const found = (await db('places').where({ id: data.place_id }).first('category')) as
        { category: string } | undefined;
      if (!found) {
        sendError(res, 400, 'invalid_request', { fields: [{ field: 'place_id', message: 'place_unknown' }] });
        return false;
      }
      if (type === 'offers' && !(OFFER_PLACE_CATEGORIES as readonly string[]).includes(found.category)) {
        sendError(res, 400, 'invalid_request', { fields: [{ field: 'place_id', message: 'offer_place_category' }] });
        return false;
      }
    }
    if (typeof data.activity_id === 'string') {
      const found = await db('activities').where({ id: data.activity_id }).first('id');
      if (!found) {
        sendError(res, 400, 'invalid_request', { fields: [{ field: 'activity_id', message: 'experience_unknown' }] });
        return false;
      }
    }
    // A photo set on the record itself (a safe point's, Q139): one that was uploaded, and an image.
    if (typeof data.photo_media_id === 'string') {
      const photo = (await db('media').where({ id: data.photo_media_id }).first('kind')) as
        { kind: string } | undefined;
      if (!photo || photo.kind !== 'image') {
        const message = photo ? 'media_wrong_kind' : 'media_unknown';
        sendError(res, 400, 'invalid_request', { fields: [{ field: 'photo_media_id', message }] });
        return false;
      }
    }
    const scope = data.scope as { trails?: string[]; edges?: string[] } | undefined;
    if (scope?.trails || scope?.edges) {
      const trails = scope.trails ?? [];
      const edges = scope.edges ?? [];
      const foundTrails = trails.length
        ? ((await db('trails').whereIn('id', trails).count({ n: '*' }).first()) as { n: number })
        : { n: 0 };
      const foundEdges = edges.length
        ? ((await db('trail_edges').whereIn('id', edges).count({ n: '*' }).first()) as { n: number })
        : { n: 0 };
      if (Number(foundTrails.n) !== new Set(trails).size || Number(foundEdges.n) !== new Set(edges).size) {
        sendError(res, 400, 'invalid_request', { fields: [{ field: 'scope', message: 'scope_unknown' }] });
        return false;
      }
    }
    return true;
  }

  /**
   * Values of open choice lists exist in their list (Q88): an experience's kind, a price unit, and a place's or
   * service's type (cleared when its category has no such list).
   */
  async function optionsKnown(type: ContentType, data: Values, res: Response, id?: string): Promise<boolean> {
    const problems: FieldProblem[] = [];
    const check = async (field: string, list: OptionList | null) => {
      const value = data[field];
      if (value === null || value === undefined) return;
      if (!list) {
        data[field] = null;
        return;
      }
      if (!(await optionValues(db, list)).has(String(value))) problems.push({ field, message: 'choice_required' });
    };
    // A tour guide's tour carries the Tour Guides mark, which is not an experience type (Q149).
    if (type === 'activities' && data.kind !== TOUR_GUIDE_KIND) await check('kind', 'activity_kind');
    // A place's or service's types (Part 5, Q144 B): each in its list; `kind` is the first, for app builds made before.
    const checkKinds = async (list: OptionList | null) => {
      const sent = Array.isArray(data.kinds)
        ? (data.kinds as unknown[]).map(String)
        : typeof data.kind === 'string'
          ? [data.kind]
          : [];
      const kinds = [...new Set(sent)];
      if (!list) {
        data.kind = null;
        data.kinds = null;
        return;
      }
      const known = await optionValues(db, list);
      if (kinds.some((k) => !known.has(k))) problems.push({ field: 'kinds', message: 'choice_required' });
      data.kinds = kinds.length > 0 ? kinds : null;
      data.kind = kinds[0] ?? null;
    };
    if (type === 'places') await checkKinds(kindListOf('places', data.category as string));
    if (type === 'amenities') await checkKinds(kindListOf('amenities', data.type as string));
    // An activity's answers (Stages F3, F4): a tour guide's tour keeps a tour's, every other experience a Things To Do
    // listing's; their choices in their lists, a trail published.
    if (type === 'activities') {
      const details = (data.details ?? null) as {
        tour?: TourAnswers | null;
        experience?: ExperienceAnswers | null;
      } | null;
      if (details) {
        const kept =
          data.kind === TOUR_GUIDE_KIND
            ? details.tour
              ? { tour: details.tour }
              : null
            : details.experience
              ? { experience: details.experience }
              : null;
        data.details = kept;
        if (kept?.tour) problems.push(...(await answersKnownProblems(db, kept.tour, 'details.tour')));
        if (kept?.experience) {
          problems.push(...(await answersKnownProblems(db, kept.experience, 'details.experience')));
        }
      }
    }
    // A place to stay's answers (Stage F8): only a stay keeps them; their choices in their lists, its room types' photos
    // its own (a new record has none yet).
    if (type === 'places' && data.details !== undefined) {
      const details = (data.details ?? null) as {
        stay?: StayAnswers | null;
        restaurant?: RestaurantAnswers | null;
      } | null;
      const kept = data.category === 'accommodation' && details?.stay ? { stay: details.stay } : null;
      // A restaurant's answers and menu (Stage F10): only a restaurant keeps them; their choices in their lists.
      const restaurant = data.category === 'food' && details?.restaurant ? details.restaurant : null;
      data.details = kept ?? (restaurant ? { restaurant } : null);
      if (restaurant) problems.push(...(await restaurantKnownProblems(db, restaurant, 'details.restaurant')));
      if (kept) {
        // Its room types' photos are those its gallery holds: one deleted meanwhile drops out (Q226).
        const gallery = id ? (await recordMedia(db, 'places', id)).gallery.map((m) => m.id) : [];
        if (kept.stay.rooms) {
          kept.stay = {
            ...kept.stay,
            rooms: kept.stay.rooms.map((r) => {
              const photos = roomPhotosIn(r, gallery);
              return { ...r, photos: photos.length > 0 ? photos : null };
            }),
          };
        }
        problems.push(...(await stayKnownProblems(db, kept.stay, 'details.stay', null)));
      }
      // A room type guests have booked stays until their stays are over (Stage F9).
      if (id) {
        const rooms = kept?.stay.rooms ?? null;
        problems.push(...(await bookedRoomProblems(db, id, rooms, petraDate(now()), 'details.stay.rooms')));
      }
    }
    // A driver's coming shared departures (Stage H3) keep their route, shared rides, and the car's seats and bags they
    // hold: those departures are cancelled first.
    if (type === 'amenities' && id && data.details !== undefined) {
      problems.push(...(await departureSaveProblems(db, id, transportOf(data), now(), 'details.transport')));
    }
    if (type === 'places' || type === 'activities' || type === 'amenities') {
      await check('price_unit', 'price_unit');
      // Each further version's price unit, from the same list (Stage F5).
      if (Array.isArray(data.versions)) {
        const units = await optionValues(db, 'price_unit');
        (data.versions as Values[]).forEach((v, i) => {
          if (typeof v.price_unit === 'string' && !units.has(v.price_unit)) {
            problems.push({ field: `versions.${i}.price_unit`, message: 'choice_required' });
          }
        });
      }
      // A listing's details (B1): every value must be in its list.
      for (const [field, list] of LIST_FIELDS) {
        const values = data[field];
        if (!Array.isArray(values)) continue;
        const known = await optionValues(db, list);
        if (values.some((v) => !known.has(String(v)))) problems.push({ field, message: 'choice_required' });
      }
    }
    if (problems.length === 0) return true;
    sendError(res, 400, 'invalid_request', { fields: problems });
    return false;
  }

  async function sourceKnown(sourceId: unknown, res: Response): Promise<boolean> {
    if (sourceId === null || sourceId === undefined) return true;
    if (await db('sources').where({ id: sourceId }).first('id')) return true;
    sendError(res, 400, 'invalid_request', { fields: [{ field: 'source_id', message: 'source_unknown' }] });
    return false;
  }

  // ── Content ─────────────────────────────────────────────────────────────────────────────────

  /**
   * When each provider listing or offer was sent: the provider's own last change to it in the change log (sent, sent
   * again, an offer made or changed, a photo added or removed while waiting). An owner's Save moves `updated_at`, not
   * this (2026-11-26: a save rewrote "Sent by … · 9:59" to the save's time).
   */
  async function providerSentTimes(rows: readonly { type: string; id: string }[]): Promise<Map<string, string>> {
    const times = new Map<string, string>();
    if (rows.length === 0) return times;
    const found = (await db('audit_log')
      .whereIn(
        'entity_id',
        rows.map((r) => r.id),
      )
      .whereIn('action', [...PROVIDER_CHANGES])
      .whereNull('user_id')
      .groupBy('entity_type', 'entity_id')
      .select('entity_type', 'entity_id')
      .max({ at: 'at' })) as unknown as { entity_type: string; entity_id: string; at: unknown }[];
    for (const row of found) {
      if (row.at !== null && row.at !== undefined) {
        times.set(`${row.entity_type}:${row.entity_id}`, fromDbTime(String(row.at)) as string);
      }
    }
    return times;
  }

  /**
   * MARKETPLACE → Listings to review (M2.2, owner only): every provider listing, offer or change waiting for review,
   * oldest first (a queue). Each opens on its normal record page.
   */
  router.get('/marketplace/listings', requirePermission('providers.review'), async (_req, res) => {
    const waiting: (Values & { type: ContentType })[] = [];
    for (const type of OWNED_CONTENT_TYPES) {
      const rows = (await db(type)
        .whereNotNull('provider_id')
        .where({ status: 'in_review' })
        .select(
          'id',
          `${CONTENT_TYPES[type].title} as title`,
          'provider_id',
          'updated_at',
          db.raw('(?? is not null) as ??', ['published_data', 'live']),
        )
        .limit(LIST_LIMIT)) as Values[];
      waiting.push(...rows.map((row) => ({ ...row, type })));
    }
    const providers = await owners(waiting.map((row) => row.provider_id as string));
    const sentTimes = await providerSentTimes(waiting.map((row) => ({ type: row.type, id: String(row.id) })));
    const items: ListingToReview[] = waiting
      .map((row) => {
        const owner = providers.get(String(row.provider_id));
        return {
          type: row.type,
          id: String(row.id),
          title: titleOf(row.title),
          live: Boolean(row.live),
          provider_name: owner?.business_name ?? '',
          provider_category: owner?.category ?? 'experience',
          sent_at: sentTimes.get(`${row.type}:${String(row.id)}`) ?? (fromDbTime(String(row.updated_at)) as string),
          documents_needed: false,
        };
      })
      .sort((a, b) => (a.sent_at < b.sent_at ? -1 : a.sent_at > b.sent_at ? 1 : 0));
    // Licence documents (Stage F6, Q204): the same line as on the listing's Publish step, seen before opening it.
    const t = now();
    for (const [i, item] of items.entries()) {
      const providerId = String(
        waiting.find((row) => row.type === item.type && String(row.id) === item.id)?.provider_id,
      );
      if (isListingType(item.type) && (await documentsBlockPublish(db, providerId, item.live, t))) {
        items[i] = { ...item, documents_needed: true };
      }
    }
    // How many providers' listings and offers are live in the app (Home, E2, Q134 A): those with a published copy, but
    // not a business's whose 30 days for licence documents are over (Stage F6).
    const paused = [...(await pausedProviderIds(db, t))];
    let live = 0;
    for (const type of OWNED_CONTENT_TYPES) {
      const query = db(type).whereNotNull('provider_id').whereNotNull('published_data');
      if (paused.length > 0) query.whereNotIn('provider_id', paused);
      const counted = (await query.count({ n: '*' }).first()) as { n: number | string } | undefined;
      live += Number(counted?.n ?? 0);
    }
    const view: ListingsToReviewView = { items, live };
    res.json(view);
  });

  router.get('/content/summary', requireUser, async (_req, res) => {
    const types = {} as Record<ContentType, Partial<Record<ContentStatus, number>>>;
    const groups: Partial<Record<ContentType, Record<string, Partial<Record<ContentStatus, number>>>>> = {};
    for (const type of CONTENT_TYPE_NAMES) {
      const rows = (await db(type).select('status').count({ n: '*' }).groupBy('status')) as {
        status: ContentStatus;
        n: number | string;
      }[];
      types[type] = Object.fromEntries(rows.map((row) => [row.status, Number(row.n)]));
      const field = groupFieldOf(type);
      if (field) {
        const counted = (await db(type)
          .select({ list_group: field }, 'status')
          .count({ n: '*' })
          .groupBy(field, 'status')) as { list_group: string | null; status: ContentStatus; n: number | string }[];
        const byGroup: Record<string, Partial<Record<ContentStatus, number>>> = {};
        for (const row of counted) {
          const group = String(row.list_group);
          byGroup[group] = { ...byGroup[group], [row.status]: Number(row.n) };
        }
        groups[type] = byGroup;
      }
    }
    res.json({ types, groups } satisfies ContentSummary);
  });

  /**
   * Each record's photos (a place's gallery, not its audio guide): the first (its lowest position), shown in the list
   * and the cards of a category's page (E3), and how many (a listing's quality). Events, offers, trails and alerts have
   * no photos of their own.
   */
  async function photosOf(
    type: ContentType,
    ids: readonly string[],
  ): Promise<Map<string, { first: string; count: number }>> {
    const link = PHOTO_LINKS[type];
    if (!link || ids.length === 0) return new Map();
    const query = db(link.table)
      .join('media', 'media.id', `${link.table}.media_id`)
      .where('media.kind', 'image')
      .whereIn(`${link.table}.${link.column}`, [...ids])
      .select({
        owner: `${link.table}.${link.column}`,
        media: `${link.table}.media_id`,
        position: `${link.table}.position`,
      });
    if (link.gallery) query.where(`${link.table}.role`, 'gallery');
    const photos = new Map<string, { first: string; count: number; position: number }>();
    for (const row of (await query) as { owner: string; media: string; position: number | string }[]) {
      const position = Number(row.position);
      const current = photos.get(String(row.owner));
      if (!current) photos.set(String(row.owner), { first: String(row.media), count: 1, position });
      else {
        current.count += 1;
        if (position < current.position) Object.assign(current, { first: String(row.media), position });
      }
    }
    return new Map([...photos].map(([owner, { first, count }]) => [owner, { first, count }]));
  }

  /**
   * A provider's listings' quality (Q94: Excellent, Good, Needs work), as the provider sees it on their page. Petra
   * City's own records and offers have none.
   */
  async function qualityOf(
    type: ContentType,
    rows: readonly (Values & { provider_id: string | null })[],
    providers: ReadonlyMap<string, ListingOwner>,
    photos: ReadonlyMap<string, { count: number }>,
  ): Promise<Map<string, QualityLevel>> {
    const quality = new Map<string, QualityLevel>();
    if (!isListingType(type)) return quality;
    const ids = rows.filter((row) => row.provider_id).map((row) => String(row.id));
    if (ids.length === 0) return quality;
    for (const row of (await db(type).whereIn('id', ids)) as Values[]) {
      const record = fromRow<Values>(type, row);
      const owner = providers.get(String(record.provider_id));
      if (!owner) continue;
      const id = String(record.id);
      const listing = listingFromRecord(type, record);
      quality.set(id, listingQuality(owner.category, listing, photos.get(id)?.count ?? 0).level);
    }
    return quality;
  }

  router.get('/content/:type', requireUser, async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const status = typeof req.query.status === 'string' ? req.query.status : null;
    if (status !== null && !(CONTENT_STATUSES as readonly string[]).includes(status)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'status', message: 'choice_required' }] });
    }
    const titleField = CONTENT_TYPES[type].title;
    const groupField = groupFieldOf(type);
    const query = db(type)
      .select(
        'id',
        `${titleField} as title`,
        groupField ? { list_group: groupField } : db.raw('null as list_group'),
        'status',
        'confidence',
        'last_verified',
        'updated_at',
        'updated_by',
        isOwnedType(type) ? 'provider_id' : db.raw('null as provider_id'),
        db.raw('(?? is not null) as ??', ['published_data', 'live']),
      )
      .orderBy('updated_at', 'desc')
      .limit(LIST_LIMIT);
    if (status) query.where({ status });
    const rows = (await query) as (Values & { updated_by: string | null; provider_id: string | null })[];
    const names = await userNames(rows.map((row) => row.updated_by));
    const providers = await owners(rows.map((row) => row.provider_id));
    const photos = await photosOf(
      type,
      rows.map((row) => String(row.id)),
    );
    const quality = await qualityOf(type, rows, providers, photos);
    // Listings and offers out of the app for their business's licence documents (Stage F6).
    const paused = isOwnedType(type) ? await pausedProviderIds(db, now()) : new Set<string>();
    // A live listing's place on its page, as visitors see it now (Stage F2, Q181).
    const ranks = isListingType(type) ? await ranksNow() : null;
    const rankOf = (row: Values): ListingRank | null =>
      ranks && isListingType(type) && row.live ? (ranks.get(availabilityId(type, String(row.id))) ?? null) : null;
    const items: ContentListItem[] = rows.map((row) => ({
      id: String(row.id),
      title: titleOf(row.title),
      status: row.status as ContentStatus,
      live: Boolean(row.live),
      out_of_app: Boolean(row.live) && row.provider_id !== null && paused.has(row.provider_id),
      confidence: row.confidence as ContentListItem['confidence'],
      last_verified: (row.last_verified as string | null) ?? null,
      updated_at: fromDbTime(String(row.updated_at)),
      updated_by_name: row.updated_by ? (names.get(row.updated_by) ?? null) : null,
      group: row.list_group === null || row.list_group === undefined ? null : String(row.list_group),
      provider_name: row.provider_id ? (providers.get(row.provider_id)?.business_name ?? null) : null,
      photo_id: photos.get(String(row.id))?.first ?? null,
      quality: quality.get(String(row.id)) ?? null,
      rank: rankOf(row),
    }));
    res.json({ items });
  });

  router.post('/content/:type', requirePermission('content.edit'), async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const body = readBody(CreateContentRequestSchema, req, res);
    if (!body) return;
    const data = readInput(type, body.data, res);
    if (!data || !(await linksKnown(type, data, res))) return;
    if (await picksFull(type, null, data, null, res)) return;
    const { user } = me(res);
    const t = now();
    const id = newId(t.getTime());
    await db(type).insert({
      id,
      ...toRow(type, data),
      status: 'draft',
      created_by: user.id,
      updated_by: user.id,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
      published_at: null,
      revision: 1,
      published_data: null,
    });
    await writeAudit(db, { userId: user.id, action: 'content.create', entityType: type, entityId: id, after: data }, t);
    res.status(201).json(await detail(type, (await load(type, id)) as ContentRecord, user.role));
  });

  router.get('/content/:type/:id', requireUser, async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const record = await load(type, String(req.params.id));
    if (!record) return sendError(res, 404, 'not_found');
    res.json(await detail(type, record, me(res).user.role));
  });

  router.post('/content/:type/:id', requirePermission('content.edit'), async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const body = readBody(SaveContentRequestSchema, req, res);
    if (!body) return;
    const id = String(req.params.id);
    const data = readInput(type, body.data, res);
    if (!data || !(await linksKnown(type, data, res, id))) return;
    const current = await load(type, id);
    if (!current) return sendError(res, 404, 'not_found');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    if (await picksFull(type, id, data, current as unknown as Values, res)) return;

    const { user } = me(res);
    const before = current as unknown as Values;
    const changed = Object.keys(data).filter((key) => canonical(data[key]) !== canonical(before[key]));
    if (changed.length === 0) return res.json(await detail(type, current, user.role));

    // A change to a published record is a draft; the published copy stays in the app until it is published.
    const status: ContentStatus = current.status === 'published' ? 'draft' : current.status;
    const t = now();
    const updated = await db(type)
      .where({ id, revision: body.revision })
      .update({
        ...toRow(type, pick(data, changed)),
        status,
        updated_by: user.id,
        updated_at: toDbTime(t),
        revision: body.revision + 1,
      });
    if (updated !== 1) return sendError(res, 409, 'revision_conflict');
    const statusChange = status !== current.status;
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'content.update',
        entityType: type,
        entityId: id,
        before: { ...pick(before, changed), ...(statusChange ? { status: current.status } : {}) },
        after: { ...pick(data, changed), ...(statusChange ? { status } : {}) },
      },
      t,
    );
    res.json(await detail(type, (await load(type, id)) as ContentRecord, user.role));
  });

  /**
   * Deletes a record permanently (Q90), with what belongs only to it (deleteRecord), after the dashboard asked once more.
   * The revision is the one the owner saw. When it was in the app, the content pack is built again without it.
   */
  router.post('/content/:type/:id/delete', requirePermission('content.delete'), async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const body = readBody(RevisionRequestSchema, req, res);
    if (!body) return;
    const id = String(req.params.id);
    const current = await load(type, id);
    if (!current) return sendError(res, 404, 'not_found');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const { user } = me(res);
    const t = now();
    const result = await db.transaction((trx) => deleteRecord(trx, type, id, t));
    await emailCancelledBookings(db, result.bookings ?? [], mailer);
    await deleteFiles(uploads, result.files);
    await logDeleted(db, result, { userId: user.id }, t);
    const packResult = result.deleted.some((d) => d.live) && pack ? await pack.build(user.id, `${type}.delete`) : null;
    res.json({ deleted: result.deleted, pack: packResult });
  });

  router.post('/content/:type/:id/:action', requireUser, async (req, res) => {
    const type = typeParam(req, res);
    if (!type) return;
    const action = String(req.params.action) as ContentAction;
    if (!(CONTENT_ACTIONS as readonly string[]).includes(action)) return sendError(res, 404, 'not_found');
    const { user } = me(res);
    const transition = TRANSITIONS[action];
    if (!can(user.role, transition.permission)) return sendError(res, 403, 'forbidden');
    const body = readBody(ContentActionRequestSchema, req, res);
    if (!body) return;
    const id = String(req.params.id);
    const current = await load(type, id);
    if (!current) return sendError(res, 404, 'not_found');
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const live = current.published_data !== null;
    if (providerDraft(current) || !allowedActions(user.role, current.status, live).includes(action)) {
      return sendError(res, 409, 'not_allowed_now');
    }

    const t = now();
    const at = toDbTime(t);
    let changes: Values = { status: transition.to };
    if (action === 'publish') {
      const problems = await problemsFor(type, current);
      if (problems.length > 0) return sendError(res, 422, 'publish_blocked', { problems });
      // The copy the content pack uses: the record exactly as published, with a trail's route and linked places or a
      // place's photos as they are now, so later changes to them wait for review too (Q55).
      const { published_data: _previous, ...record } = current as unknown as Values;
      const snapshot = {
        ...record,
        ...(await snapshotFor(db, type, id)),
        status: 'published',
        published_at: t.toISOString(),
        updated_by: user.id,
        updated_at: t.toISOString(),
        revision: body.revision + 1,
      };
      changes = { status: 'published', published_at: at, published_data: JSON.stringify(snapshot) };
      // Its first publish (Stage F1, migration 031): "New on Petra City" counts from it; later publishes keep it.
      if (isListingType(type)) {
        const first = (await db(type).where({ id }).first('first_published_at')) as
          { first_published_at: unknown } | undefined;
        if (first?.first_published_at === null || first?.first_published_at === undefined) {
          changes.first_published_at = at;
        }
      }
    } else if (action === 'discard') {
      // Back to the published version: its fields replace the unpublished changes.
      const published = current.published_data as Values;
      changes = { ...toRow(type, pick(published, editableFields(type))), status: 'published' };
    }
    // A provider's listing or offer: the reason it was sent back stays for the provider until it is sent again.
    if (isOwnedType(type) && providerIdOf(current)) {
      if (action === 'send_back') changes.review_note = body.note ?? null;
      if (action === 'publish') changes.review_note = null;
    }

    const updated = await db(type)
      .where({ id, revision: body.revision })
      .update({ ...changes, updated_by: user.id, updated_at: at, revision: body.revision + 1 });
    if (updated !== 1) return sendError(res, 409, 'revision_conflict');
    await writeAudit(
      db,
      {
        userId: user.id,
        action: `content.${action}`,
        entityType: type,
        entityId: id,
        before: { status: current.status },
        after: { status: transition.to },
        note: body.note ?? null,
      },
      t,
    );
    await tellProvider(type, current, action, body.note ?? null);
    // What the app has changes: build the next content pack (a draft or a review changes nothing there).
    const packResult = action === 'publish' && pack ? await pack.build(user.id, `${type}.${action}`) : null;
    res.json({ ...(await detail(type, (await load(type, id)) as ContentRecord, user.role)), pack: packResult });
  });

  // ── Trail routes (task 1.5a) ────────────────────────────────────────────────────────────────

  router.get('/network', requireUser, async (_req, res) => {
    res.json(await networkView(db, now()));
  });

  router.get('/trails/:id/route', requireUser, async (req, res) => {
    const trail = await load('trails', String(req.params.id));
    if (!trail) return sendError(res, 404, 'not_found');
    res.json(await trailRoute(db, trail.id));
  });

  router.post('/trails/:id/route', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(SaveRouteRequestSchema, req, res);
    if (!body) return;
    const trail = (await load('trails', String(req.params.id))) as Trail | null;
    if (!trail) return sendError(res, 404, 'not_found');
    if (trail.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const { user } = me(res);
    const t = now();
    let summary: RouteSaveSummary;
    const dropped: string[] = [];
    try {
      summary = await db.transaction((trx) =>
        saveRoute(trx, {
          trail,
          revision: body.revision,
          line: body.line,
          joinM: body.join_m,
          userId: user.id,
          now: t,
          elevation,
          onFilesDropped: (keys) => dropped.push(...keys),
        }),
      );
      await deleteFiles(uploads, dropped);
    } catch (error) {
      if (error instanceof RouteError && error.message === 'revision_conflict') {
        return sendError(res, 409, 'revision_conflict');
      }
      if (error instanceof RouteError) return sendError(res, 400, 'route_too_short');
      throw error;
    }
    const saved = (await load('trails', trail.id)) as Trail;
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'trail.route_saved',
        entityType: 'trails',
        entityId: trail.id,
        before: { length_m: trail.length_m, status: trail.status },
        after: { ...summary, length_m: saved.length_m, status: saved.status },
      },
      t,
    );
    res.json({
      detail: await detail('trails', saved, user.role),
      route: await trailRoute(db, trail.id),
      summary,
    });
  });

  // ── Sources ─────────────────────────────────────────────────────────────────────────────────

  async function loadSource(id: string): Promise<Source | null> {
    if (!isUlid(id)) return null;
    const row = (await db('sources').where({ id }).first()) as Values | undefined;
    return row ? fromRow<Source>('sources', row) : null;
  }

  router.get('/sources', requireUser, async (_req, res) => {
    const rows = (await db('sources').orderBy('name')) as Values[];
    res.json({ sources: rows.map((row) => fromRow<Source>('sources', row)) });
  });

  router.get('/sources/:id', requireUser, async (req, res) => {
    const source = await loadSource(String(req.params.id));
    if (!source) return sendError(res, 404, 'not_found');
    res.json({ source });
  });

  router.post('/sources', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(CreateSourceRequestSchema, req, res);
    if (!body) return;
    const data = validate(SourceInputSchema, body.data, res);
    if (!data) return;
    const { user } = me(res);
    const t = now();
    const id = newId(t.getTime());
    await db('sources').insert({
      id,
      ...data,
      created_by: user.id,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
    });
    await writeAudit(
      db,
      { userId: user.id, action: 'source.create', entityType: 'sources', entityId: id, after: data },
      t,
    );
    res.status(201).json({ source: await loadSource(id) });
  });

  router.post('/sources/:id', requirePermission('content.edit'), async (req, res) => {
    const body = readBody(SaveSourceRequestSchema, req, res);
    if (!body) return;
    const data = validate(SourceInputSchema, body.data, res);
    if (!data) return;
    const id = String(req.params.id);
    const current = await loadSource(id);
    if (!current) return sendError(res, 404, 'not_found');
    if (current.updated_at !== new Date(body.updated_at).toISOString()) {
      return sendError(res, 409, 'revision_conflict');
    }
    const before = current as unknown as Values;
    const changed = Object.keys(data).filter((key) => canonical((data as Values)[key]) !== canonical(before[key]));
    const { user } = me(res);
    if (changed.length > 0) {
      const t = now();
      const updated = await db('sources')
        .where({ id, updated_at: toDbTime(new Date(current.updated_at)) })
        .update({ ...pick(data, changed), updated_at: toDbTime(t) });
      if (updated !== 1) return sendError(res, 409, 'revision_conflict');
      await writeAudit(
        db,
        {
          userId: user.id,
          action: 'source.update',
          entityType: 'sources',
          entityId: id,
          before: pick(before, changed),
          after: pick(data, changed),
        },
        t,
      );
    }
    res.json({ source: await loadSource(id) });
  });

  // ── Change log ──────────────────────────────────────────────────────────────────────────────

  router.get('/audit', requireUser, async (req, res) => {
    const { user } = me(res);
    const before = Number(req.query.before);
    const query = db('audit_log')
      .leftJoin('users', 'users.id', 'audit_log.user_id')
      .select(
        'audit_log.id',
        'audit_log.at',
        'audit_log.action',
        'audit_log.entity_type',
        'audit_log.entity_id',
        'audit_log.after',
        'audit_log.note',
        'users.name as user_name',
      )
      .orderBy('audit_log.id', 'desc')
      .limit(CHANGE_LOG_PAGE + 1);
    if (Number.isInteger(before) && before > 0) query.where('audit_log.id', '<', before);
    if (user.role !== 'owner') query.whereIn('audit_log.entity_type', EDITOR_LOG_TYPES);
    // One service provider's lines (E4, their page's Activity): their application and business profile, their listings
    // and offers (with the reviews on them, logged on the listing), and their bookings.
    const provider = typeof req.query.provider === 'string' && isUlid(req.query.provider) ? req.query.provider : null;
    if (provider) {
      const theirs: [string, string[]][] = [];
      for (const type of OWNED_CONTENT_TYPES) {
        theirs.push([type, (await db(type).where({ provider_id: provider }).pluck('id')) as string[]]);
      }
      theirs.push(['bookings', (await db('bookings').where({ provider_id: provider }).pluck('id')) as string[]]);
      query.where((w) => {
        w.where({ 'audit_log.entity_type': 'providers', 'audit_log.entity_id': provider });
        for (const [type, ids] of theirs) {
          if (ids.length > 0)
            w.orWhere((x) => x.where('audit_log.entity_type', type).whereIn('audit_log.entity_id', ids));
        }
      });
    }
    const rows = (await query) as {
      id: number;
      at: string;
      action: string;
      entity_type: string;
      entity_id: string | null;
      after: unknown;
      note: string | null;
      user_name: string | null;
    }[];
    const page = rows.slice(0, CHANGE_LOG_PAGE);

    // The current title of each record the page mentions.
    const titles = new Map<string, string>();
    const idsByType = new Map<string, string[]>();
    for (const row of page) {
      if (!row.entity_id) continue;
      idsByType.set(row.entity_type, [...(idsByType.get(row.entity_type) ?? []), row.entity_id]);
    }
    for (const [entityType, ids] of idsByType) {
      if (entityType === 'sources') {
        const found = (await db('sources').whereIn('id', ids).select('id', 'name')) as { id: string; name: string }[];
        for (const s of found) titles.set(`sources:${s.id}`, s.name);
      } else if (isContentType(entityType)) {
        const field = CONTENT_TYPES[entityType].title;
        const found = (await db(entityType).whereIn('id', ids).select('id', `${field} as title`)) as Values[];
        for (const r of found) titles.set(`${entityType}:${String(r.id)}`, titleOf(r.title));
      } else if (entityType === 'providers') {
        // A service provider is named by its business name (owner only: editors never see these lines).
        const found = (await db('providers').whereIn('id', ids).select('id', 'business_name')) as Values[];
        for (const p of found) titles.set(`providers:${String(p.id)}`, String(p.business_name));
      } else if (entityType === 'trail_nodes') {
        const found = (await db('trail_nodes').whereIn('id', ids).select('id', 'name')) as Values[];
        for (const n of found) titles.set(`trail_nodes:${String(n.id)}`, titleOf(n.name));
      } else if (entityType === 'trail_edges') {
        // Segments have no name: the change log names the kind of record only.
        for (const id of ids) titles.set(`trail_edges:${id}`, '');
      } else if (entityType === 'content_versions') {
        // An app content version is named by its number.
        const found = (await db('content_versions').whereIn('id', ids).select('id', 'n')) as Values[];
        for (const v of found) titles.set(`content_versions:${String(v.id)}`, String(v.n));
      } else if (entityType === 'media') {
        // A photo or recording is named by its description.
        const found = (await db('media').whereIn('id', ids).select('id', 'alt')) as Values[];
        for (const m of found) titles.set(`media:${String(m.id)}`, titleOf(m.alt));
      } else if (entityType === 'user') {
        const found = (await db('users').whereIn('id', ids).select('id', 'name')) as { id: string; name: string }[];
        for (const u of found) titles.set(`user:${u.id}`, u.name);
      } else if (entityType === 'provider_updates') {
        // An update to providers is named by its title (B4).
        const found = (await db('provider_updates').whereIn('id', ids).select('id', 'title')) as Values[];
        for (const u of found) titles.set(`provider_updates:${String(u.id)}`, String(u.title));
      } else if (entityType === 'options') {
        // A choice-list option is named by its words (Q88).
        const found = (await db('options').whereIn('id', ids).select('id', 'label')) as Values[];
        for (const o of found) titles.set(`options:${String(o.id)}`, titleOf(o.label));
      } else if (entityType === 'app_visuals') {
        // An app visual is its slot, which always exists; the dashboard words it ("Tour Guides cover").
        for (const slot of ids) titles.set(`app_visuals:${slot}`, slot);
      } else if (entityType === 'bookings') {
        // A booking is named by its code and listing (C2.3; owner only: editors never see these lines).
        const found = (await db('bookings').whereIn('id', ids).select('id', 'code', 'listing_name')) as Values[];
        for (const b of found) titles.set(`bookings:${String(b.id)}`, `${String(b.code)} · ${String(b.listing_name)}`);
      } else if (entityType === 'payouts') {
        // A payout is named by its statement number and provider (C4.2; owner only).
        const found = (await db('payouts').whereIn('id', ids).select('id', 'number', 'provider_name')) as Values[];
        for (const p of found) {
          titles.set(`payouts:${String(p.id)}`, `${payoutNumber(Number(p.number))} · ${String(p.provider_name)}`);
        }
      }
    }

    const entries: ChangeLogEntry[] = page.map((row) => {
      const after = parseJson(row.after) as Values | null;
      return {
        id: Number(row.id),
        at: fromDbTime(row.at),
        user_name: row.user_name,
        action: row.action,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        title: row.entity_id ? (titles.get(`${row.entity_type}:${row.entity_id}`) ?? null) : null,
        fields: row.action.endsWith('.update') && after ? Object.keys(after).filter((key) => key !== 'status') : [],
        note: row.note,
      };
    });
    res.json({ entries, next: rows.length > CHANGE_LOG_PAGE ? (page.at(-1)?.id ?? null) : null });
  });

  return router;
}
