// Contact details stay with Petra City (Q89, Mohamad 2026-11-07): visitors book in the app, so a provider's phone,
// WhatsApp and website are never shown to them, and a listing's own texts must not carry them either (the provider
// would be reached outside the app, around the 20% commission).

/** Digits in a row (with spaces, dashes, dots or brackets) that make a phone number: 9 digits or more. */
const DIGIT_RUN = /\+?\d[\d\s\-().]{7,}\d/g;
const PHONE_DIGITS = 9;
/** A web address, a WhatsApp link, or an email address. */
const LINK = /(https?:\/\/|www\.|wa\.me|\b[\w.+-]+@[\w-]+\.[a-z]{2,}\b|\b[\w-]+\.(com|net|org|jo|io|me|co)\b)/i;

/** True when a text holds a phone number, a link or an email address. Dates (8 digits) and prices do not count. */
export function contactInText(text: string | null | undefined): boolean {
  if (!text) return false;
  if (LINK.test(text)) return true;
  for (const match of text.matchAll(DIGIT_RUN)) {
    if (match[0].replace(/\D/g, '').length >= PHONE_DIGITS) return true;
  }
  return false;
}

/** The record fields that hold a provider's own words, checked before publishing (visitor-facing text). */
export const LISTING_TEXT_FIELDS = [
  'name',
  'title',
  'summary',
  'description',
  'notes',
  'details',
  'price_info',
  /** A bookable listing's meeting point in words (C1). */
  'meeting_point',
] as const;

/** The columns that hold a provider's contact: kept for Petra City, never in the content pack (Q89). */
export const CONTACT_FIELDS = ['phone', 'whatsapp', 'website'] as const;
