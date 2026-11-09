// The app's inbox (B4, Mohamad 2026-11-09; Q98: no push notifications and no Firebase):
//
//   GET  /account/notifications         the account's newest notifications, and how many are not read yet
//   POST /account/notifications/read    these as read (ids), or all of them
//   GET  /account/updates/:id           a Provider update this account received (Q100)
//
// Each decision that already sends an email also leaves a notification here (notify): an application approved or not,
// an approval withdrawn, a listing, offer or business profile published or sent back. Provider updates leave one per
// provider (providers/updates.ts). The app reads the inbox when it opens the Account tab or Today.
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { NOTIFICATIONS_SHOWN, ReadNotificationsRequestSchema, isUlid, monotonicIds } from '@petra-city/shared';
import type {
  AccountNotificationView,
  NotificationKind,
  NotificationTarget,
  NotificationsView,
  ProviderUpdateMessage,
} from '@petra-city/shared';
import { readBody, sendError } from '../http.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import { myAccount, requireAccount } from './sessions.ts';

export interface NewNotification {
  readonly kind: NotificationKind;
  readonly subject?: string | null;
  readonly note?: string | null;
  readonly target_type?: NotificationTarget | null;
  readonly target_id?: string | null;
}

/** Notification ids, in the order they are made, even within one millisecond: the inbox lists the newest first. */
export const notificationId = monotonicIds();

/** Leaves a notification in an account's inbox. */
export async function notify(db: Knex, accountId: string, n: NewNotification, at: Date): Promise<void> {
  await db('account_notifications').insert({
    id: notificationId(at.getTime()),
    account_id: accountId,
    kind: n.kind,
    subject: n.subject ? n.subject.slice(0, 200) : null,
    note: n.note ? n.note.slice(0, 1000) : null,
    target_type: n.target_type ?? null,
    target_id: n.target_id ?? null,
    created_at: toDbTime(at),
    read_at: null,
  });
}

/** Leaves a notification for a provider (in their account's inbox). */
export async function notifyProvider(db: Knex, providerId: string, n: NewNotification, at: Date): Promise<void> {
  const row = (await db('providers').where({ id: providerId }).first('account_id')) as
    { account_id: string } | undefined;
  if (row) await notify(db, row.account_id, n, at);
}

interface NotificationRow {
  id: string;
  kind: NotificationKind;
  subject: string | null;
  note: string | null;
  target_type: NotificationTarget | null;
  target_id: string | null;
  created_at: string;
  read_at: string | null;
}

const view = (row: NotificationRow): AccountNotificationView => ({
  id: row.id,
  kind: row.kind,
  subject: row.subject,
  note: row.note,
  target_type: row.target_type,
  target_id: row.target_id,
  created_at: fromDbTime(row.created_at) as string,
  read: row.read_at !== null,
});

export function notificationRoutes({ db, now }: { db: Knex; now: () => Date }): Router {
  const router = express.Router();

  const unreadOf = async (accountId: string) =>
    Number(
      (
        (await db('account_notifications')
          .where({ account_id: accountId })
          .whereNull('read_at')
          .count({ n: '*' })
          .first()) as { n: number | string }
      ).n,
    );

  router.get('/account/notifications', requireAccount, async (_req, res) => {
    const { account } = myAccount(res);
    const rows = (await db('account_notifications')
      .where({ account_id: account.id })
      .orderBy([
        { column: 'created_at', order: 'desc' },
        { column: 'id', order: 'desc' },
      ])
      .limit(NOTIFICATIONS_SHOWN)) as NotificationRow[];
    const result: NotificationsView = { items: rows.map(view), unread: await unreadOf(account.id) };
    res.json(result);
  });

  router.post('/account/notifications/read', requireAccount, async (req, res) => {
    const body = readBody(ReadNotificationsRequestSchema, req, res);
    if (!body) return;
    const { account } = myAccount(res);
    const query = db('account_notifications').where({ account_id: account.id }).whereNull('read_at');
    if (body.ids) query.whereIn('id', body.ids);
    await query.update({ read_at: toDbTime(now()) });
    res.json({ unread: await unreadOf(account.id) });
  });

  router.get('/account/updates/:id', requireAccount, async (req, res) => {
    const id = String(req.params.id);
    if (!isUlid(id)) return sendError(res, 404, 'not_found');
    const { account } = myAccount(res);
    // Only an update this account received.
    const received = await db('account_notifications')
      .where({ account_id: account.id, kind: 'update', target_id: id })
      .first('id');
    const row = received
      ? ((await db('provider_updates').where({ id }).first()) as
          { id: string; title: string; message: string; created_at: string } | undefined)
      : undefined;
    if (!row) return sendError(res, 404, 'not_found');
    const message: ProviderUpdateMessage = {
      id: row.id,
      title: row.title,
      message: row.message,
      created_at: fromDbTime(row.created_at) as string,
    };
    res.json(message);
  });

  return router;
}
