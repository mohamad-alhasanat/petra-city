// MARKETPLACE → Reviews in the dashboard (D3, Mohamad 2026-11-12; Q129–Q132; the canvas's DR1). The owner only
// (`reviews.manage`):
//
//   GET  /marketplace/reviews/summary           how many reported reviews wait for a decision (the menu and Home)
//   GET  /marketplace/reviews                   list=reported: the reported ones, the oldest report first;
//                                               list=all: every review, the newest first, by stars, listing, provider
//                                               and a search (listing, provider, the visitor's first name, the words)
//   GET  /marketplace/reviews/:id               one review
//   POST /marketplace/reviews/:id/keep          keep a reported review: it stays in the app and is not reported again
//                                               unless the visitor changes it (Q130); the provider is told (Q129)
//   POST /marketplace/reviews/:id/remove        remove a review, reported or not (Q131), with a reason the visitor
//                                               reads: it is deleted (Q90); the provider who reported it is told (Q129)
//   POST /marketplace/reviews/:id/reply/remove  remove the provider's public reply, with a reason the provider reads
//                                               (Q132); the review stays
//
// A decision is taken on the version the dashboard showed: a review the visitor changed meanwhile (or a reply the
// provider changed) answers 409, and the dashboard shows it again. Everyone is told in Notifications and by email
// (Q98); each decision is in the change log, on the listing. A removed review leaves nothing behind: the visitor may
// write a new one.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  CONTENT_TYPES,
  LISTING_TYPES,
  MAX_STARS,
  ReplyRemoveRequestSchema,
  ReviewKeepRequestSchema,
  ReviewRemoveRequestSchema,
  firstName,
  isListingType,
  isUlid,
  reviewStanding,
} from '@petra-city/shared';
import type {
  AdminReviewView,
  AdminReviewsView,
  ListingType,
  LocalizedText,
  Review,
  ReviewList,
  ReviewsSummary,
} from '@petra-city/shared';
import { notify, notifyProvider } from '../accounts/notifications.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission } from '../auth/guard.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow, parseJson } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { toDbTime } from '../time.ts';
import * as emails from './emails.ts';

export interface AdminReviewDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** Rewrites the pack's reviews file (absent in some tests). */
  readonly pack?: PackBuilder | null;
  readonly mailer?: Mailer | null;
}

/** The most reviews a list carries at once, and the most it reads to search them. */
const LIST_LIMIT = 500;
const SCAN_LIMIT = 5000;

type Row = Record<string, unknown>;

const english = (value: unknown): string => ((parseJson(value) as LocalizedText | null)?.en ?? '').trim();

/** Reviews with the visitor's name and the provider's business name. */
const joined = (db: Knex) =>
  db('reviews')
    .join('accounts', 'accounts.id', 'reviews.account_id')
    .leftJoin('providers', 'providers.id', 'reviews.provider_id')
    .select('reviews.*', 'accounts.name as visitor_name', 'providers.business_name as provider_name');

/** The listings' names by `${type}:${id}`: as the app shows them, or as the record reads before it is in the app. */
async function listingNames(db: Knex, rows: readonly Row[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const type of LISTING_TYPES) {
    const ids = [...new Set(rows.filter((r) => r.listing_type === type).map((r) => String(r.listing_id)))];
    if (ids.length === 0) continue;
    const field = CONTENT_TYPES[type].title;
    const found = (await db(type).whereIn('id', ids).select('id', `${field} as title`, 'published_data')) as Row[];
    for (const row of found) {
      const live = row.published_data ? (parseJson(row.published_data) as Row) : null;
      names.set(`${type}:${String(row.id)}`, english(live?.[field]) || english(row.title));
    }
  }
  return names;
}

function view(row: Row, names: ReadonlyMap<string, string>): AdminReviewView {
  const { visitor_name: visitorName, provider_name: providerName, ...columns } = row;
  const r = fromRow<Review>('reviews', columns);
  return {
    id: r.id,
    listing_type: r.listing_type,
    listing_id: r.listing_id,
    listing_name: names.get(`${r.listing_type}:${r.listing_id}`) ?? '',
    provider_id: r.provider_id,
    provider_name: typeof providerName === 'string' ? providerName : null,
    name: firstName(typeof visitorName === 'string' ? visitorName : ''),
    stars: r.stars,
    text: r.text,
    booked: r.booking_id !== null,
    created_at: r.created_at,
    updated_at: r.updated_at,
    reply: r.reply_text,
    replied_at: r.replied_at,
    standing: reviewStanding(r),
    reported_at: r.reported_at,
    report_reason: r.report_reason,
    report_kept_at: r.report_kept_at,
  };
}

