// Service-provider applications in the dashboard (Mohamad, 2026-11-07; step M1.2): MARKETPLACE → Service Providers.
// Owner only (providers.review): the applications hold people's phone numbers.
//
//   GET  /providers?status=pending|approved|rejected   the applications in one status, and how many in each
//   GET  /providers/:id                                one application, with its applicant's account
//   POST /providers/:id/approve                        approve the version shown (submitted_at); emails the applicant
//   POST /providers/:id/reject                         reject it with a reason, shown and emailed to the applicant;
//                                                      withdrawing an approval deletes the provider's listings and
//                                                      offers permanently (Q90), and says how many were deleted
//   POST /providers/:id/profile/publish                publish the business profile waiting for review (B3, Q95)
//   POST /providers/:id/profile/send_back              send it back with a reason, shown and emailed to the provider
//
// An application's details carry how many listings and offers the provider has (`owned`), so the dashboard says what
// withdrawing the approval would delete before it is done, and the listings and offers themselves (`items`, A4,
// 2026-11-08): where each stands and a listing's quality (Q94), for the provider's page.
import express from 'express';
import type { Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  ApproveProviderRequestSchema,
  ProfileDecisionRequestSchema,
  LISTING_RULES,
  LISTING_TYPES,
  bookingStands,
  cancelledAfterSharing,
  monthOf,
  needsDocuments,
  petraDate,
  PROVIDER_STATUSES,
  RejectProviderRequestSchema,
  isListingType,
  isUlid,
  listingFromRecord,
  listingQuality,
  listingState,
  offerFromRecord,
  summarize,
} from '@petra-city/shared';
import type {
  AvailabilityStatus,
  BookingStatus,
  CancelledBy,
  ContentStatus,
  DocumentsSummary,
  DocumentsWaiting,
  ProviderBookingStats,
  ProviderClosedDay,
  Refund,
  ProviderDetail,
  ProviderItem,
  ProviderListItem,
  ProviderOwned,
  ProviderReviewStats,
  ProviderStatus,
} from '@petra-city/shared';
import { profilePublished, profileSentBack, providerApproved, providerRejected } from '../accounts/emails.ts';
import { notify } from '../accounts/notifications.ts';
import { writeAudit } from '../audit.ts';
import { emailCancelledBookings } from '../bookings/routes.ts';
import { deleteFiles, deleteProviderListings, dropUnusedMedia, logDeleted } from '../content/delete.ts';
import { recordMedia } from '../content/media.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow } from '../content/rows.ts';
import type { Storage } from '../storage/types.ts';
import { me, requirePermission } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import {
  approvedCopy,
  clearProfile,
  currentProfile,
  profileMediaIds,
  profileReview,
  providerRecord,
} from './profile.ts';
import {
  adminDocuments,
  deleteProviderDocuments,
  documentsSummaries,
  documentsSummaryOf,
  hasCheckedDocument,
} from './documents.ts';
import type { ProviderRow } from './rows.ts';

export interface ProviderReviewDependencies {
  readonly db: Knex;
  /** Tells the applicant about the decision; null when MAIL_FROM is not set (the app shows it anyway). */
  readonly mailer: Mailer | null;
  readonly now: () => Date;
  /** Builds the app's content again when a withdrawn provider's listings leave it. */
  readonly pack?: PackBuilder | null;
  /** The private uploads, where their photos are deleted from. */
  readonly uploads?: Storage | null;
}

interface JoinedRow extends ProviderRow {
  account_name: string;
  account_email: string;
  account_created_at: string;
  reviewed_by_name: string | null;
}

type Values = Record<string, unknown>;

/** Listings and offers per provider listed on their page: far beyond what one business lists. */
const ITEMS_LIMIT = 500;
/** The marked days a provider's page lists (E4): two months of a few listings fit. */
const CLOSED_DAYS_LIMIT = 200;

