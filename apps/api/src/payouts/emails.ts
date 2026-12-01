// The payout emails (C4). Plain text, in English, like the account and booking emails: no links to click. To a
// provider: their payout details changed, a payout was sent with its statement (C4.2), add your payout details
// (suggestion d). To Mohamad (C4.2, suggestion c): payout day is in 2 days, and refunds that need him.
import { PETRA_TIME_ZONE, RECEIPT_ISSUER, RECEIPT_ISSUER_EMAIL, formatJod } from '@petra-city/shared';
import type { PayoutMethod, PayoutStatementView, RefundToSendView } from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';

const SIGNATURE = 'Petra City, your guide to Petra District.';

/** How a provider is paid, in words. */
export const PAYOUT_METHOD_WORDS: Readonly<Record<PayoutMethod, string>> = {
  iban: 'IBAN',
  cliq_alias: 'CliQ alias',
  cliq_mobile: 'CliQ mobile number',
};

/** "Sunday 20 December 2026, 21:14" for a moment, in Petra. */
const momentWords = (at: Date) =>
  at.toLocaleString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: PETRA_TIME_ZONE,
  });

/**
 * A provider's payout details changed (C4, my choice approved with the canvas): they are told each time, so a change
 * they did not make is seen before a payout goes there. Only the last 4 characters are written.
 */
export const payoutDetailsChanged = (to: string, method: PayoutMethod, ending: string, at: Date): MailMessage => ({
  to,
  subject: 'Your Petra City payout details were changed',
  text: [
    `Your payout details were changed on ${momentWords(at)}: ${PAYOUT_METHOD_WORDS[method]} ending ${ending}.`,
    '',
    'Petra City pays your 80% there from now on, on the 22nd of each month.',
    `If you did not change them, write to Petra City at once (${RECEIPT_ISSUER_EMAIL}) and change your password.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

const jod = (fils: number) => `${formatJod(fils)} JOD`;

/** "Tuesday 22 December 2026" for a day (YYYY-MM-DD), in Petra. */
const dayWords = (day: string) =>
  new Date(`${day}T12:00:00+03:00`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: PETRA_TIME_ZONE,
  });

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A payout was sent (C4.2, canvas board 3): the statement, with each booking's price, Petra City's 20% and the
 * provider's 80%. It is in the app's Earnings too.
 */
export const payoutSent = (to: string, s: PayoutStatementView): MailMessage => ({
  to,
  subject: `Petra City paid you ${jod(s.amount_fils)}: statement ${s.number}`,
  text: [
    `Statement ${s.number}`,
    `Payout of ${dayWords(s.payout_day)}, for your services that started by ${dayWords(s.last_service_day)}.`,
    `Paid on ${dayWords(s.paid_on)} to your ${PAYOUT_METHOD_WORDS[s.method]} ending ${s.ending}${s.reference ? ` (reference ${s.reference})` : ''}.`,
    '',
    RECEIPT_ISSUER,
    RECEIPT_ISSUER_EMAIL,
    '',
    ...s.lines.map(
      (l) =>
        `${l.code} · ${l.listing_name} · ${dayWords(l.day)}: price ${jod(l.total_fils)}, Petra City 20% ${jod(l.commission_fils)}, you ${jod(l.provider_fils)}`,
    ),
    '',
    `Paid to you: ${jod(s.amount_fils)} for ${plural(s.bookings, 'booking', 'bookings')}. Petra City paid the transfer fee.`,
    ...(s.sandbox ? ['', 'Sandbox: a test payout. No real money moved.'] : []),
    '',
    'It is also in the Petra City app: Provider Mode, Account, Earnings, Payouts.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Suggestion d: a provider owed money has no payout details, so Petra City cannot pay them. */
export const payoutDetailsNeeded = (to: string, amountFils: number, payoutDay: string): MailMessage => ({
  to,
  subject: 'Add your payout details so Petra City can pay you',
  text: [
    `Petra City owes you ${jod(amountFils)} for services that have started, in the payout of ${dayWords(payoutDay)}.`,
    '',
    'Add where to pay you (an IBAN, a CliQ alias or a CliQ mobile number) in the Petra City app: Provider Mode, Account, Earnings, Payout details. Your payout waits until then.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** One provider in Mohamad's payout-day email. */
export interface PayoutDayLine {
  readonly provider_name: string;
  readonly amount_fils: number;
  readonly method: PayoutMethod | null;
  readonly ending: string | null;
}

/** Suggestion c: payout day is in 2 days (to Mohamad): who is paid how much so far, and who has no payout details. */
export const payoutDaySoon = (
  to: string,
  payoutDay: string,
  lastServiceDay: string,
  lines: readonly PayoutDayLine[],
): MailMessage => {
  const total = lines.reduce((n, l) => n + l.amount_fils, 0);
  return {
    to,
    subject: `Payout day is ${dayWords(payoutDay)}: ${plural(lines.length, 'provider', 'providers')}, ${jod(total)} so far`,
    text: [
      `The payout of ${dayWords(payoutDay)} pays the services that started by ${dayWords(lastServiceDay)}. So far:`,
      '',
      ...lines.map(
        (l) =>
          `${l.provider_name}: ${jod(l.amount_fils)}, ${l.method && l.ending ? `${PAYOUT_METHOD_WORDS[l.method]} ending ${l.ending}` : 'no payout details yet'}`,
      ),
      '',
      'The amounts can still change until the services of the 20th have started. On payout day, open the dashboard (Marketplace, Money), send each payout, and mark it paid with the reference and the fee.',
      '',
      SIGNATURE,
    ].join('\n'),
  };
};

/** Suggestion c: refunds the payment company could not make (to Mohamad), each day until they are sent. */
export const refundsNeedYou = (to: string, refunds: readonly RefundToSendView[]): MailMessage => ({
  to,
  subject: `${plural(refunds.length, 'refund needs', 'refunds need')} you on Petra City`,
  text: [
    'The payment company could not make these refunds:',
    '',
    ...refunds.map(
      (r) =>
        `${r.code}${r.visitor ? ` · ${r.visitor}` : ''} · ${jod(r.amount_fils)} · ${r.listing_name} · since ${momentWords(new Date(r.since))}`,
    ),
    '',
    'Open the dashboard (Marketplace, Money, To do): Try again, or send it yourself and mark it Refunded by hand.',
    '',
    SIGNATURE,
  ].join('\n'),
});
