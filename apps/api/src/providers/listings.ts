// A service provider's own listings and offers (M2.1; Mohamad, 2026-11-07, Q81–Q86), from the app's Provider Mode.
//
//   GET  /account/listings              the provider's listings and offers, each with where it stands
//   POST /account/listings              a new listing: waits for review
//   POST /account/listings/:type/:id    a change (with the revision the provider saw): waits for review
//   POST /account/offers                a new offer on one of their restaurants, places to stay or experiences
//   POST /account/offers/:id            a change to an offer
//
// Only an approved provider, and only their own records. Every new listing or change goes straight to review: the app
// keeps the published version until Mohamad publishes the change (Q55, Q86). The provider writes only the listing's
// own fields (LISTING_RULES); status, "Recommended", links and Petra City's notes stay with the dashboard. No source is
// needed (Q84). Each change is in the change log, marked as the provider's.
import express from 'express';
import type { Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  CreateListingRequestSchema,
  LISTING_RULES,
  ListingInputSchema,
  ProviderOfferInputSchema,
  SaveListingRequestSchema,
  canMakeOffers,
  isListingType,
  isUlid,
  listingColumns,
  listingFromRecord,
  listingProblems,
  listingState,
  newId,
  offerFromRecord,
  petraDate,
} from '@petra-city/shared';
import type {
  ContentStatus,
  FieldProblem,
  ListingInput,
  ListingType,
  LocalizedText,
  ProviderListing,
  ProviderListings,
  ProviderOfferInput,
  ProviderOfferView,
} from '@petra-city/shared';
import { requireAccount, myAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { canonical, fromRow, toRow } from '../content/rows.ts';
import { readBody, sendError, validate } from '../http.ts';
import { optionValues } from '../content/options.ts';
import { toDbTime } from '../time.ts';
import type { ProviderRow } from './rows.ts';
import { findProviderByAccount } from './rows.ts';

export interface ProviderListingDependencies {
  readonly db: Knex;
  readonly now: () => Date;
}

type Values = Record<string, unknown>;

/** Listings and offers per provider: far beyond what one business lists. */
const OWN_LIMIT = 500;

const english = (value: unknown): string => (value as LocalizedText | null)?.en ?? '';

const invalid = (res: Response, fields: readonly FieldProblem[]) => sendError(res, 400, 'invalid_request', { fields });

export function providerListingRoutes({ db, now }: ProviderListingDependencies): Router {
  const router = express.Router();

  /** The signed-in account's provider details, if approved; otherwise answers 403. */
  async function approvedProvider(res: Response): Promise<ProviderRow | null> {
    const row = await findProviderByAccount(db, myAccount(res).account.id);
    if (row?.status === 'approved') return row;
    sendError(res, 403, 'not_a_provider');
    return null;
  }

  function listingView(type: ListingType, row: Values): ProviderListing {
    const record = fromRow<Values>(type, row);
    const live = record.published_data !== null;
    return {
      id: String(record.id),
      type,
      state: listingState(record.status as ContentStatus, live, record.review_note as string | null),
      live,
      review_note: (record.review_note as string | null) ?? null,
      revision: Number(record.revision),
      updated_at: String(record.updated_at),
      listing: listingFromRecord(type, record),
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
    const listings = rows.map((row) => listingView(type, row));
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
   * The listing as sent, checked against the provider's category and the choice lists (Q88: its kind, offered to
   * providers, and its price unit); answers 400 with the fields when it is not.
   */
  async function readListing(provider: ProviderRow, data: unknown, res: Response): Promise<ListingInput | null> {
    const parsed = validate(ListingInputSchema, data, res);
    if (!parsed) return null;
    const rule = LISTING_RULES[provider.category];
    // A guided tour's kind is fixed: whatever was sent is ignored.
    const input: ListingInput = rule.kindList ? parsed : { ...parsed, kind: null };
    const problems = listingProblems(provider.category, input);
    if (rule.kindList && input.kind !== null && !(await optionValues(db, rule.kindList, true)).has(input.kind)) {
      problems.push({ field: 'kind', message: 'choice_required' });
    }
    if (input.price_unit !== null && !(await optionValues(db, 'price_unit')).has(input.price_unit)) {
      problems.push({ field: 'price_unit', message: 'choice_required' });
    }
    if (problems.length > 0) {
      invalid(res, problems);
      return null;
    }
    return input;
  }

  const providerNote = (provider: ProviderRow) => `By the provider ${provider.business_name}`;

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
    const input = await readListing(provider, body.data, res);
    if (!input) return;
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
      status: 'in_review',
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
        action: 'listing.create',
        entityType: type,
        entityId: id,
        after: columns,
        note: providerNote(provider),
      },
      t,
    );
    const row = (await db(type).where({ id }).first()) as Values;
    res.status(201).json(listingView(type, row));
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
    const input = await readListing(provider, body.data, res);
    if (!input) return;

    const columns = listingColumns(provider.category, input);
    const changed = Object.keys(columns).filter((key) => canonical(columns[key]) !== canonical(current[key]));
    // Nothing changed and nothing to send again: the listing stays as it is.
    if (changed.length === 0 && current.status === 'in_review') return res.json(listingView(type, row));

    const t = now();
    const updated = await db(type)
      .where({ id, revision: body.revision })
      .update({
        ...toRow(type, Object.fromEntries(changed.map((key) => [key, columns[key]]))),
        // Every change waits for review; a published version stays in the app meanwhile (Q86).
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
        entityType: type,
        entityId: id,
        before: { ...Object.fromEntries(changed.map((key) => [key, current[key]])), status: current.status },
        after: { ...Object.fromEntries(changed.map((key) => [key, columns[key]])), status: 'in_review' },
        note: providerNote(provider),
      },
      t,
    );
    res.json(listingView(type, (await db(type).where({ id }).first()) as Values));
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
