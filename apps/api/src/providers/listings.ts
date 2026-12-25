// A service provider's own listings and offers (M2.1; Mohamad, 2026-11-07, Q81–Q86), from the app's Provider Mode.
//
//   GET  /account/listings              the provider's listings and offers, each with where it stands
//   POST /account/listings              a new listing: a draft, which only the provider sees (B1)
//   POST /account/listings/:type/:id    a change (with the revision the provider saw): saved as a draft, or with
//                                       `send` sent for review (all fields and 3 photos needed, Q94)
//   POST /account/listings/:type/:id/photos              add a photo (WebP made on the phone, M2.4)
//   POST /account/listings/:type/:id/photos/:id/remove   remove a photo (deleted when nothing else uses it, Q90)
//   GET  /account/media/:id/file        one of the provider's own photos
//   POST /account/offers                a new offer on one of their restaurants, places to stay or experiences
//   POST /account/offers/:id            a change to an offer
//
// Only an approved provider, and only their own records. A listing is written as a draft and sent when ready (B1,
// 2026-11-09: Add a listing in steps); what is sent waits for review, and the app keeps the published version until
// Mohamad publishes the change (Q55, Q86). The provider writes only the listing's
// own fields (LISTING_RULES); status, "Recommended", links and Petra City's notes stay with the dashboard. No source is
// needed (Q84). Each change is in the change log, marked as the provider's.
import express from 'express';
import type { Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  CreateListingRequestSchema,
  LEGAL_VERSION,
  LISTING_RULES,
  LISTING_TYPES,
  ListingDraftSchema,
  MAX_IMAGE_BYTES,
  MAX_IMAGE_EDGE,
  maxListingPhotos,
  restaurantColumns,
  stayColumns,
  stayOf,
  withoutRoomPhoto,
  ListingInputSchema,
  PHOTOS_TO_SEND,
  experienceColumns,
  tourColumns,
  ProviderOfferInputSchema,
  SaveListingRequestSchema,
  availabilityId,
  canMakeOffers,
  isBookedService,
  isListingType,
  isRoutesService,
  isUlid,
  listingColumns,
  listingFromRecord,
  listingProblems,
  listingState,
  newId,
  offerFromRecord,
  petraDate,
  transportOf,
} from '@petra-city/shared';
import type {
  ContentStatus,
  FieldProblem,
  ListingInput,
  ListingPhoto,
  ListingRank,
  ListingType,
  LocalizedText,
  ProviderListing,
  ProviderListings,
  ProviderOfferInput,
  ProviderOfferView,
} from '@petra-city/shared';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { liveListings } from '../content/pack.ts';
import { listingRanks } from '../content/ranking.ts';
import { canonical, fromRow, toRow } from '../content/rows.ts';
import { readBody, sendError, validate } from '../http.ts';
import { deleteFiles, dropUnusedMedia } from '../content/delete.ts';
import { GALLERIES, addToGallery, checkPhoto, intParam, recordMedia, storeMedia } from '../content/media.ts';
import { currentLevel } from '../monitoring/storage.ts';
import type { Storage } from '../storage/types.ts';
import { dropUnusedSuggestions, optionValues } from '../content/options.ts';
import { restaurantKnownProblems } from '../content/restaurants.ts';
import { stayKnownProblems } from '../content/stays.ts';
import { carAnswersOf, comingDepartures, departureSaveProblems, departureViews } from '../bookings/departures.ts';
import { bookedRoomProblems } from '../bookings/stays.ts';
import { answersKnownProblems } from '../content/tour.ts';
import { toDbTime } from '../time.ts';
import { ownership, providerNote } from './own.ts';
import { providerPaused } from './paused.ts';
import { profileMediaIds, providerRecord } from './profile.ts';
import type { ProviderRow } from './rows.ts';

export interface ProviderListingDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** The private uploads, where providers' photos are kept (null: photos cannot be added). */
  readonly uploads?: Storage | null;
}

type Values = Record<string, unknown>;

