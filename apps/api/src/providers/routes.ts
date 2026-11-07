// Service-provider applications in the dashboard (Mohamad, 2026-11-07; step M1.2): MARKETPLACE → Service Providers.
// Owner only (providers.review): the applications hold people's phone numbers.
//
//   GET  /providers?status=pending|approved|rejected   the applications in one status, and how many in each
//   GET  /providers/:id                                one application, with its applicant's account
//   POST /providers/:id/approve                        approve the version shown (submitted_at); emails the applicant
//   POST /providers/:id/reject                         reject it with a reason, shown and emailed to the applicant;
//                                                      withdrawing an approval deletes the provider's listings and
//                                                      offers permanently (Q90), and says how many were deleted
//
// An application's details carry how many listings and offers the provider has (`owned`), so the dashboard says what
// withdrawing the approval would delete before it is done.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import {
  ApproveProviderRequestSchema,
  LISTING_TYPES,
  PROVIDER_STATUSES,
  RejectProviderRequestSchema,
  isListingType,
  isUlid,
} from '@petra-city/shared';
import type { ProviderDetail, ProviderListItem, ProviderOwned, ProviderStatus } from '@petra-city/shared';
import { providerApproved, providerRejected } from '../accounts/emails.ts';
import { writeAudit } from '../audit.ts';
import { deleteFiles, deleteProviderListings, logDeleted } from '../content/delete.ts';
import type { PackBuilder } from '../content/pack.ts';
import type { Storage } from '../storage/types.ts';
import { me, requirePermission } from '../auth/guard.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { fromDbTime, toDbTime } from '../time.ts';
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

const listItem = (row: JoinedRow): ProviderListItem => ({
  id: row.id,
  category: row.category,
  business_name: row.business_name,
  location: row.location,
  status: row.status,
  submitted_at: fromDbTime(row.submitted_at) as string,
  reviewed_at: fromDbTime(row.reviewed_at),
  account_name: row.account_name,
  account_email: row.account_email,
});

const detail = (row: JoinedRow): Omit<ProviderDetail, 'owned'> => ({
  ...listItem(row),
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

  const detailOf = async (row: JoinedRow): Promise<ProviderDetail> => ({ ...detail(row), owned: await owned(row.id) });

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
    res.json({ items: rows.map(listItem), counts });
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
    if (row.status !== 'approved') await tell(providerApproved(row.account_email, row.business_name));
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
    // A withdrawn approval: the provider's listings and offers are deleted permanently (Q90), with their photos.
    let deleted: ProviderOwned | null = null;
    if (row.status === 'approved') {
      const removed = await db.transaction((trx) => deleteProviderListings(trx, row.id));
      await deleteFiles(uploads, removed.files);
      await logDeleted(db, removed, { userId: reviewer.id, note: "The provider's approval was withdrawn" }, t);
      if (removed.deleted.some((d) => d.live) && pack) await pack.build(reviewer.id, 'provider.withdraw');
      deleted = {
        listings: removed.deleted.filter((d) => isListingType(d.type)).length,
        offers: removed.deleted.filter((d) => d.type === 'offers').length,
      };
    }
    await tell(providerRejected(row.account_email, row.business_name, body.note));
    res.json({ provider: await detailOf((await load(row.id)) as JoinedRow), ...(deleted ? { deleted } : {}) });
  });

  return router;
}
