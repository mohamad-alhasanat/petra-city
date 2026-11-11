// The review emails (D2, Mohamad 2026-11-11; Q98: by email and in Notifications, no push; Q126). Plain text, in
// English, like the booking emails: no links to click.
import type { MailMessage, Mailer } from '../mail.ts';

const SIGNATURE = 'Petra City, your guide to Petra District.';
const starsWords = (n: number) => (n === 1 ? '1 star' : `${n} stars`);

/** To the provider: a new review of one of their listings. */
export const providerNewReview = (
  to: string,
  r: { listing: string; name: string; stars: number; text: string | null },
): MailMessage => ({
  to,
  subject: `New review of ${r.listing}: ${starsWords(r.stars)}`,
  text: [
    `${r.name || 'A visitor'} gave ${r.listing} ${starsWords(r.stars)}.`,
    ...(r.text ? ['', r.text] : []),
    '',
    'You can reply publicly in the Petra City app: Provider Mode, Account, Reviews. Everyone who reads the review sees your reply.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** To the visitor: the provider's first public reply to their review (Q126). */
export const visitorReplied = (to: string, r: { listing: string; host: string; reply: string }): MailMessage => ({
  to,
  subject: `${r.host} replied to your review of ${r.listing}`,
  text: [
    `${r.host} replied to your review of ${r.listing}:`,
    '',
    r.reply,
    '',
    'You can read it in the Petra City app, under Account, My reviews.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Sends an email when there is a mailer; a failure is logged, never shown to the person acting. */
export async function deliver(mailer: Mailer | null | undefined, message: MailMessage | null): Promise<void> {
  if (!mailer || !message) return;
  try {
    await mailer(message);
  } catch (error) {
    console.error('Review email not sent:', error);
  }
}