/** Listings and offers per provider: far beyond what one business lists. */
const OWN_LIMIT = 500;

const english = (value: unknown): string => (value as LocalizedText | null)?.en ?? '';

const invalid = (res: Response, fields: readonly FieldProblem[]) => sendError(res, 400, 'invalid_request', { fields });

export function providerListingRoutes({ db, now, uploads = null }: ProviderListingDependencies): Router {
  const router = express.Router();

  const { approvedProvider, ownListing } = ownership(db);

  /**
   * A provider who accepted an earlier Provider Agreement accepts the one in force before sending a listing or an offer
   * (Q209, Stage F6); drafts are kept meanwhile. Answers 409 and returns true when they have not yet.
   */
  function agreementOutdated(provider: ProviderRow, res: Response): boolean {
    if (provider.agreement_version === LEGAL_VERSION) return false;
    sendError(res, 409, 'agreement_outdated');
    return true;
  }

  async function photosOf(type: ListingType, id: string): Promise<ListingPhoto[]> {
    return (await recordMedia(db, type, id)).gallery.map((m) => ({
      id: m.id,
      url: `/account/media/${m.id}/file`,
      width: m.width,
      height: m.height,
    }));
  }

  /** A provider's live listings in the Petra City order (Stage F1): their place in the list and their own numbers. */
  async function ranksOf(providerId: string): Promise<ReadonlyMap<string, ListingRank>> {
    return listingRanks(db, await liveListings(db, now()), now(), providerId);
  }

  async function listingView(
    type: ListingType,
    row: Values,
    ranks?: ReadonlyMap<string, ListingRank>,
  ): Promise<ProviderListing> {
    const record = fromRow<Values>(type, row);
    // A trip booked the old way (Stage F7) is out of the app until its driver's routes are published (Stage H, Q317 A):
    // not live, so Provider Mode neither counts it nor calls it in the app (H1 try-out, 2026-12-24).
    const published = record.published_data as Values | null;
    const oldTrip = type === 'amenities' && published !== null && isBookedService(transportOf(published)?.service);
    const live = published !== null && !oldTrip;
    const providerId = typeof record.provider_id === 'string' ? record.provider_id : null;
    const places = ranks ?? (live && providerId ? await ranksOf(providerId) : new Map<string, ListingRank>());
    // Out of the app until a licence document is checked (Stage F6, Q173).
    const paused = live && providerId !== null && (await providerPaused(db, providerId, now()));
    // A Driver listing's shared departures still to leave (Stage H3): Provider Mode's Today and Calendar show them.
    const answers = type === 'amenities' ? carAnswersOf(row) : null;
    const departures =
      answers && isRoutesService(transportOf(record)?.service)
        ? await departureViews(db, await comingDepartures(db, String(record.id), now()), answers)
        : undefined;
    return {
      ...(departures ? { departures } : {}),
      paused,
      old_trip: oldTrip,
      photos: await photosOf(type, String(record.id)),
      id: String(record.id),
      type,
      state: listingState(
        record.status as ContentStatus,
        live,
        record.review_note as string | null,
        record.provider_draft === true,
      ),
      live,
      review_note: (record.review_note as string | null) ?? null,
      revision: Number(record.revision),
      updated_at: String(record.updated_at),
      listing: listingFromRecord(type, record),
      rank: places.get(availabilityId(type, String(record.id))) ?? null,
      // A place to stay's official rating, set only by Petra City (Stage F8, Q165): shown, never sent back.
      official_rating: type === 'places' ? ((record.official_rating as string | null | undefined) ?? null) : null,
    };
  }

  function offerView(row: Values, listingName: string): ProviderOfferView {
    const record = fromRow<Values>('offers', row);
    const live = record.published_data !== null;
    return {
      id: String(record.id),
      state: listingState(record.status as ContentStatus, live, record.review_note as string | null),
      live,
      review_note: (record.review_note as string | null) ?? null,
      revision: Number(record.revision),
      updated_at: String(record.updated_at),
      offer: offerFromRecord(record),
      listing_name: listingName,
    };
  }

  async function everything(provider: ProviderRow): Promise<ProviderListings> {
    const type = LISTING_RULES[provider.category].type;
    const rows = (await db(type)
      .where({ provider_id: provider.id })
      .orderBy('updated_at', 'desc')
      .limit(OWN_LIMIT)) as Values[];
    const ranks = await ranksOf(provider.id);
    const listings = await Promise.all(rows.map((row) => listingView(type, row, ranks)));
    const names = new Map(listings.map((l) => [l.id, l.listing.name]));
    const offerRows = (await db('offers')
      .where({ provider_id: provider.id })
      .orderBy('updated_at', 'desc')
      .limit(OWN_LIMIT)) as Values[];
    const offers = offerRows.map((row) =>
      offerView(row, names.get(String(row.place_id ?? row.activity_id ?? '')) ?? ''),
    );
    return { category: provider.category, listings, offers };
  }

  /**
   * The listing as sent, checked against the provider's category and the choice lists (Q88: its kind, its price unit,
   * and its details' lists; Petra City's options and the provider's own waiting ones, Part 4); answers 400 with the
   * fields when it is not. A draft (B1) needs only its name and known choices; what is sent for review is checked in
   * full.
   */
  async function readListing(
    provider: ProviderRow,
    data: unknown,
    res: Response,
    draft = false,
  ): Promise<ListingInput | null> {
    const parsed = validate(draft ? ListingDraftSchema : ListingInputSchema, data, res) as ListingInput | null;
    if (!parsed) return null;
    const rule = LISTING_RULES[provider.category];
    // A guided tour's kind is fixed: whatever was sent is ignored.
    const input: ListingInput = rule.kindList ? parsed : { ...parsed, kind: null };
    const problems = draft ? [] : listingProblems(provider.category, input);
    // A listing that takes bookings needs the provider's phone for visitors first (C4, Q263): visitors see it once a
    // booking's contact details open.
    if (!draft && rule.bookable && provider.visitor_phone === null) {
      problems.push({ field: 'visitor_phone', message: 'visitor_phone_needed' });
    }
    // An experience's kind is chosen first, with its name (Add a listing, step 1): the record needs it.
    if (draft && provider.category === 'experience' && input.kind === null) {
      problems.push({ field: 'kind', message: 'choice_required' });
    }
    for (const [field, list] of [
      ['included', 'included_item'],
      ['not_included', 'included_item'],
      ['languages', 'language'],
    ] as const) {
      const known = await optionValues(db, list, provider.id);
      if (input[field].some((value) => !known.has(value))) problems.push({ field, message: 'choice_required' });
    }
    if (rule.kindList && input.kind !== null && !(await optionValues(db, rule.kindList, provider.id)).has(input.kind)) {
      problems.push({ field: 'kind', message: 'choice_required' });
    }
    // Several types (Part 5, Q144 B): each in the list.
    if (rule.kindList && rule.manyKinds && input.kinds !== null) {
      const known = await optionValues(db, rule.kindList, provider.id);
      if (input.kinds.some((k) => !known.has(k))) problems.push({ field: 'kinds', message: 'choice_required' });
    }
    if (input.price_unit !== null && !(await optionValues(db, 'price_unit', provider.id)).has(input.price_unit)) {
      problems.push({ field: 'price_unit', message: 'choice_required' });
    }
    // Each further version's price unit, from the same list (Stage F5).
    if (input.versions && input.versions.length > 0) {
      const units = await optionValues(db, 'price_unit', provider.id);
      input.versions.forEach((v, i) => {
        if (v.price_unit !== null && !units.has(v.price_unit)) {
          problems.push({ field: `versions.${i}.price_unit`, message: 'choice_required' });
        }
      });
    }
    // A tour's or a Things To Do listing's answers (Stages F3, F4): their choices in their lists, a trail published.
    if (rule.questions === 'tour' && input.tour) {
      problems.push(...(await answersKnownProblems(db, tourColumns(input.tour), 'tour', provider.id)));
    }
    if (rule.questions === 'experience' && input.experience) {
      problems.push(
        ...(await answersKnownProblems(db, experienceColumns(input.experience), 'experience', provider.id)),
      );
    }
    // A driver's Vehicle features (Stage H, Q339 A): values of their list, their own waiting ones too (Q143).
    if (rule.questions === 'transport' && input.transport && input.transport.features.length > 0) {
      const known = await optionValues(db, 'vehicle_feature', provider.id);
      if (input.transport.features.some((value) => !known.has(value))) {
        problems.push({ field: 'transport.features', message: 'choice_required' });
      }
    }
    // A place to stay's answers (Stage F8): their choices in their lists; its room photos are checked with its gallery.
    if (rule.questions === 'stay' && input.stay) {
      problems.push(...(await stayKnownProblems(db, stayColumns(input.stay), 'stay', null, provider.id)));
    }
    // A restaurant's answers (Stage F10): their choices in their lists; its own dietary options may be the provider's
    // waiting ones (Q143), its dishes' tags Petra City's own only.
    if (rule.questions === 'restaurant' && input.restaurant) {
      problems.push(
        ...(await restaurantKnownProblems(db, restaurantColumns(input.restaurant), 'restaurant', provider.id)),
      );
    }
    if (problems.length > 0) {
      invalid(res, problems);
      return null;
    }
    return input;
  }

  router.get('/account/listings', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    res.json(await everything(provider));
  });

  router.post('/account/listings', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(CreateListingRequestSchema, req, res);
    if (!body) return;
    const input = await readListing(provider, body.data, res, true);
    if (!input) return;
    if (input.stay && input.stay.rooms.some((r) => r.photos.length > 0)) {
      return invalid(res, [{ field: 'stay.rooms', message: 'photo_not_found' }]);
    }
    const type = LISTING_RULES[provider.category].type;
    const columns = listingColumns(provider.category, input);
    const t = now();
    const id = newId(t.getTime());
    await db(type).insert({
      id,
      ...toRow(type, columns),
      // An experience or tour shows who runs it (the dashboard may change the wording).
      ...(type === 'activities' ? { provider: provider.business_name } : {}),
      provider_id: provider.id,
      review_note: null,
      // Written in steps and sent when ready (B1): only the provider sees it until then.
      status: 'draft',
      provider_draft: true,
      confidence: 'needs_check',
      recommended: false,
      created_by: null,
      updated_by: null,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
      published_at: null,
      revision: 1,
      published_data: null,
    });
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.start',
        entityType: type,
        entityId: id,
        after: columns,
        note: providerNote(provider),
      },
      t,
    );
    // Their own options the listing no longer uses go (Part 4, Q90).
    await dropUnusedSuggestions(db, provider.id);
    const row = (await db(type).where({ id }).first()) as Values;
    res.status(201).json(await listingView(type, row));
  });

  router.post('/account/listings/:type/:id', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const type = String(req.params.type);
    const id = String(req.params.id);
    if (!isListingType(type) || !isUlid(id)) return sendError(res, 404, 'not_found');
    const body = readBody(SaveListingRequestSchema, req, res);
    if (!body) return;
    const row = (await db(type).where({ id, provider_id: provider.id }).first()) as Values | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const current = fromRow<Values>(type, row);
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    // A listing made for another category (the provider's category changed since) is changed in the dashboard.
    if (LISTING_RULES[provider.category].type !== type) return sendError(res, 409, 'not_allowed_now');
    const send = body.send === true;
    if (send && agreementOutdated(provider, res)) return;
    const input = await readListing(provider, body.data, res, !send);
    if (!input) return;
    // Sent for review with its photos (Q94: 3, as on Viator).
    const gallery = (await recordMedia(db, type, id)).gallery.map((m) => m.id);
    if (send && gallery.length < PHOTOS_TO_SEND) {
      return invalid(res, [{ field: 'photos', message: 'photos_needed' }]);
    }
    // A room type's photos are the listing's own (Stage F8, Q226); one guests have booked stays (Stage F9).
    if (input.stay) {
      const answers = stayColumns(input.stay);
      const stray = await stayKnownProblems(db, answers, 'stay', gallery, provider.id);
      if (stray.length > 0) return invalid(res, stray);
      const booked = await bookedRoomProblems(db, id, answers?.rooms, petraDate(now()), 'stay.rooms');
      if (booked.length > 0) return invalid(res, booked);
    }

    // An app made before sends its first type only (Part 5): the listing keeps its other types while that one stays.
    const keepKinds =
      LISTING_RULES[provider.category].manyKinds &&
      input.kinds === null &&
      Array.isArray(current.kinds) &&
      current.kinds[0] === input.kind;
    const columns = listingColumns(
      provider.category,
      keepKinds ? { ...input, kinds: current.kinds as string[] } : input,
    );
    // A driver's coming shared departures keep their route, shared rides, and the car's seats and bags they hold
    // (Stage H3): those departures are cancelled first.
    if (type === 'amenities' && columns.details !== undefined) {
      const answers = transportOf(columns);
      const held = await departureSaveProblems(db, id, answers, now(), 'transport');
      if (held.length > 0) return invalid(res, held);
    }
    const changed = Object.keys(columns).filter((key) => canonical(columns[key]) !== canonical(current[key]));
    // Nothing changed: a draft stays as it is, and so does what already waits for review.
    if (changed.length === 0 && (!send || current.status === 'in_review')) {
      return res.json(await listingView(type, row));
    }

    const t = now();
    const updated = await db(type)
      .where({ id, revision: body.revision })
      .update({
        ...toRow(type, Object.fromEntries(changed.map((key) => [key, columns[key]]))),
        // Sent: it waits for review. Saved: a draft only the provider sees (B1). A published version stays in the app
        // meanwhile (Q86); a reason it was sent back stays in view until it is sent again.
        status: send ? 'in_review' : 'draft',
        provider_draft: !send,
        review_note: send ? null : (current.review_note ?? null),
        updated_by: null,
        updated_at: toDbTime(t),
        revision: body.revision + 1,
      });
    if (updated !== 1) return sendError(res, 409, 'revision_conflict');
    await writeAudit(
      db,
      {
        userId: null,
        action: send ? 'listing.send' : 'listing.save',
        entityType: type,
        entityId: id,
        before: { ...Object.fromEntries(changed.map((key) => [key, current[key]])), status: current.status },
        after: {
          ...Object.fromEntries(changed.map((key) => [key, columns[key]])),
          status: send ? 'in_review' : 'draft',
        },
        note: providerNote(provider),
      },
      t,
    );
    // Their own options the listing no longer uses go (Part 4, Q90).
    await dropUnusedSuggestions(db, provider.id);
    res.json(await listingView(type, (await db(type).where({ id }).first()) as Values));
  });

  // -- Photos (M2.4; Q81: a provider's own real photos of their listing, seen by Mohamad before publishing) --

  /** The provider's own listing of this type and id, or null (answers 404). */
  /**
   * A change to the photos: a listing waiting for review keeps waiting, with its new photos; any other becomes the
   * provider's draft, sent with "Send for review" (B1). The live version stays in the app meanwhile (Q86).
   */
  async function photosChanged(
    own: { type: ListingType; id: string; row: Values },
    provider: ProviderRow,
    action: string,
    t: Date,
  ) {
    const waiting = own.row.status === 'in_review';
    await db(own.type)
      .where({ id: own.id })
      .update({
        status: waiting ? 'in_review' : 'draft',
        provider_draft: !waiting,
        updated_by: null,
        updated_at: toDbTime(t),
        revision: Number(own.row.revision) + 1,
      });
    await writeAudit(
      db,
      { userId: null, action, entityType: own.type, entityId: own.id, note: providerNote(provider) },
      t,
    );
  }

  router.post(
    '/account/listings/:type/:id/photos',
    requireAccount,
    express.raw({ type: 'image/webp', limit: MAX_IMAGE_BYTES }),
    async (req, res) => {
      const provider = await approvedProvider(res);
      if (!provider) return;
      if (!uploads) return sendError(res, 503, 'database_unavailable');
      const own = await ownListing(provider, req.params.type, req.params.id, res);
      if (!own) return;
      const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
      const mime =
        String(req.get('content-type') ?? '')
          .split(';')[0]
          ?.trim() ?? '';
      const width = intParam(req.query.width, 1, MAX_IMAGE_EDGE);
      const height = intParam(req.query.height, 1, MAX_IMAGE_EDGE);
      const problem = checkPhoto(bytes, mime, width, height);
      if (problem) return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: problem }] });
      // A place to stay may have more (Stage F8, Q226): its room types pick from them.
      if ((await recordMedia(db, own.type, own.id)).gallery.length >= maxListingPhotos(provider.category)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'too_many_photos' }] });
      }
      if ((await currentLevel(db)) === 'full') return sendError(res, 507, 'storage_full');
      const t = now();
      const name = listingFromRecord(own.type, fromRow<Values>(own.type, own.row)).name;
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
          // Their own photo (Q81), described with the listing's name until Mohamad writes more.
          credit: provider.business_name,
          alt: name,
        },
        t,
      );
      await addToGallery(db, own.type, own.id, media.id);
      await photosChanged(own, provider, 'listing.photo_add', t);
      res.status(201).json(await listingView(own.type, (await db(own.type).where({ id: own.id }).first()) as Values));
    },
  );

  router.post('/account/listings/:type/:id/photos/:mediaId/remove', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const own = await ownListing(provider, req.params.type, req.params.id, res);
    if (!own) return;
    const mediaId = String(req.params.mediaId);
    const g = GALLERIES[own.type];
    const removed = await db(g.table)
      .where({ [g.key]: own.id, media_id: mediaId })
      .delete();
    if (removed === 0) return sendError(res, 404, 'not_found');
    const t = now();
    // A place to stay's room types no longer show it (Stage F8, Q226).
    const pruned = own.type === 'places' ? withoutRoomPhoto(stayOf(fromRow<Values>(own.type, own.row)), mediaId) : null;
    if (pruned) {
      await db(own.type)
        .where({ id: own.id })
        .update({ details: JSON.stringify({ stay: pruned }) });
    }
    await photosChanged(own, provider, 'listing.photo_remove', t);
    await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, [mediaId])));
    res.json(await listingView(own.type, (await db(own.type).where({ id: own.id }).first()) as Values));
  });

  router.get('/account/media/:id/file', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const id = String(req.params.id);
    if (!isUlid(id) || !uploads) return sendError(res, 404, 'not_found');
    // Only a photo of one of their own listings, or of their business profile (written or approved, B3).
    const profile = await providerRecord(db, provider.id);
    let own = profile !== null && profileMediaIds(profile).includes(id);
    for (const type of LISTING_TYPES) {
      const g = GALLERIES[type];
      const found = await db(g.table)
        .join(type, `${type}.id`, `${g.table}.${g.key}`)
        .where({ [`${g.table}.media_id`]: id, [`${type}.provider_id`]: provider.id })
        .first(`${g.table}.media_id`);
      if (found) own = true;
    }
    const media = own
      ? ((await db('media').where({ id }).first('storage_key', 'mime')) as Values | undefined)
      : undefined;
    const bytes = media ? await uploads.get(String(media.storage_key)) : null;
    if (!media || !bytes) return sendError(res, 404, 'not_found');
    res.set('Cache-Control', 'private, max-age=31536000, immutable');
    res.type(String(media.mime)).send(Buffer.from(bytes));
  });

  // ── Offers ────────────────────────────────────────────────────────────────────────────────────

  /**
   * The offer as sent: its listing must be the provider's own, and the offer must not have ended.
   * Returns the offer's columns, or answers 400.
   */
  async function readOffer(provider: ProviderRow, data: unknown, res: Response): Promise<Values | null> {
    if (!canMakeOffers(provider.category)) {
      sendError(res, 403, 'not_allowed_now');
      return null;
    }
    const input = validate(ProviderOfferInputSchema, data, res) as ProviderOfferInput | null;
    if (!input) return null;
    const type = LISTING_RULES[provider.category].type;
    const listing = await db(type).where({ id: input.listing_id, provider_id: provider.id }).first('id');
    if (!listing) {
      invalid(res, [{ field: 'listing_id', message: 'listing_unknown' }]);
      return null;
    }
    if (input.ends_on < petraDate(now())) {
      invalid(res, [{ field: 'ends_on', message: 'offer_ended' }]);
      return null;
    }
    return {
      title: { en: input.title },
      details: input.details === null ? null : { en: input.details },
      place_id: type === 'places' ? input.listing_id : null,
      activity_id: type === 'activities' ? input.listing_id : null,
      starts_on: input.starts_on,
      ends_on: input.ends_on,
    };
  }

  async function offerResponse(provider: ProviderRow, id: string): Promise<ProviderOfferView> {
    const row = (await db('offers').where({ id }).first()) as Values;
    const type = LISTING_RULES[provider.category].type;
    const listingId = String(row.place_id ?? row.activity_id ?? '');
    const listing = (await db(type)
      .where({ id: listingId })
      .first(type === 'activities' ? 'title' : 'name')) as Values | undefined;
    const name = listing ? english(fromRow<Values>(type, listing)[type === 'activities' ? 'title' : 'name']) : '';
    return offerView(row, name);
  }

  router.post('/account/offers', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    if (agreementOutdated(provider, res)) return;
    const body = readBody(CreateListingRequestSchema, req, res);
    if (!body) return;
    const columns = await readOffer(provider, body.data, res);
    if (!columns) return;
    const t = now();
    const id = newId(t.getTime());
    await db('offers').insert({
      id,
      ...toRow('offers', columns),
      provider_id: provider.id,
      review_note: null,
      status: 'in_review',
      confidence: 'needs_check',
      created_by: null,
      updated_by: null,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
      published_at: null,
      revision: 1,
      published_data: null,
    });
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.create',
        entityType: 'offers',
        entityId: id,
        after: columns,
        note: providerNote(provider),
      },
      t,
    );
    res.status(201).json(await offerResponse(provider, id));
  });

  router.post('/account/offers/:id', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    if (agreementOutdated(provider, res)) return;
    const id = String(req.params.id);
    if (!isUlid(id)) return sendError(res, 404, 'not_found');
    const body = readBody(SaveListingRequestSchema, req, res);
    if (!body) return;
    const row = (await db('offers').where({ id, provider_id: provider.id }).first()) as Values | undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const current = fromRow<Values>('offers', row);
    if (current.revision !== body.revision) return sendError(res, 409, 'revision_conflict');
    const columns = await readOffer(provider, body.data, res);
    if (!columns) return;
    const changed = Object.keys(columns).filter((key) => canonical(columns[key]) !== canonical(current[key]));
    if (changed.length === 0 && current.status === 'in_review') return res.json(await offerResponse(provider, id));
    const t = now();
    const updated = await db('offers')
      .where({ id, revision: body.revision })
      .update({
        ...toRow('offers', Object.fromEntries(changed.map((key) => [key, columns[key]]))),
        status: 'in_review',
        review_note: null,
        updated_by: null,
        updated_at: toDbTime(t),
        revision: body.revision + 1,
      });
    if (updated !== 1) return sendError(res, 409, 'revision_conflict');
    await writeAudit(
      db,
      {
        userId: null,
        action: 'listing.update',
        entityType: 'offers',
        entityId: id,
        before: { ...Object.fromEntries(changed.map((key) => [key, current[key]])), status: current.status },
        after: { ...Object.fromEntries(changed.map((key) => [key, columns[key]])), status: 'in_review' },
        note: providerNote(provider),
      },
      t,
    );
    res.json(await offerResponse(provider, id));
  });

  return router;
}
