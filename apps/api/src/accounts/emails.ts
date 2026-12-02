// The emails a visitor account gets (step M1.1), in English (the product is English only for now). Plain text: no
// links to click, so a fake copy of these emails cannot lead anyone to a fake page. The code is in the subject too,
// so phones can offer to fill it in.
import { PETRA_TIME_ZONE } from '@petra-city/shared';
import type { MailMessage } from '../mail.ts';
import { CODE_TTL_MS } from './codes.ts';

const minutes = CODE_TTL_MS / 60_000;
const SIGNATURE = 'Petra City, your guide to Petra District.';

export const verifyEmail = (to: string, code: string): MailMessage => ({
  to,
  subject: `Your Petra City code: ${code}`,
  text: [
    'Welcome to Petra City.',
    '',
    `Your code to confirm this email address is ${code}`,
    '',
    `Type it in the app. It works for ${minutes} minutes.`,
    'If you did not create a Petra City account, ignore this email: nothing happens without the code.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/**
 * The code for a new password. An account made with Google that has no password yet (M1.4) gets the code that sets
 * one, worded so ("Set a password" in Account settings).
 */
export const resetPassword = (to: string, code: string, hasPassword = true): MailMessage =>
  hasPassword
    ? {
        to,
        subject: `Your Petra City password code: ${code}`,
        text: [
          `Your code to choose a new Petra City password is ${code}`,
          '',
          `Type it in the app. It works for ${minutes} minutes.`,
          'If you did not ask to reset your password, ignore this email: your password stays the same.',
          '',
          SIGNATURE,
        ].join('\n'),
      }
    : {
        to,
        subject: `Your Petra City code to set a password: ${code}`,
        text: [
          `Your code to set a password for your Petra City account is ${code}`,
          '',
          `Type it in the app. It works for ${minutes} minutes. Then you can sign in with your email and this password, or with Google as before.`,
          'If you did not ask for it, ignore this email: you still sign in with Google.',
          '',
          SIGNATURE,
        ].join('\n'),
      };

/** Sign-up with an address that already has an account: the answer to the app is the same, the email says so. */
export const alreadyRegistered = (to: string): MailMessage => ({
  to,
  subject: 'Your Petra City account',
  text: [
    'Someone, maybe you, tried to create a Petra City account with this email address. It already has one.',
    '',
    'To sign in, open Petra City, then Account, then Sign in. Made it with Google? Use Continue with Google there.',
    'Forgot your password? Choose "Forgot password" there.',
    'If it was not you, ignore this email: your account is unchanged.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/**
 * Google was linked to an account that already has a password (M1.4; the canvas, board 7). Not sent for an account
 * made with Google.
 */
export const googleAdded = (to: string): MailMessage => ({
  to,
  subject: 'Google sign-in added to your Petra City account',
  text: [
    `You can now sign in to Petra City with Google (${to}). Your password still works too.`,
    '',
    "If this wasn't you, change your Google password and write to us at once at info@siqexperiance.com.",
    '',
    SIGNATURE,
  ].join('\n'),
});

export const accountDeleted = (to: string): MailMessage => ({
  to,
  subject: 'Your Petra City account was deleted',
  text: [
    'Your Petra City account and its details were deleted, as you asked.',
    '',
    'The app keeps working without an account. You can create a new one at any time.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Mohamad approved a service-provider application (step M1.2). */
export const providerApproved = (to: string, businessName: string): MailMessage => ({
  to,
  subject: 'Your Petra City provider application was approved',
  text: [
    `Good news: ${businessName} is approved as a service provider on Petra City.`,
    '',
    'Open Petra City, then Account, and choose "Switch to Provider Mode".',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Mohamad rejected an application, with his reason (step M1.2). */
export const providerRejected = (to: string, businessName: string, reason: string): MailMessage => ({
  to,
  subject: 'Your Petra City provider application',
  text: [
    `Your application for ${businessName} was not approved this time.`,
    '',
    `The reason: ${reason}`,
    '',
    'You can change your details and apply again in Petra City, under Account.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Mohamad published a provider's listing or offer, or their change to it (M2). */
export const listingPublished = (to: string, title: string): MailMessage => ({
  to,
  subject: 'Your Petra City listing is live',
  text: [
    `"${title}" was approved and is now in Petra City.`,
    '',
    'Visitors see it once their app updates its guide (when they are online).',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** An update from Petra City to providers (B4, Q100), also on Today and in Notifications in the app. */
export const providerUpdate = (to: string, title: string, message: string): MailMessage => ({
  to,
  subject: `Petra City: ${title}`,
  text: [message, '', 'You also find it in the Petra City app: Provider Mode, Today.', '', SIGNATURE].join('\n'),
});

/** Mohamad approved a provider's business profile (B3, Q95): the "Hosted by" card shows on their listings. */
export const profilePublished = (to: string, name: string): MailMessage => ({
  to,
  subject: 'Your Petra City business profile is live',
  text: [
    `The business profile of "${name}" was approved and now shows on your listings in Petra City.`,
    '',
    'Visitors see it once their app updates its guide (when they are online).',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Mohamad sent a provider's business profile back with his reason (B3): a request to change it. */
export const profileSentBack = (to: string, name: string, reason: string): MailMessage => ({
  to,
  subject: 'Your Petra City business profile needs a change',
  text: [
    `The business profile of "${name}" needs a change before Petra City can publish it.`,
    '',
    `What to change: ${reason}`,
    '',
    'Change it and send it again in Petra City: Provider Mode, Account, Business profile.',
    'If an earlier version is live, it stays in the app meanwhile.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/**
 * Mohamad sent a provider's listing or offer back, with his reason (M2): a request to change it, not a final no
 * (Mohamad, 2026-11-07). A live version stays in the app.
 */
export const listingSentBack = (to: string, title: string, reason: string): MailMessage => ({
  to,
  subject: 'Your Petra City listing needs a change',
  text: [
    `"${title}" needs a change before Petra City can publish it.`,
    '',
    ...(reason ? [`What to change: ${reason}`, ''] : []),
    'Change it and send it again in Petra City: Account, Provider Mode, My listings.',
    'If an earlier version is live, it stays in the app meanwhile.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** A day as providers read it in an email, in Petra's time: "Sunday 20 December". */
const petraDayWords = (at: Date): string =>
  at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: PETRA_TIME_ZONE });

/**
 * Licence documents (Stage F6, Q173, Q208): the first notice. With a date, a business with listings live has 30 days
 * to get a document checked; without one, an applicant on Tour Guides, Transportation or Accommodation who sent none.
 */
export const documentsNeeded = (to: string, businessName: string, page: string, dueAt: Date | null): MailMessage => ({
  to,
  subject: 'Petra City: add your licence documents',
  text: [
    dueAt
      ? `Petra City now asks every business on ${page} for its licence documents. Your listings on ${page} leave the app on ${petraDayWords(dueAt)} unless Petra City has checked one of your documents by then.`
      : `To approve ${businessName} on ${page}, Petra City needs to check one of your licence documents.`,
    '',
    'Add a photo of each one in Petra City: Account, then Licence documents. Only Petra City sees them.',
    ...(dueAt
      ? ['Nothing is deleted: if your listings leave the app, they come back once a document is checked.']
      : []),
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Licence documents (Q208): 7 days left. */
export const documentsReminder = (to: string, businessName: string, page: string, dueAt: Date): MailMessage => ({
  to,
  subject: 'Petra City: 7 days left to add your licence documents',
  text: [
    `The listings of ${businessName} on ${page} leave the app on ${petraDayWords(dueAt)} unless Petra City has checked one of your licence documents by then.`,
    '',
    'Add a photo of each one in Petra City: Provider Mode, Account, Licence documents.',
    'If you already sent one, Petra City is checking it: you need do nothing more.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Licence documents (Q173, Q208): the 30 days are over; the listings left the app, nothing deleted. */
export const listingsPaused = (to: string, businessName: string, page: string): MailMessage => ({
  to,
  subject: 'Your Petra City listings left the app',
  text: [
    `The listings of ${businessName} on ${page} are no longer shown in Petra City: none of your licence documents was checked in time.`,
    '',
    'Nothing is deleted, and bookings already made stay as they are. Your listings come back as they were once Petra City checks one of your documents.',
    'Add a photo of each one in Petra City: Provider Mode, Account, Licence documents.',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Licence documents (Q173): a document was checked and the listings are back in the app. */
export const listingsBack = (to: string, businessName: string, page: string): MailMessage => ({
  to,
  subject: 'Your Petra City listings are back',
  text: [
    `The listings of ${businessName} on ${page} are back in Petra City.`,
    '',
    'Visitors see them once their app updates its guide (when they are online).',
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Licence documents (Q206): Petra City checked one. */
export const documentChecked = (to: string, businessName: string): MailMessage => ({
  to,
  subject: 'Petra City checked your licence document',
  text: [
    `Petra City checked a licence document of ${businessName}. One checked document covers your business.`,
    '',
    SIGNATURE,
  ].join('\n'),
});

/** Licence documents: not accepted, with what to fix. */
export const documentRefused = (to: string, businessName: string, reason: string): MailMessage => ({
  to,
  subject: 'Your Petra City licence document needs a change',
  text: [
    `Petra City could not accept a licence document of ${businessName}.`,
    '',
    `What to fix: ${reason}`,
    '',
    'Replace the photo in Petra City: Account, then Licence documents.',
    '',
    SIGNATURE,
  ].join('\n'),
});
