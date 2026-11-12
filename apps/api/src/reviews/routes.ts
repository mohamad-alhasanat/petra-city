// Reviews (stage D1, Mohamad 2026-11-11; Q122–Q125; Terms of Use §5):
//
//   GET  /account/reviews              the visitor's reviews, and the checked-in bookings waiting for one
//   POST /account/reviews              write one: a listing that can be booked after a checked-in booking of it (one
//                                      review per booking); a restaurant, place to stay or transport once (Q122)
//   POST /account/reviews/:id          change its stars and words
//   POST /account/reviews/:id/delete   delete it (permanent, Q90)
//
// A review shows at once (Q123): every change rewrites the content pack's reviews file. The words have no phone
// numbers, links or emails (Q89); the app shows the visitor's first name only (Q125). The provider hears of a new
// review in Notifications and by email (D2); their replies and reports are in provider.ts.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  LISTING_TYPES,
  ReviewChangeRequestSchema,
  ReviewRequestSchema,
  firstName,
  isUlid,
  newId,
  reviewRuleOf,
} from '@petra-city/shared';
import type {
  ListingType,
  LocalizedText,
  MyReviewView,
  MyReviewsView,
  Review,
  ReviewWaitingView,
} from '@petra-city/shared';
import { notifyProvider } from '../accounts/notifications.ts';
import { myAccount, requireAccount } from '../accounts/sessions.ts';
import type { PackBuilder } from '../content/pack.ts';
import { findProviderByAccount } from '../providers/rows.ts';
import { fromRow, parseJson, toRow } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { toDbTime } from '../time.ts';
import * as emails from './emails.ts';

export interface ReviewDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** Rewrites the pack's reviews file (absent in some tests). */
  readonly pack?: PackBuilder | null;
  /** Emails the provider about a new review (D2); none in some tests. */
  readonly mailer?: Mailer | null;
}

type Values = Record<string, unknown>;

export const english = (value: unknown): string =>
  value && typeof value === 'object' ? ((value as LocalizedText).en ?? '') : typeof value === 'string' ? value : '';

/** A listing in the app: its published copy with its provider, or null when it is not in the app. */
async function liveListing(db: Knex, type: ListingType, id: string): Promise<Values | null> {
  if (!isUlid(id)) return null;
  const row = (await db(type).where({ id }).first('id', 'provider_id', 'published_data')) as Values | undefined;
  if (!row?.published_data) return null;
  return { ...(parseJson(row.published_data) as Values), provider_id: row.provider_id ?? null };
}

/** The listings' names (their published titles), by `${type}:${id}`. */
export async function namesOf(
  db: Knex,
  listings: readonly { type: ListingType; id: string }[],
): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const type of LISTING_TYPES) {
    const ids = [...new Set(listings.filter((l) => l.type === type).map((l) => l.id))];
    if (ids.length === 0) continue;
    const rows = (await db(type).whereIn('id', ids).select('id', 'published_data')) as Values[];
    for (const row of rows) {
      const pd = row.published_data ? (parseJson(row.published_data) as Values) : null;
      names.set(`${type}:${String(row.id)}`, english(pd?.title ?? pd?.name));
    }
  }
  return names;
}

const readReview = (row: Values) => fromRow<Review>('reviews', row);

const myView = (r: Review, name: string): MyReviewView => ({
  id: r.id,
  listing_type: r.listing_type,
  listing_id: r.listing_id,
  listing_name: name,
  booking_id: r.booking_id,
  stars: r.stars,
  text: r.text,
  reply: r.reply_text,
  replied_at: r.replied_at,
  created_at: r.created_at,
  updated_at: r.updated_at,
});

