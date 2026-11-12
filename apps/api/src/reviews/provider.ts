// The provider's reviews (D2, Mohamad 2026-11-11; Q126–Q128; the canvas's P11, P11A and P11B):
//
//   GET  /account/provider/reviews                   the reviews of the provider's listings, with their numbers
//   POST /account/provider/reviews/:id/reply         reply publicly, or change the reply (one per review)
//   POST /account/provider/reviews/:id/reply/remove  remove the reply (Q126)
//   POST /account/provider/reviews/:id/report        report it, with a reason in the provider's own words (Q127)
//
// A reply shows at once under the review in the app (the reviews file is written again), as "Reply from" the
// provider's shown name. The visitor hears of the first reply only, in Notifications and by email (Q126): not of a
// change, nor of a reply written again after removing one. A report leaves the review in the app until Petra City
// decides in the dashboard (D3), one report at a time. Replies and reports are in the change log as the provider's.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  ReviewReplyRequestSchema,
  ReviewReportRequestSchema,
  canReport,
  changedAfterReply,
  firstName,
  summarize,
} from '@petra-city/shared';
import type { ListingType, ProviderReviewView, ProviderReviewsView, Review } from '@petra-city/shared';
import { notify } from '../accounts/notifications.ts';
import { requireAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow, parseJson } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { ownership, providerNote } from '../providers/own.ts';
import type { ProviderRow } from '../providers/rows.ts';
import { toDbTime } from '../time.ts';
import * as emails from './emails.ts';
import { namesOf } from './routes.ts';

export interface ReviewReplyDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  /** Rewrites the pack's reviews file (absent in some tests). */
  readonly pack?: PackBuilder | null;
  /** Tells the visitor of the first reply by email; none in some tests. */
  readonly mailer?: Mailer | null;
}

type Values = Record<string, unknown>;

