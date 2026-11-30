// The sandbox's payment page (Part 6; Q102: a pretend payment company, no real money; the canvas's "3 · The payment
// page (sandbox)"), which the app opens in the phone's browser:
//
//   GET  /pay/sandbox/:key   the page: the booking, the total, and three buttons for how the test ends
//   POST /pay/sandbox/:key   outcome=paid | failed | cancelled; then the page again, saying what happened, with
//                            "Back to Petra City" (the app's own link to the booking's payment, petracity://pay/<id>)
//
// The page's key, in its address, is the only way in (kept only as a hash). Only a booking's newest page works, and
// only while its places are kept (15 minutes from booking, Q152 A) and before it starts. "Pay (test)" makes it a
// booking: confirmed at once, or waiting for the provider's answer (24 hours from now, or until the start if sooner);
// then the visitor and the provider are told, and the visitor gets the receipt (Q103). Nothing is ever charged here.
import express from 'express';
import type { Request, Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  SANDBOX_METHOD,
  formatJod,
  payByOf,
  receiptNumber,
  replyByOf,
  stayReplyBy,
  themes,
  contactsOpenOnConfirm,
} from '@petra-city/shared';
import type { Booking, Payment } from '@petra-city/shared';
import { readBooking, tellBooked } from '../bookings/routes.ts';
import type { PackBuilder } from '../content/pack.ts';
import type { Mailer } from '../mail.ts';
import { toDbTime } from '../time.ts';
import { chargeByToken, chargeEnded, chargePaid } from './payments.ts';

export interface SandboxPayDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly mailer?: Mailer | null;
  /** A booking confirmed at once counts for the Petra City order (Stage F1): the ranking file is written again. */
  readonly pack?: PackBuilder | null;
}

/** The app's own address scheme (apps/mobile/app.json). */
const APP_SCHEME = 'petracity';

const OUTCOMES = ['paid', 'failed', 'cancelled'] as const;
type Outcome = (typeof OUTCOMES)[number];

/** What the page shows: the buttons, or how it ended. */
type PageState = 'open' | 'paid' | 'failed' | 'cancelled' | 'closed';

const escape = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

const jod = (fils: number) => `${formatJod(fils)} JOD`;

/** The booking can still be paid at this moment: still waiting for its payment, within its 15 minutes, not started. */
const payable = (b: Booking, at: Date): boolean =>
  b.status === 'paying' &&
  at.getTime() < payByOf(new Date(b.created_at)).getTime() &&
  at.getTime() < Date.parse(b.starts_at);

function stateOf(charge: Payment, b: Booking, at: Date): PageState {
  if (charge.status === 'done') return 'paid';
  if (charge.status === 'failed') return 'failed';
  if (charge.status === 'cancelled') return 'cancelled';
  return payable(b, at) ? 'open' : 'closed';
}

const c = themes.dark;

/** The page, in Petra City's dark look; no scripts, nothing loaded from elsewhere. */
function page(charge: Payment, b: Booking, state: PageState, ended: Outcome | null): string {
  const back = `${APP_SCHEME}://pay/${b.id}`;
  const heading: Record<PageState, string> = {
    open: 'Payment',
    paid: 'Paid (test)',
    failed: 'The payment did not go through (test)',
    // Cancelled on this page, or closed because another page was opened or the time ran out.
    cancelled: ended === 'cancelled' ? 'Payment cancelled' : 'This payment page is closed',
    closed: 'This payment page is closed',
  };
  const words: Record<PageState, string> = {
    open: "This test page stands in for the payment company's own page, which comes later. Nothing is charged here: choose how the test should end.",
    paid: `${jod(charge.amount_fils)} · ${escape(charge.method ?? SANDBOX_METHOD)}${charge.receipt_no ? ` · receipt ${receiptNumber(charge.receipt_no)}` : ''}. Go back to Petra City for your booking code.`,
    failed: 'Nothing was charged. Go back to Petra City to try again while your places are kept.',
    cancelled:
      ended === 'cancelled'
        ? 'Nothing was charged. Go back to Petra City to try again while your places are kept.'
        : 'Nothing was charged here. Go back to Petra City to see your booking.',
    closed: 'Nothing was charged here. Go back to Petra City to see your booking.',
  };
  const buttons =
    state === 'open'
      ? `<form method="post" action="">
      <button class="primary" type="submit" name="outcome" value="paid">Pay (test)</button>
      <button class="outline" type="submit" name="outcome" value="failed">The payment fails (test)</button>
      <button class="text" type="submit" name="outcome" value="cancelled">Cancel and go back</button>
    </form>`
      : `<a class="primary" href="${escape(back)}">Back to Petra City</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Petra City · Payment (sandbox)</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; background: ${c.bg}; color: ${c.text}; font: 16px/1.5 Arimo, system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { max-width: 480px; margin: 0 auto; padding: 32px 20px 48px; display: flex; flex-direction: column; gap: 20px; }
  .eyebrow { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: ${c.highlight}; }
  h1 { margin: 0; font: 600 28px/1.2 Cinzel, Georgia, serif; }
  .sandbox { align-self: flex-start; display: inline-flex; align-items: center; min-height: 32px; padding: 4px 14px; border-radius: 9999px; background: ${c.attention}; color: ${c.onAttention}; font-weight: 700; font-size: 14px; }
  .card { display: flex; flex-direction: column; gap: 6px; padding: 24px; border-radius: 24px; background: ${c.surface}; border: 1px solid ${c.border}; }
  .card .what { margin: 0; color: ${c.textMuted}; font-size: 15px; }
  .card .amount { margin: 0; font: 600 32px/1.2 Cinzel, Georgia, serif; color: ${c.highlight}; }
  p.words { margin: 0; color: ${c.textBody}; }
  form { display: flex; flex-direction: column; gap: 12px; margin: 0; }
  button, a.primary { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 52px; padding: 0 20px; border-radius: 9999px; font: 700 16px Arimo, system-ui, sans-serif; cursor: pointer; text-decoration: none; }
  .primary { background: ${c.primary}; color: ${c.onPrimary}; border: 0; }
  .outline { background: transparent; color: ${c.text}; border: 1px solid ${c.border}; }
  .text { background: transparent; color: ${c.highlight}; border: 0; }
  button:focus-visible, a:focus-visible { outline: 2px solid ${c.highlight}; outline-offset: 3px; }
  button:active, a:active { opacity: 0.85; }
</style>
</head>
<body>
<main>
  <p class="eyebrow">Petra City</p>
  <h1>${escape(heading[state])}</h1>
  <span class="sandbox">Sandbox · no real money</span>
  <div class="card">
    <p class="what">Petra City · booking ${escape(b.code)}</p>
    <p class="what">${escape(b.listing_name)}</p>
    <p class="amount">${escape(jod(charge.amount_fils))}</p>
  </div>
  <p class="words">${words[state]}</p>
  ${buttons}
</main>
</body>
</html>`;
}

