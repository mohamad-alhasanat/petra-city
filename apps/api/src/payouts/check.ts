// The daily money check (C4.2; suggestions c and d, Q261; cPanel → Cron Jobs, every day, scripts/money-check.ts):
// - 2 days before payout day, Mohamad gets an email with who the payout pays so far and how (suggestion c);
// - while refunds wait for him (the payment company could not make them), an email each day (suggestion c);
// - once a payout's services have all started (from the 21st), each provider it pays who has no payout details is
//   asked for them in the app and by email, once per payout (suggestion d).
import type { Knex } from 'knex';
import { addDays, nextPayout } from '@petra-city/shared';
import { send } from '../bookings/routes.ts';
import type { Mailer } from '../mail.ts';
import { toDbTime } from '../time.ts';
import { askForDetails, duePayouts, refundsToSend } from './admin.ts';
import { payoutDaySoon, refundsNeedYou } from './emails.ts';
import type { PayoutDayLine } from './emails.ts';
import { moneyBook } from './money.ts';

export interface MoneyCheckDependencies {
  readonly db: Knex;
  readonly mailer: Mailer | null;
}

export interface MoneyCheckResult {
  /** Emails to the owners: payout day soon, refunds that need them. */
  readonly owner_emails: number;
  /** Providers asked for payout details. */
  readonly asked: number;
}

/** The owners' email addresses (the dashboard's active owners). */
async function ownerEmails(db: Knex): Promise<string[]> {
  const rows = (await db('users').where({ role: 'owner', status: 'active' }).select('email')) as { email: string }[];
  return rows.map((r) => r.email);
}

export async function runMoneyCheck({ db, mailer }: MoneyCheckDependencies, at: Date): Promise<MoneyCheckResult> {
  const book = await moneyBook(db, at);
  const owners = await ownerEmails(db);
  let ownerMails = 0;

  // Payout day in 2 days: who it pays so far.
  const upcoming = nextPayout(book.today);
  if (addDays(upcoming.payout_day, -2) === book.today && owners.length > 0) {
    const ids: string[] = [];
    const lines: Omit<PayoutDayLine, 'method' | 'ending'>[] = [];
    for (const [id, plan] of book.plans) {
      if (plan.next.payout_day !== upcoming.payout_day || plan.below_minimum || plan.in_next.amount_fils === 0)
        continue;
      ids.push(id);
      lines.push({ provider_name: book.providers.get(id)?.name ?? '', amount_fils: plan.in_next.amount_fils });
    }
    const details = new Map(
      (
        (await db('payout_details').whereIn('provider_id', ids).select('provider_id', 'method', 'ending')) as {
          provider_id: string;
          method: PayoutDayLine['method'];
          ending: string;
        }[]
      ).map((d) => [d.provider_id, d]),
    );
    const full: PayoutDayLine[] = lines
      .map((l, i) => {
        const d = details.get(ids[i] as string);
        return { ...l, method: d?.method ?? null, ending: d?.ending ?? null };
      })
      .sort((a, b) => a.provider_name.localeCompare(b.provider_name));
    if (full.length > 0) {
      for (const to of owners) {
        await send(mailer, payoutDaySoon(to, upcoming.payout_day, upcoming.last_service_day, full));
        ownerMails += 1;
      }
    }
  }

  // Refunds that need Mohamad, each day until they are sent.
  const refunds = refundsToSend(book, at);
  if (refunds.length > 0) {
    for (const to of owners) {
      await send(mailer, refundsNeedYou(to, refunds));
      ownerMails += 1;
    }
  }

  // Providers the payout being made pays who have no payout details: asked once per payout.
  let asked = 0;
  const due = duePayouts(book);
  if (due.length > 0) {
    const withDetails = new Set(
      (await db('payout_details')
        .whereIn(
          'provider_id',
          due.map((d) => d.provider_id),
        )
        .pluck('provider_id')) as string[],
    );
    for (const d of due) {
      if (withDetails.has(d.provider_id) || d.account_id === '') continue;
      const plan = book.plans.get(d.provider_id);
      if (!plan) continue;
      // Asked already since this payout's services all started?
      const since = new Date(`${addDays(plan.open.last_service_day, 1)}T00:00:00+03:00`);
      const already = await db('account_notifications')
        .where({ account_id: d.account_id, kind: 'payout_details_needed' })
        .andWhere('created_at', '>=', toDbTime(since))
        .first('id');
      if (already) continue;
      await askForDetails(
        db,
        mailer,
        { id: d.provider_id, account_id: d.account_id },
        d.amount_fils,
        plan.open.payout_day,
        at,
      );
      asked += 1;
    }
  }
  return { owner_emails: ownerMails, asked };
}