export function reviewRoutes({ db, now, pack = null, mailer = null }: ReviewDependencies): Router {
  const router = express.Router();

  /** The review shows (or leaves) at once (Q123); a failure is logged by the pack, never shown to the visitor. */
  const refresh = async () => {
    if (pack) await pack.refreshReviews();
  };

  /** A new review of a provider's listing: "New review" in their Notifications, and an email (D2). */
  const tellProvider = async (review: Review, listingName: string, visitorName: string) => {
    if (!review.provider_id) return;
    await notifyProvider(
      db,
      review.provider_id,
      { kind: 'review_new', subject: listingName, target_type: 'review', target_id: review.id },
      now(),
    );
    const to = (await db('providers')
      .join('accounts', 'accounts.id', 'providers.account_id')
      .where('providers.id', review.provider_id)
      .first('accounts.email')) as { email: string } | undefined;
    await emails.deliver(
      mailer,
      to
        ? emails.providerNewReview(to.email, {
            listing: listingName,
            name: firstName(visitorName),
            stars: review.stars,
            text: review.text,
          })
        : null,
    );
  };

  /** One of the visitor's own reviews (another visitor's is never revealed: 404). */
  const ownReview = async (accountId: string, id: unknown): Promise<Review | null> => {
    const row = (await db('reviews')
      .where({ id: String(id), account_id: accountId })
      .first()) as Values | undefined;
    return row ? readReview(row) : null;
  };

  router.get('/account/reviews', requireAccount, async (_req, res) => {
    const { account } = myAccount(res);
    const rows = (await db('reviews')
      .where({ account_id: account.id })
      .orderBy([
        { column: 'created_at', order: 'desc' },
        { column: 'id', order: 'desc' },
      ])
      .select('*')) as Values[];
    const reviews = rows.map(readReview);
    // Checked-in bookings of listings still in the app, not reviewed yet: "Waiting for your review".
    const checkedIn = (await db('bookings')
      .leftJoin('reviews', 'reviews.booking_id', 'bookings.id')
      .where({ 'bookings.account_id': account.id, 'bookings.status': 'checked_in' })
      .whereNotNull('bookings.listing_id')
      .whereNull('reviews.id')
      .orderBy('bookings.starts_at', 'desc')
      .select(
        'bookings.id',
        'bookings.listing_type',
        'bookings.listing_id',
        'bookings.day',
        'bookings.start_time',
      )) as { id: string; listing_type: ListingType; listing_id: string; day: string; start_time: string }[];
    const waiting: ReviewWaitingView[] = [];
    for (const b of checkedIn) {
      const listing = await liveListing(db, b.listing_type, b.listing_id);
      if (!listing || reviewRuleOf(b.listing_type, listing) !== 'booking') continue;
      waiting.push({
        booking_id: b.id,
        listing_type: b.listing_type,
        listing_id: b.listing_id,
        listing_name: english(listing.title ?? listing.name),
        day: b.day,
        start_time: b.start_time,
      });
    }
    const names = await namesOf(db, [...reviews.map((r) => ({ type: r.listing_type, id: r.listing_id }))]);
    const result: MyReviewsView = {
      reviews: reviews.map((r) => myView(r, names.get(`${r.listing_type}:${r.listing_id}`) ?? '')),
      waiting,
    };
    res.json(result);
  });

  router.post('/account/reviews', requireAccount, async (req, res) => {
    const body = readBody(ReviewRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const listing = await liveListing(db, body.listing_type, body.listing_id);
    const rule = listing ? reviewRuleOf(body.listing_type, listing) : null;
    if (!listing || !rule) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'listing_id', message: 'not_reviewable' }] });
    }
    // A provider never reviews their own listing (Provider Agreement: no fake reviews).
    const own = await findProviderByAccount(db, account.id);
    if (own && own.id === listing.provider_id) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'listing_id', message: 'own_listing' }] });
    }
    let bookingId: string | null = null;
    if (rule === 'booking') {
      // After a checked-in booking of this listing by this visitor, one review per booking (Q122).
      const booking = body.booking_id
        ? ((await db('bookings')
            .where({
              id: body.booking_id,
              account_id: account.id,
              listing_type: body.listing_type,
              listing_id: body.listing_id,
            })
            .first('id', 'status')) as { id: string; status: string } | undefined)
        : undefined;
      if (!booking || booking.status !== 'checked_in') {
        return sendError(res, 400, 'invalid_request', {
          fields: [{ field: 'booking_id', message: 'review_needs_booking' }],
        });
      }
      if (await db('reviews').where({ booking_id: booking.id }).first('id')) {
        return sendError(res, 400, 'invalid_request', {
          fields: [{ field: 'booking_id', message: 'already_reviewed' }],
        });
      }
      bookingId = booking.id;
    } else if (
      // Once per visitor (Q122).
      await db('reviews')
        .where({ account_id: account.id, listing_type: body.listing_type, listing_id: body.listing_id })
        .first('id')
    ) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'listing_id', message: 'already_reviewed' }] });
    }
    const at = now().toISOString();
    const review: Review = {
      id: newId(now().getTime()),
      account_id: account.id,
      listing_type: body.listing_type,
      listing_id: body.listing_id,
      provider_id: typeof listing.provider_id === 'string' ? listing.provider_id : null,
      booking_id: bookingId,
      stars: body.stars,
      text: body.text,
      reply_text: null,
      replied_at: null,
      report_reason: null,
      reported_at: null,
      report_kept_at: null,
      created_at: at,
      updated_at: at,
    };
    await db('reviews').insert(toRow('reviews', review));
    await refresh();
    const listingName = english(listing.title ?? listing.name);
    await tellProvider(review, listingName, account.name);
    res.status(201).json(myView(review, listingName));
  });

  router.post('/account/reviews/:id', requireAccount, async (req, res) => {
    const body = readBody(ReviewChangeRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const before = await ownReview(account.id, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    const at = now();
    await db('reviews')
      .where({ id: before.id })
      .update({ stars: body.stars, text: body.text, updated_at: toDbTime(at) });
    await refresh();
    const names = await namesOf(db, [{ type: before.listing_type, id: before.listing_id }]);
    res.json(
      myView(
        { ...before, stars: body.stars, text: body.text, updated_at: at.toISOString() },
        names.get(`${before.listing_type}:${before.listing_id}`) ?? '',
      ),
    );
  });

  router.post('/account/reviews/:id/delete', requireAccount, async (req, res) => {
    const { account } = myAccount(res);
    const review = await ownReview(account.id, req.params.id);
    if (!review) return sendError(res, 404, 'not_found');
    await db('reviews').where({ id: review.id }).delete();
    await refresh();
    res.status(204).end();
  });

  return router;
}