function sendPage(res: Response, status: number, html: string) {
  res
    .status(status)
    .set({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
    })
    .send(html);
}

const NOT_FOUND = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Petra City · Payment</title><style>body{margin:0;background:${c.bg};color:${c.text};font:16px/1.5 Arimo,system-ui,sans-serif}main{max-width:480px;margin:0 auto;padding:32px 20px}</style></head><body><main><h1>This payment page does not exist</h1><p>Nothing was charged. Go back to Petra City to see your booking.</p></main></body></html>`;

const outcomeOf = (value: unknown): Outcome | null =>
  (OUTCOMES as readonly unknown[]).includes(value) ? (value as Outcome) : null;

export function sandboxPayRoutes({ db, now, mailer = null, pack = null }: SandboxPayDependencies): Router {
  const router = express.Router();

  /** The page's charge and its booking, by the key in the address. */
  async function find(req: Request): Promise<{ charge: Payment; booking: Booking } | null> {
    const token = String(req.params.key ?? '');
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const charge = await chargeByToken(db, token);
    if (!charge) return null;
    const row = (await db('bookings').where({ id: charge.booking_id }).first()) as Record<string, unknown> | undefined;
    return row ? { charge, booking: readBooking(row) } : null;
  }

  router.get('/pay/sandbox/:key', async (req, res) => {
    const found = await find(req);
    if (!found) return sendPage(res, 404, NOT_FOUND);
    const at = now();
    sendPage(
      res,
      200,
      page(found.charge, found.booking, stateOf(found.charge, found.booking, at), outcomeOf(req.query.done)),
    );
  });

  router.post('/pay/sandbox/:key', express.urlencoded({ extended: false, limit: '2kb' }), async (req, res) => {
    const found = await find(req);
    if (!found) return sendPage(res, 404, NOT_FOUND);
    const outcome = outcomeOf((req.body as Record<string, unknown> | undefined)?.outcome);
    const at = now();
    const { charge, booking } = found;
    if (outcome && charge.status === 'pending' && payable(booking, at)) {
      if (outcome === 'paid') {
        const done = await db.transaction(async (trx) => {
          // One payment of a booking at a time (its row is locked on MySQL).
          if ((trx.client as { dialect?: string }).dialect === 'mysql') {
            await trx('bookings').where({ id: booking.id }).forUpdate().first('id');
          }
          const row = (await trx('bookings').where({ id: booking.id }).first()) as Record<string, unknown>;
          const current = readBooking(row);
          if (!payable(current, at)) return null;
          const paid = await chargePaid(trx, charge.id, SANDBOX_METHOD, at);
          if (!paid) return null;
          const startsAt = new Date(current.starts_at);
          const instant = current.instant;
          const b: Booking = {
            ...current,
            status: instant ? 'confirmed' : 'waiting',
            // The provider's 24 hours start once it is paid (Q106, Q107); a place to stay answers before check-in
            // closes (Stage F9).
            reply_by: instant
              ? null
              : (current.stay
                  ? stayReplyBy(at, current.day, { check_in_until: current.stay.check_in_until })
                  : replyByOf(at, startsAt)
                ).toISOString(),
            confirmed_at: instant ? at.toISOString() : null,
            // Confirmed at once: its contact details open when its free cancellation ends, or now (C4, Q262–Q264).
            contacts_open_at: instant ? contactsOpenOnConfirm(current, at) : null,
            updated_at: at.toISOString(),
          };
          await trx('bookings')
            .where({ id: b.id, status: 'paying' })
            .update({
              status: b.status,
              reply_by: b.reply_by ? toDbTime(new Date(b.reply_by)) : null,
              confirmed_at: b.confirmed_at ? toDbTime(at) : null,
              contacts_open_at: b.contacts_open_at ? toDbTime(new Date(b.contacts_open_at)) : null,
              updated_at: toDbTime(at),
            });
          return { b, paid };
        });
        if (done) await tellBooked(db, done.b, done.paid, at, mailer);
        if (done?.b.status === 'confirmed' && pack) await pack.refreshRanking();
      } else {
        await chargeEnded(db, charge.id, outcome, at);
      }
    }
    // The page again, from its own address, saying how it ended.
    res.redirect(303, `?done=${outcome ?? 'closed'}`);
  });

  return router;
}
