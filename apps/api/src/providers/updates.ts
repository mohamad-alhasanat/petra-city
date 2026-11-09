// MARKETPLACE → Provider updates in the dashboard (B4, Mohamad 2026-11-09; Q100; the canvas's D4). Owner only.
//
//   GET  /provider-updates    what was sent, newest first (who it was for, how many received it and have seen it), and
//                             how many approved providers each category has now
//   POST /provider-updates    send an update: to every approved provider, or to those of the chosen categories
//
// An update reaches each provider on Today and in Notifications in the app, and by email. It is never changed once
// sent. "Seen" counts the providers who opened it or marked their notifications as read.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { PROVIDER_CATEGORIES, ProviderUpdateInputSchema, newId } from '@petra-city/shared';
import type { ProviderCategory, ProviderUpdateView, ProviderUpdatesView } from '@petra-city/shared';
import { providerUpdate } from '../accounts/emails.ts';
import { notificationId } from '../accounts/notifications.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission } from '../auth/guard.ts';
import { parseJson } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer } from '../mail.ts';
import { fromDbTime, toDbTime } from '../time.ts';

/** How many sent updates the dashboard lists. */
const SENT_SHOWN = 200;

/** How much of an update's message its notification carries (a notification's note holds up to 1000 characters). */
const UPDATE_PREVIEW = 300;

export interface ProviderUpdateDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
}

export function providerUpdateRoutes({ db, now, mailer = null }: ProviderUpdateDependencies): Router {
  const router = express.Router();
  const review = requirePermission('providers.review');

  /** Approved providers per category now. */
  async function providerCounts(): Promise<Record<ProviderCategory, number>> {
    const rows = (await db('providers')
      .where({ status: 'approved' })
      .select('category')
      .count({ n: '*' })
      .groupBy('category')) as { category: ProviderCategory; n: number | string }[];
    const counts = Object.fromEntries(PROVIDER_CATEGORIES.map((c) => [c, 0])) as Record<ProviderCategory, number>;
    for (const row of rows) counts[row.category] = Number(row.n);
    return counts;
  }

  async function sent(): Promise<ProviderUpdatesView> {
    const rows = (await db('provider_updates')
      .leftJoin('users', 'users.id', 'provider_updates.created_by')
      .orderBy('provider_updates.created_at', 'desc')
      .limit(SENT_SHOWN)
      .select('provider_updates.*', 'users.name as created_by_name')) as Record<string, unknown>[];
    const seenRows = (await db('account_notifications')
      .where({ kind: 'update' })
      .whereNotNull('read_at')
      .select('target_id')
      .count({ n: '*' })
      .groupBy('target_id')) as { target_id: string; n: number | string }[];
    const seen = new Map(seenRows.map((r) => [r.target_id, Number(r.n)]));
    const items = rows.map((row): ProviderUpdateView => ({
      id: String(row.id),
      title: String(row.title),
      message: String(row.message),
      audience: (parseJson(row.audience) as ProviderCategory[] | null) ?? [],
      recipients: Number(row.recipients),
      seen: seen.get(String(row.id)) ?? 0,
      created_at: fromDbTime(String(row.created_at)) as string,
      created_by_name: (row.created_by_name as string | null) ?? null,
    }));
    return { items, providers: await providerCounts() };
  }

  router.get('/provider-updates', review, async (_req, res) => {
    res.json(await sent());
  });

  router.post('/provider-updates', review, async (req, res) => {
    const body = readBody(ProviderUpdateInputSchema, req, res);
    if (!body) return;
    const query = db('providers')
      .join('accounts', 'accounts.id', 'providers.account_id')
      .where('providers.status', 'approved')
      .select('providers.account_id', 'accounts.email');
    if (body.audience.length > 0) query.whereIn('providers.category', body.audience);
    const recipients = (await query) as { account_id: string; email: string }[];
    if (recipients.length === 0) {
      return sendError(res, 400, 'invalid_request', { fields: [{ field: 'audience', message: 'no_recipients' }] });
    }

    const t = now();
    const at = toDbTime(t);
    const id = newId(t.getTime());
    const user = me(res).user;
    await db.transaction(async (trx) => {
      await trx('provider_updates').insert({
        id,
        title: body.title,
        message: body.message,
        audience: body.audience.length > 0 ? JSON.stringify(body.audience) : null,
        recipients: recipients.length,
        created_by: user.id,
        created_at: at,
      });
      for (const r of recipients) {
        await trx('account_notifications').insert({
          id: notificationId(t.getTime()),
          account_id: r.account_id,
          kind: 'update',
          subject: body.title,
          // The message's opening lines, for Today and Notifications; the whole message opens from there.
          note: body.message.slice(0, UPDATE_PREVIEW),
          target_type: 'update',
          target_id: id,
          created_at: at,
          read_at: null,
        });
      }
    });
    await writeAudit(
      db,
      {
        userId: user.id,
        action: 'update.send',
        entityType: 'provider_updates',
        entityId: id,
        after: { title: body.title, audience: body.audience, recipients: recipients.length },
      },
      t,
    );
    // By email too (Q100); a failed email never stops the others.
    if (mailer) {
      for (const r of recipients) {
        try {
          await mailer(providerUpdate(r.email, body.title, body.message));
        } catch (error) {
          console.error('Provider update email not sent:', error);
        }
      }
    }
    res.status(201).json(await sent());
  });

  return router;
}