/** Where a listing or offer stands, as the provider sees it (listings.ts). */
const stateOf = (record: Values) =>
  listingState(
    record.status as ContentStatus,
    record.published_data !== null,
    record.review_note as string | null,
    record.provider_draft === true,
  );

const listItem = (row: JoinedRow, documents: DocumentsSummary): ProviderListItem => ({
  id: row.id,
  category: row.category,
  business_name: row.business_name,
  location: row.location,
  status: row.status,
  submitted_at: fromDbTime(row.submitted_at) as string,
  reviewed_at: fromDbTime(row.reviewed_at),
  account_name: row.account_name,
  account_email: row.account_email,
  profile_waiting: row.profile_status === 'in_review',
  documents,
});

const detail = (
  row: JoinedRow,
  documents: DocumentsSummary,
): Omit<
  ProviderDetail,
  'owned' | 'items' | 'profile' | 'bookings' | 'reviews' | 'closed_days' | 'licence_documents'
> => ({
  ...listItem(row, documents),
  phone: row.phone,
  whatsapp: row.whatsapp,
  description: row.description,
  review_note: row.review_note,
  reviewed_by_name: row.reviewed_by_name,
  account_created_at: fromDbTime(row.account_created_at) as string,
  agreement_version: row.agreement_version,
  agreement_accepted_at: fromDbTime(row.agreement_accepted_at),
});