export function reviewReplyRoutes({ db, now, pack = null, mailer = null }: ReviewReplyDependencies): Router {
  const router = express.Router();
  const { approvedProvider } = ownership(db);

  /** The reply shows (or leaves) at once; a failure is logged by the pack, never shown to the provider. */
  const refresh = async () => {
    if (pack) await pack.refreshReviews();
  };

  /** The provider's reviews (all their listings), newest first, with the visitors' names; or the one with this id. */
  const rowsOf = async (providerId: string, id?: string): Promise<Values[]> => {
    const query = db('reviews')
      .join('accounts', 'accounts.id', 'reviews.account_id')
      .where('reviews.provider_id', providerId)
      .orderBy([
        { column: 'reviews.created_at', order: 'desc' },
        { column: 'reviews.id', order: 'desc' },
      ])
      .select('reviews.*', 'accounts.name as visitor_name');
    if (id !== undefined) void query.andWhere('reviews.id', id);
    return (await query) as Values[];
  };

  const viewsOf = async (rows: readonly Values[]): Promise<ProviderReviewView[]> => {
    const names = await namesOf(
      db,
      rows.map((row) => ({ type: row.listing_type as ListingType, id: String(row.listing_id) })),
    );
    return rows.map((row) => {
      const { visitor_name: visitorName, ...columns } = row;
      const r = fromRow<Review>('reviews', columns);
      return {
        id: r.id,
        listing_type: r.listing_type,
        listing_id: r.listing_id,
        listing_name: names.get(`${r.listing_type}:${r.listing_id}`) ?? '',
        name: firstName(typeof visitorName === 'string' ? visitorName : ''),
        stars: r.stars,
        text: r.text,
        booked: r.booking_id !== null,
        created_at: r.created_at,
        changed_after_reply: changedAfterReply(r.updated_at, r.replied_at),
        reply: r.reply_text,
        replied_at: r.replied_at,
        reported_at: r.reported_at,
        report_reason: r.report_reason,
        report_kept_at: r.report_kept_at,
        can_report: canReport(r),
      };
    });
  };

  /** One review of the provider's listings, as they see it; another provider's is never revealed (null: 404). */
  const ownReview = async (provider: ProviderRow, id: unknown): Promise<ProviderReviewView | null> => {
    const [view] = await viewsOf(await rowsOf(provider.id, String(id)));
    return view ?? null;
  };

  /** The name visitors see the provider by: the approved business profile's, else the business name (B3). */
  const shownName = async (provider: ProviderRow): Promise<string> => {
    const row = (await db('providers').where({ id: provider.id }).first('profile_published')) as
      { profile_published: unknown } | undefined;
    const profile = row?.profile_published
      ? (parseJson(row.profile_published) as { display_name?: string } | null)
      : null;
    return profile?.display_name || provider.business_name;
  };

  /** The visitor of a review, and their email (the review goes with the account, so it is always there). */
  const visitorOf = async (reviewId: string) =>
    (await db('reviews')
      .join('accounts', 'accounts.id', 'reviews.account_id')
      .where('reviews.id', reviewId)
      .first('accounts.id as account_id', 'accounts.email')) as { account_id: string; email: string } | undefined;

  /** A change in the change log, as the provider's, on the listing the review is about. */
  const log = (provider: ProviderRow, action: string, review: ProviderReviewView, at: Date) =>
    writeAudit(
      db,
      {
        userId: null,
        action,
        entityType: review.listing_type,
        entityId: review.listing_id,
        after: { review: review.id },
        note: providerNote(provider),
      },
      at,
    );

  router.get('/account/provider/reviews', requireAccount, async (_req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const reviews = await viewsOf(await rowsOf(provider.id));
    const view: ProviderReviewsView = {
      ...summarize(reviews.map((r) => r.stars)),
      not_replied: reviews.filter((r) => r.reply === null).length,
      reviews,
    };
    res.json(view);
  });

  router.post('/account/provider/reviews/:id/reply', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(ReviewReplyRequestSchema, req, res);
    if (!body) return;
    const before = await ownReview(provider, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    const at = now();
    // The reply's own time; the review's updated_at stays the visitor's, for "Changed after your reply".
    await db('reviews')
      .where({ id: before.id })
      .update({ reply_text: body.text, replied_at: toDbTime(at) });
    await refresh();
    const first = before.reply === null;
    await log(provider, first ? 'review.reply' : 'review.reply_change', before, at);
    // Told once (Q126): only when no reply of this review was ever announced to the visitor.
    const told = await db('account_notifications').where({ kind: 'review_replied', target_id: before.id }).first('id');
    if (first && !told) {
      const visitor = await visitorOf(before.id);
      if (visitor) {
        await notify(
          db,
          visitor.account_id,
          { kind: 'review_replied', subject: before.listing_name, target_type: 'review', target_id: before.id },
          at,
        );
        await emails.deliver(
          mailer,
          emails.visitorReplied(visitor.email, {
            listing: before.listing_name,
            host: await shownName(provider),
            reply: body.text,
          }),
        );
      }
    }
    res.json(await ownReview(provider, before.id));
  });

  router.post('/account/provider/reviews/:id/reply/remove', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const before = await ownReview(provider, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    if (before.reply !== null) {
      const at = now();
      await db('reviews').where({ id: before.id }).update({ reply_text: null, replied_at: null });
      await refresh();
      await log(provider, 'review.reply_remove', before, at);
    }
    res.json(await ownReview(provider, before.id));
  });

  router.post('/account/provider/reviews/:id/report', requireAccount, async (req, res) => {
    const provider = await approvedProvider(res);
    if (!provider) return;
    const body = readBody(ReviewReportRequestSchema, req, res);
    if (!body) return;
    const before = await ownReview(provider, req.params.id);
    if (!before) return sendError(res, 404, 'not_found');
    // One report at a time: it waits until Petra City decides (D3). A review Petra City kept is reported again only
    // once the visitor has changed it (Q130); the new report waits like the first.
    if (!before.can_report) return sendError(res, 409, 'not_allowed_now');
    const at = now();
    await db('reviews')
      .where({ id: before.id })
      .update({ report_reason: body.reason, reported_at: toDbTime(at), report_kept_at: null });
    await log(provider, 'review.report', before, at);
    res.json(await ownReview(provider, before.id));
  });

  return router;
}
