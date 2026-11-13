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

// ── Petra City's decisions (D3, Q129–Q132) ─────────────────────────────────────────────────────

const ourReason = (reason: string) => `Petra City's reason: ${reason}`;

/** To the visitor: Petra City removed their review, with the reason (Terms of Use §5). */
export const visitorReviewRemoved = (to: string, r: { listing: string; reason: string }): MailMessage => ({
  to,
  subject: `Your review of ${r.listing} was removed`,
  text: [
    `Petra City removed your review of ${r.listing}. It no longer shows in the app.`,
    '',
    ourReason(r.reason),
    '',
    SIGNATURE,
  ].join('\n'),
});

/** To the provider: the review they reported stays in the app (Q129, Q130). */
export const providerReportKept = (to: string, r: { listing: string; name: string }): MailMessage => ({
  to,
  subject: `Petra City kept the review of ${r.listing} that you reported`,
  text: [
    `Petra City checked the review of ${r.listing} by ${r.name || 'a visitor'} that you reported, and kept it. It stays in the app.`,
    '',
    'You can still reply to it publicly in the Petra City app: Provider Mode, Account, Reviews.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** To the provider: the review they reported was removed (Q129). */
export const providerReportRemoved = (to: string, r: { listing: string; name: string }): MailMessage => ({
  to,
  subject: `Petra City removed the review of ${r.listing} that you reported`,
  text: [
    `Petra City checked the review of ${r.listing} by ${r.name || 'a visitor'} that you reported, and removed it. It no longer shows in the app.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

/** To the provider: Petra City removed their public reply, with the reason (Q132). The review stays. */
export const providerReplyRemoved = (to: string, r: { listing: string; reason: string }): MailMessage => ({
  to,
  subject: `Your reply to a review of ${r.listing} was removed`,
  text: [
    `Petra City removed your public reply to a review of ${r.listing}. The review stays in the app.`,
    '',
    ourReason(r.reason),
    '',
    'You can write a new reply in the Petra City app: Provider Mode, Account, Reviews.',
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