export function providerReviewRoutes({
  db,
  mailer,
  now,
  pack = null,
  uploads = null,
}: ProviderReviewDependencies): Router {
  const router = express.Router();
  const review = requirePermission('providers.review');

  const joined = () =>
    db('providers')
      .join('accounts', 'accounts.id', 'providers.account_id')
      .leftJoin('users', 'users.id', 'providers.reviewed_by')
      .select(
        'providers.*',
        'accounts.name as account_name',
        'accounts.email as account_email',
        'accounts.created_at as account_created_at',
        'users.name as reviewed_by_name',
      );

  async function load(id: string): Promise<JoinedRow | undefined> {
    if (!isUlid(id)) return undefined;
    return (await joined().where('providers.id', id).first()) as JoinedRow | undefined;
  }

  const count = async (table: string, providerId: string) =>
    Number(
      ((await db(table).where({ provider_id: providerId }).count({ n: '*' }).first()) as { n: number | string }).n,
    );

  /** Their listings and offers now (what withdrawing the approval would delete). */
  async function owned(providerId: string): Promise<ProviderOwned> {
    let listings = 0;
    for (const type of LISTING_TYPES) listings += await count(type, providerId);
    return { listings, offers: await count('offers', providerId) };
  }

  /** Their listings and offers, newest change first: where each stands, and a listing's quality (Q94). */
  async function itemsOf(row: JoinedRow): Promise<ProviderDetail['items']> {
    const type = LISTING_RULES[row.category].type;
    const listingRows = (await db(type)
      .where({ provider_id: row.id })
      .orderBy('updated_at', 'desc')
      .limit(ITEMS_LIMIT)) as Values[];
    const listings = await Promise.all(
      listingRows.map(async (listingRow): Promise<ProviderItem> => {
        const record = fromRow<Values>(type, listingRow);
        const id = String(record.id);
        const listing = listingFromRecord(type, record);
        const photos = (await recordMedia(db, type, id)).gallery.length;
        return {
          type,
          id,
          title: listing.name,
          state: stateOf(record),
          quality: listingQuality(row.category, listing, photos).level,
          ends_on: null,
          listing_name: null,
        };
      }),
    );
    const names = new Map(listings.map((l) => [l.id, l.title]));
    const offerRows = (await db('offers')
      .where({ provider_id: row.id })
      .orderBy('updated_at', 'desc')
      .limit(ITEMS_LIMIT)) as Values[];
    const offers = offerRows.map((offerRow): ProviderItem => {
      const record = fromRow<Values>('offers', offerRow);
      const offer = offerFromRecord(record);
      return {
        type: 'offers',
        id: String(record.id),
        title: offer.title,
        state: stateOf(record),
        quality: null,
        ends_on: offer.ends_on,
        listing_name: names.get(offer.listing_id) ?? null,
      };
    });
    return { listings, offers };
  }

  /** Their bookings in numbers (C2.3), with how often they cancel (Q116), and this month's with their 80% (E4). */
  async function bookingStats(providerId: string): Promise<ProviderBookingStats> {
    const rows = (await db('bookings')
      .where({ provider_id: providerId })
      .select(
        'status',
        'cancelled_by',
        'confirmed_at',
        'day',
        'refund',
        'provider_fils',
        'no_show_at',
        'contacts_open_at',
        'ended_at',
      )) as {
      status: BookingStatus;
      cancelled_by: CancelledBy | null;
      confirmed_at: unknown;
      day: string;
      refund: Refund | null;
      provider_fils: number | string;
      no_show_at: string | null;
      contacts_open_at: string | null;
      ended_at: string | null;
    }[];
    const { month, first, next } = monthOf(petraDate(now()));
    const standing = rows.filter((r) => String(r.day) >= first && String(r.day) < next && bookingStands(r));
    const count = (test: (r: (typeof rows)[number]) => boolean) => rows.filter(test).length;
    return {
      total: rows.length,
      confirmed: count((r) => r.confirmed_at !== null && r.confirmed_at !== undefined),
      checked_in: count((r) => r.status === 'checked_in'),
      declined: count((r) => r.status === 'declined'),
      missed: count((r) => r.status === 'expired'),
      cancelled_by_provider: count((r) => r.status === 'cancelled' && r.cancelled_by === 'provider'),
      cancelled_by_visitor: count((r) => r.status === 'cancelled' && r.cancelled_by === 'visitor'),
      cancelled_by_petra_city: count((r) => r.status === 'cancelled' && r.cancelled_by === 'petra_city'),
      // C4.2 (Q265): after contact details were shared, and "Provider didn't show", apart.
      cancelled_after_sharing: count((r) =>
        cancelledAfterSharing({
          status: r.status,
          cancelled_by: r.cancelled_by,
          no_show_at: fromDbTime(r.no_show_at),
          contacts_open_at: fromDbTime(r.contacts_open_at),
          ended_at: fromDbTime(r.ended_at),
        }),
      ),
      no_shows: count((r) => r.no_show_at !== null && r.no_show_at !== undefined),
      month: {
        month,
        count: standing.length,
        provider_fils: standing.reduce((sum, r) => sum + Number(r.provider_fils), 0),
      },
    };
  }

  /** The days they marked in their listings' calendars (B2), from today in Petra, with each listing's name (E4). */
  async function closedDays(items: ProviderDetail['items']): Promise<ProviderClosedDay[]> {
    const names = new Map(items.listings.map((l) => [`${l.type}:${l.id}`, l.title]));
    const days: ProviderClosedDay[] = [];
    for (const type of LISTING_TYPES) {
      const ids = items.listings.filter((l) => l.type === type).map((l) => l.id);
      if (ids.length === 0) continue;
      const rows = (await db('listing_availability')
        .where({ listing_type: type })
        .whereIn('listing_id', ids)
        .where('day', '>=', petraDate(now()))
        .select('listing_id', 'day', 'status')) as { listing_id: string; day: string; status: AvailabilityStatus }[];
      for (const row of rows) {
        days.push({
          day: String(row.day),
          status: row.status,
          type,
          listing_id: String(row.listing_id),
          listing_name: names.get(`${type}:${String(row.listing_id)}`) ?? '',
        });
      }
    }
    return days
      .sort((a, b) => a.day.localeCompare(b.day) || a.listing_name.localeCompare(b.listing_name))
      .slice(0, CLOSED_DAYS_LIMIT);
  }

  /** Their reviews in numbers (D3): how many, the average, and the ones they reported that wait for Petra City. */
  async function reviewStats(providerId: string): Promise<ProviderReviewStats> {
    const rows = (await db('reviews')
      .where({ provider_id: providerId })
      .select('stars', 'reported_at', 'report_kept_at')) as {
      stars: number | string;
      reported_at: unknown;
      report_kept_at: unknown;
    }[];
    const { count, average } = summarize(rows.map((r) => Number(r.stars)));
    const set = (value: unknown) => value !== null && value !== undefined;
    return { count, average, reported: rows.filter((r) => set(r.reported_at) && !set(r.report_kept_at)).length };
  }

  const detailOf = async (row: JoinedRow): Promise<ProviderDetail> => {
    const p = await providerRecord(db, row.id);
    const items = await itemsOf(row);
    return {
      ...detail(row, await documentsSummaryOf(db, row, now())),
      licence_documents: await adminDocuments(db, row.id),
      owned: await owned(row.id),
      items,
      profile: p ? profileReview(p) : null,
      bookings: await bookingStats(row.id),
      reviews: await reviewStats(row.id),
      closed_days: await closedDays(items),
    };
  };

  async function tell(message: Parameters<Mailer>[0]) {
    if (!mailer) return;
    try {
      await mailer(message);
    } catch (error) {
      console.error('Provider decision email not sent:', error);
    }
  }

  router.get('/providers', review, async (req, res) => {
    const status = String(req.query.status ?? 'pending') as ProviderStatus;
    if (!(PROVIDER_STATUSES as readonly string[]).includes(status)) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'status', message: 'choice_required' }] });
    }
    // Waiting applications oldest first (a queue); decided ones newest first.
    const rows = (await joined()
      .where('providers.status', status)
      .orderBy('providers.submitted_at', status === 'pending' ? 'asc' : 'desc')
      .limit(1000)) as JoinedRow[];
    const counted = (await db('providers').select('status').count({ n: '*' }).groupBy('status')) as {
      status: ProviderStatus;
      n: number | string;
    }[];
    const counts = Object.fromEntries(PROVIDER_STATUSES.map((s) => [s, 0])) as Record<ProviderStatus, number>;
    for (const row of counted) counts[row.status] = Number(row.n);
    // Business profiles waiting for review (B3): the menu and Home count them with the applications.
    const profiles = Number(
      (
        (await db('providers')
          .where({ status: 'approved', profile_status: 'in_review' })
          .count({ n: '*' })
          .first()) as { n: number | string }
      ).n,
    );
    const documents = await documentsSummaries(db, rows, now());
    // Licence documents waiting to be checked (Stage F6): Home's Needs you counts them.
    const waiting = Number(
      (
        (await db('provider_documents').where({ status: 'waiting' }).count({ n: '*' }).first()) as {
          n: number | string;
        }
      ).n,
    );
    // The business whose document waits longest, for Home's card to open.
    const oldest = (await db('provider_documents')
      .join('providers', 'providers.id', 'provider_documents.provider_id')
      .where('provider_documents.status', 'waiting')
      .orderBy('provider_documents.created_at', 'asc')
      .first('providers.id', 'providers.business_name', 'provider_documents.created_at')) as
      { id: string; business_name: string; created_at: string } | undefined;
    const documentsWaiting: DocumentsWaiting = {
      count: waiting,
      provider_id: oldest?.id ?? null,
      business_name: oldest?.business_name ?? null,
      oldest: oldest ? fromDbTime(oldest.created_at) : null,
    };
    res.json({
      items: rows.map((row) => listItem(row, documents.get(row.id) as DocumentsSummary)),
      counts,
      profiles,
      documents_waiting: documentsWaiting,
    });
  });

  router.get('/providers/:id', review, async (req, res) => {
    const row = await load(String(req.params.id));
    if (!row) return sendError(res, 404, 'not_found');
    res.json({ provider: await detailOf(row) });
  });

  /** The application, if it is still the version the dashboard showed; a newer one is shown first (409). */
  async function shown(id: string, submittedAt: string) {
    const row = await load(id);
    if (!row) return { error: 404 as const };
    if (fromDbTime(row.submitted_at) !== submittedAt) return { error: 409 as const };
    return { row };
  }

  router.post('/providers/:id/approve', review, async (req, res) => {
    const body = readBody(ApproveProviderRequestSchema, req, res);
    if (!body) return;
    const found = await shown(String(req.params.id), body.submitted_at);
    if (found.error === 404) return sendError(res, 404, 'not_found');
    if (found.error === 409) return sendError(res, 409, 'revision_conflict');
    const { row } = found;
    // Tour Guides, Transportation and Accommodation: one checked licence document first (Q206, Stage F6).
    if (row.status !== 'approved' && needsDocuments(row.category) && !(await hasCheckedDocument(db, row.id))) {
      return sendError(res, 409, 'documents_needed');
    }
    const t = now();
    const reviewer = me(res).user;
    await db('providers')
      .where({ id: row.id })
      .update({
        status: 'approved',
        review_note: null,
        reviewed_by: reviewer.id,
        reviewed_at: toDbTime(t),
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      {
        userId: reviewer.id,
        action: 'provider.approve',
        entityType: 'providers',
        entityId: row.id,
        before: { status: row.status },
        after: { status: 'approved', category: row.category },
      },
      t,
    );
    if (row.status !== 'approved') {
      await notify(
        db,
        row.account_id,
        { kind: 'application_approved', subject: row.business_name, target_type: 'application' },
        t,
      );
      await tell(providerApproved(row.account_email, row.business_name));
    }
    res.json({ provider: await detailOf((await load(row.id)) as JoinedRow) });
  });

  /** A business profile decision on the version shown (its revision), while it waits for review (B3, Q95). */
  async function profileShown(id: string, revision: number, res: Response) {
    const row = await load(id);
    const p = row ? await providerRecord(db, row.id) : null;
    if (!row || !p) {
      sendError(res, 404, 'not_found');
      return null;
    }
    if (p.profile_revision !== revision) {
      sendError(res, 409, 'revision_conflict');
      return null;
    }
    if (row.status !== 'approved' || p.profile_status !== 'in_review') {
      sendError(res, 409, 'not_allowed_now');
      return null;
    }
    return { row, p };
  }

  router.post('/providers/:id/profile/publish', review, async (req, res) => {
    const body = readBody(ProfileDecisionRequestSchema, req, res);
    if (!body) return;
    const shownProfile = await profileShown(String(req.params.id), body.revision, res);
    if (!shownProfile) return;
    const { row, p } = shownProfile;
    const problems = profileReview(p)?.problems ?? [];
    if (problems.length > 0) return sendError(res, 422, 'publish_blocked', { problems });
    const t = now();
    const reviewer = me(res).user;
    const before = profileMediaIds(p);
    const copy = approvedCopy(p, t);
    await db('providers')
      .where({ id: row.id })
      .update({
        profile_status: 'published',
        profile_published: JSON.stringify(copy),
        profile_review_note: null,
        profile_revision: p.profile_revision + 1,
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      {
        userId: reviewer.id,
        action: 'profile.publish',
        entityType: 'providers',
        entityId: row.id,
        after: { display_name: copy.display_name },
      },
      t,
    );
    // The photos of the copy it replaces, unless the profile still uses them.
    await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, before)));
    if (pack) await pack.build(reviewer.id, 'profile.publish');
    await notify(db, row.account_id, { kind: 'profile_live', subject: copy.display_name, target_type: 'profile' }, t);
    await tell(profilePublished(row.account_email, copy.display_name));
    res.json({ provider: await detailOf((await load(row.id)) as JoinedRow) });
  });

  router.post('/providers/:id/profile/send_back', review, async (req, res) => {
    const body = readBody(ProfileDecisionRequestSchema, req, res);
    if (!body) return;
    if (!body.note)
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'note', message: 'text_required' }] });
    const shownProfile = await profileShown(String(req.params.id), body.revision, res);
    if (!shownProfile) return;
    const { row, p } = shownProfile;
    const t = now();
    const reviewer = me(res).user;
    await db('providers')
      .where({ id: row.id })
      .update({
        profile_status: 'draft',
        profile_review_note: body.note,
        profile_revision: p.profile_revision + 1,
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      {
        userId: reviewer.id,
        action: 'profile.send_back',
        entityType: 'providers',
        entityId: row.id,
        note: body.note,
      },
      t,
    );
    await notify(
      db,
      row.account_id,
      { kind: 'profile_sent_back', subject: currentProfile(p).display_name, note: body.note, target_type: 'profile' },
      t,
    );
    await tell(profileSentBack(row.account_email, currentProfile(p).display_name, body.note));
    res.json({ provider: await detailOf((await load(row.id)) as JoinedRow) });
  });

  router.post('/providers/:id/reject', review, async (req, res) => {
    const body = readBody(RejectProviderRequestSchema, req, res);
    if (!body) return;
    const found = await shown(String(req.params.id), body.submitted_at);
    if (found.error === 404) return sendError(res, 404, 'not_found');
    if (found.error === 409) return sendError(res, 409, 'revision_conflict');
    const { row } = found;
    const t = now();
    const reviewer = me(res).user;
    await db('providers')
      .where({ id: row.id })
      .update({
        status: 'rejected',
        review_note: body.note,
        reviewed_by: reviewer.id,
        reviewed_at: toDbTime(t),
        updated_at: toDbTime(t),
      });
    await writeAudit(
      db,
      {
        userId: reviewer.id,
        action: 'provider.reject',
        entityType: 'providers',
        entityId: row.id,
        before: { status: row.status },
        after: { status: 'rejected', category: row.category },
        note: body.note,
      },
      t,
    );
    // A withdrawn approval: the provider's listings and offers are deleted permanently (Q90), with their photos, and
    // their business profile with its photos (B3).
    let deleted: ProviderOwned | null = null;
    if (row.status === 'approved') {
      const removed = await db.transaction((trx) => deleteProviderListings(trx, row.id, t));
      await emailCancelledBookings(db, removed.bookings ?? [], mailer);
      await deleteFiles(uploads, removed.files);
      await logDeleted(db, removed, { userId: reviewer.id, note: "The provider's approval was withdrawn" }, t);
      const profile = await clearProfile(db, row.id);
      await deleteFiles(uploads, await db.transaction((trx) => dropUnusedMedia(trx, profile.media)));
      // Their licence documents go too, and their 30 days end (Privacy Policy, Stage F6).
      await deleteProviderDocuments(db, uploads, [row.id]);
      await db('providers').where({ id: row.id }).update({ documents_due_at: null, documents_reminders: 0 });
      if ((removed.deleted.some((d) => d.live) || profile.wasLive) && pack) {
        await pack.build(reviewer.id, 'provider.withdraw');
      }
      deleted = {
        listings: removed.deleted.filter((d) => isListingType(d.type)).length,
        offers: removed.deleted.filter((d) => d.type === 'offers').length,
      };
    }
    await notify(
      db,
      row.account_id,
      {
        kind: row.status === 'approved' ? 'approval_withdrawn' : 'application_rejected',
        subject: row.business_name,
        note: body.note,
        target_type: 'application',
      },
      t,
    );
    await tell(providerRejected(row.account_email, row.business_name, body.note));
    res.json({ provider: await detailOf((await load(row.id)) as JoinedRow), ...(deleted ? { deleted } : {}) });
  });

  return router;
}