export function adminReviewRoutes({ db, now, pack = null, mailer = null }: AdminReviewDependencies): Router {
  const router = express.Router();
  const manage = requirePermission('reviews.manage');

  /** The app shows the change at once; a failure is logged by the pack, never shown in the dashboard. */
  const refresh = async () => {
    if (pack) await pack.refreshReviews();
  };

  /** Reported by their provider and not decided yet. */
  const waiting = () => db('reviews').whereNotNull('reported_at').whereNull('report_kept_at');

  async function summary(): Promise<ReviewsSummary> {
    const row = (await waiting().count({ n: '*' }).first()) as { n: number | string } | undefined;
    return { reported: Number(row?.n ?? 0) };
  }

  const one = async (id: unknown): Promise<AdminReviewView | null> => {
    if (!isUlid(String(id))) return null;
    const row = (await joined(db).where('reviews.id', String(id)).first()) as Row | undefined;
    return row ? view(row, await listingNames(db, [row])) : null;
  };

  /** The email of an account, or of a provider's account. */
  const visitorOf = async (reviewId: string) =>
    (await db('reviews')
      .join('accounts', 'accounts.id', 'reviews.account_id')
      .where('reviews.id', reviewId)
      .first('accounts.id as account_id', 'accounts.email')) as { account_id: string; email: string } | undefined;
  const providerEmail = async (providerId: string): Promise<string | null> => {
    const row = (await db('providers')
      .join('accounts', 'accounts.id', 'providers.account_id')
      .where('providers.id', providerId)
      .first('accounts.email')) as { email: string } | undefined;
    return row?.email ?? null;
  };

  /** A decision in the change log, on the listing the review is about. */
  const log = (
    res: express.Response,
    action: string,
    review: AdminReviewView,
    at: Date,
    extra: { before?: unknown; note?: string } = {},
  ) =>
    writeAudit(
      db,
      {
        userId: me(res).user.id,
        action,
        entityType: review.listing_type,
        entityId: review.listing_id,
        before: extra.before,
        after: { review: review.id },
        note: extra.note ?? null,
      },
      at,
    );

  router.get('/marketplace/reviews/summary', manage, async (_req, res) => {
    res.json(await summary());
  });

  router.get('/marketplace/reviews', manage, async (req, res) => {
    const list: ReviewList = req.query.list === 'all' ? 'all' : 'reported';
    const starsParam = Number(req.query.stars);
    const stars = Number.isInteger(starsParam) && starsParam >= 1 && starsParam <= MAX_STARS ? starsParam : null;
    const provider = String(req.query.provider ?? '');
    const listingType = String(req.query.listing_type ?? '');
    const listingId = String(req.query.listing_id ?? '');
    const q = String(req.query.q ?? '')
      .trim()
      .toLowerCase()
      .slice(0, 100);

    const query = joined(db);
    if (list === 'reported') {
      void query
        .whereNotNull('reviews.reported_at')
        .whereNull('reviews.report_kept_at')
        .orderBy([
          { column: 'reviews.reported_at', order: 'asc' },
          { column: 'reviews.id', order: 'asc' },
        ]);
    } else {
      if (isUlid(provider)) void query.where('reviews.provider_id', provider);
      if (isListingType(listingType) && isUlid(listingId)) {
        void query.where({ 'reviews.listing_type': listingType, 'reviews.listing_id': listingId });
      }
      void query.orderBy([
        { column: 'reviews.created_at', order: 'desc' },
        { column: 'reviews.id', order: 'desc' },
      ]);
    }
    const rows = (await query.limit(SCAN_LIMIT)) as Row[];
    const names = await listingNames(db, rows);
    let reviews = rows.map((row) => view(row, names));
    if (list === 'all' && q) {
      reviews = reviews.filter((r) =>
        [r.listing_name, r.provider_name, r.name, r.text].some((words) => (words ?? '').toLowerCase().includes(q)),
      );
    }
    const bars = Array.from({ length: MAX_STARS }, (_, i) => reviews.filter((r) => r.stars === MAX_STARS - i).length);
    if (list === 'all' && stars !== null) reviews = reviews.filter((r) => r.stars === stars);
    const result: AdminReviewsView = { reviews: reviews.slice(0, LIST_LIMIT), bars, ...(await summary()) };
    res.json(result);
  });

  router.get('/marketplace/reviews/:id', manage, async (req, res) => {
    const review = await one(req.params.id);
    if (!review) return sendError(res, 404, 'not_found');
    res.json(review);
  });

  router.post('/marketplace/reviews/:id/keep', manage, async (req, res) => {
    const body = readBody(ReviewKeepRequestSchema, req, res);
    if (!body) return;
    const before = await one(req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    // The visitor changed it since the dashboard showed it: read it again first.
    if (before.updated_at !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const at = now();
    // Only a report that waits is decided. The review's own time stays the visitor's (Q130: reported again only
    // once they change it).
    const kept =
      before.standing === 'reported'
        ? await waiting()
            .where({ id: before.id })
            .update({ report_kept_at: toDbTime(at) })
        : 0;
    if (kept !== 1) return sendError(res, 409, 'not_allowed_now');
    await log(res, 'review.keep', before, at);
    if (before.provider_id) {
      await notifyProvider(
        db,
        before.provider_id,
        { kind: 'review_report_kept', subject: before.listing_name, target_type: 'review', target_id: before.id },
        at,
      );
      const to = await providerEmail(before.provider_id);
      await emails.deliver(
        mailer,
        to ? emails.providerReportKept(to, { listing: before.listing_name, name: before.name }) : null,
      );
    }
    res.json(await one(before.id));
  });

  router.post('/marketplace/reviews/:id/remove', manage, async (req, res) => {
    const body = readBody(ReviewRemoveRequestSchema, req, res);
    if (!body) return;
    const before = await one(req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    if (before.updated_at !== body.updated_at) return sendError(res, 409, 'revision_conflict');
    const visitor = await visitorOf(before.id);
    const at = now();
    // Deleted for good (Q90): its words are kept nowhere, only that it was removed, by whom and why.
    const deleted = await db('reviews').where({ id: before.id }).delete();
    if (deleted !== 1) return sendError(res, 404, 'not_found');
    await refresh();
    await log(res, 'review.remove', before, at, {
      before: { stars: before.stars, reported: before.standing === 'reported' },
      note: body.reason,
    });
    if (visitor) {
      await notify(
        db,
        visitor.account_id,
        {
          kind: 'review_removed',
          subject: before.listing_name,
          note: body.reason,
          target_type: 'review',
          target_id: before.id,
        },
        at,
      );
      await emails.deliver(
        mailer,
        emails.visitorReviewRemoved(visitor.email, { listing: before.listing_name, reason: body.reason }),
      );
    }
    // The provider who reported it, and waits for the decision, is told (Q129).
    if (before.standing === 'reported' && before.provider_id) {
      await notifyProvider(
        db,
        before.provider_id,
        { kind: 'review_report_removed', subject: before.listing_name, target_type: 'review', target_id: before.id },
        at,
      );
      const to = await providerEmail(before.provider_id);
      await emails.deliver(
        mailer,
        to ? emails.providerReportRemoved(to, { listing: before.listing_name, name: before.name }) : null,
      );
    }
    res.status(204).end();
  });

  router.post('/marketplace/reviews/:id/reply/remove', manage, async (req, res) => {
    const body = readBody(ReplyRemoveRequestSchema, req, res);
    if (!body) return;
    const before = await one(req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    // The provider changed or removed the reply since the dashboard showed it.
    if (before.reply === null || before.replied_at !== body.replied_at) {
      return sendError(res, 409, 'revision_conflict');
    }
    const at = now();
    await db('reviews').where({ id: before.id }).update({ reply_text: null, replied_at: null });
    await refresh();
    await log(res, 'review.reply_delete', before, at, { note: body.reason });
    if (before.provider_id) {
      await notifyProvider(
        db,
        before.provider_id,
        {
          kind: 'review_reply_removed',
          subject: before.listing_name,
          note: body.reason,
          target_type: 'review',
          target_id: before.id,
        },
        at,
      );
      const to = await providerEmail(before.provider_id);
      await emails.deliver(
        mailer,
        to ? emails.providerReplyRemoved(to, { listing: before.listing_name, reason: body.reason }) : null,
      );
    }
    res.json(await one(before.id));
  });

  return router;
}
