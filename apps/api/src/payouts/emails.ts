// The payout emails (C4). Plain text, in English, like the account and booking emails: no links to click.
import { PETRA_TIME_ZONE, RECEIPT_ISSUER_EMAIL } from '@petra-city/shared';
import type { PayoutMethod } from '@petra-city/shared';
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
