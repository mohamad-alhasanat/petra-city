// Licence documents (Stage F6; Mohamad, 2026-11-20, Q162, Q173, Q202–Q211; canvas https://claude.ai/artifact/1zQ92cWfCpdR7zaETeX9M3#page-f6).
//
// - Applicants on Tour Guides, Transportation and Places to stay send photos of their licence documents with their
//   application, and Mohamad checks one before approving them (Q206). Restaurants and Things To Do may send them too.
// - A document belongs to the business and may name one of its listings; one checked document covers the business
//   (Q203). No expiry date (Q205). Its type comes from Mohamad's Document types list, which starts empty (Q202).
// - A listing on those pages that is not live yet waits for a checked document before it is published (Q204).
// - A business with listings live when F6 started has 30 days to get one checked, with reminders when F6 starts, when 7
//   days are left and on the day; past them its listings are out of the app until one is, nothing deleted (Q173, Q208).
//   Once one is checked the date is cleared for good: losing it later changes nothing (Q211).
// - Visitors never see anything about documents (Q207). Photos are made smaller on the phone; a PDF a provider emails is
//   uploaded by Mohamad in the dashboard (Q210).
// Pure rules, tested without a server.
import { z } from 'zod';
import { contactInText } from './contact.ts';
import { DOCUMENT_CONTENT_TYPES, DOCUMENT_LISTING_TYPES, IdSchema } from './model.ts';
import type { DocumentContentType, DocumentSource, DocumentStatus, ProviderCategory } from './model.ts';

/** The categories that need a checked document (Q173, Q204, Q206). */
export const DOCUMENT_CATEGORIES = [
  'tour_guide',
  'transport',
  'accommodation',
] as const satisfies readonly ProviderCategory[];
export const needsDocuments = (category: ProviderCategory): boolean =>
  (DOCUMENT_CATEGORIES as readonly string[]).includes(category);

/** At most this many documents per business. */
export const MAX_DOCUMENTS = 10;
/** A photo from the phone, already made smaller there (Q210). */
export const PHONE_DOCUMENT_MAX_BYTES = 2_000_000;
/** A file Petra City uploads in the dashboard: a PDF a provider emailed, or a photo (Q210). */
export const DASHBOARD_DOCUMENT_MAX_BYTES = 10_000_000;
/** What a photo from the phone may be. */
export const PHONE_DOCUMENT_TYPES = ['image/webp', 'image/jpeg'] as const satisfies readonly DocumentContentType[];
/** A reason a document was not accepted, which the provider reads. */
export const DOCUMENT_NOTE_MAX = 300;
/** The days a business with listings live when F6 started has (Q173). */
export const DOCUMENT_GRACE_DAYS = 30;
/** The second reminder: this many days left (Q208). */
export const DOCUMENT_WARNING_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * What a file really is, by its first bytes (never by its name or the type it claims): a JPEG, PNG, WebP or PDF, or
 * null for anything else.
 */
export function sniffDocument(bytes: Uint8Array): DocumentContentType | null {
  const at = (i: number) => bytes[i] ?? -1;
  const ascii = (from: number, text: string) => [...text].every((c, i) => at(from + i) === c.charCodeAt(0));
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => at(i) === b)) return 'image/png';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(0, '%PDF-')) return 'application/pdf';
  return null;
}

/** The file's ending in the private folder, by what it is. */
export const DOCUMENT_EXTENSIONS: Readonly<Record<DocumentContentType, string>> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};
export const isDocumentContentType = (value: string): value is DocumentContentType =>
  (DOCUMENT_CONTENT_TYPES as readonly string[]).includes(value);

/**
 * Which reminder is due now (Q208), or null: the first notice once the 30 days are set, "7 days left" in the last 7
 * days, "the listings left the app" from the last day on. Each is sent once (`sent` counts those already sent); a
 * reminder that comes due while an earlier one was never sent replaces it, so a late check never sends two at once.
 */
export function documentReminderDue(dueAt: Date | null, sent: number, now: Date): 1 | 2 | 3 | null {
  if (!dueAt) return null;
  const left = dueAt.getTime() - now.getTime();
  const due: 1 | 2 | 3 = left <= 0 ? 3 : left <= DOCUMENT_WARNING_DAYS * DAY_MS ? 2 : 1;
  return sent < due ? due : null;
}

/** A business's listings are out of the app (Q173): its 30 days are over and no document was checked since. */
export const documentsOverdue = (dueAt: Date | null, now: Date): boolean =>
  dueAt !== null && now.getTime() >= dueAt.getTime();

/** Whole days left until the listings leave the app (0 on the last day and after). */
export const documentDaysLeft = (dueAt: Date, now: Date): number =>
  Math.max(0, Math.ceil((dueAt.getTime() - now.getTime()) / DAY_MS));

/** The 30 days from a moment (Q173). */
export const documentsDueFrom = (start: Date): Date => new Date(start.getTime() + DOCUMENT_GRACE_DAYS * DAY_MS);

/** A business's documents in a few numbers: for the app's Today and Account, and the dashboard's lists. */
export interface DocumentsSummary {
  /** Its category needs a checked document (Q173). */
  readonly required: boolean;
  readonly checked: number;
  readonly waiting: number;
  readonly refused: number;
  /** The end of its 30 days, while they run or are over (Q173); null otherwise. */
  readonly due_at: string | null;
  /** Its listings are out of the app until a document is checked. */
  readonly paused: boolean;
}

export function documentsSummary(
  category: ProviderCategory,
  documents: readonly { readonly status: DocumentStatus }[],
  dueAt: Date | null,
  now: Date,
): DocumentsSummary {
  const count = (status: DocumentStatus) => documents.filter((d) => d.status === status).length;
  return {
    required: needsDocuments(category),
    checked: count('checked'),
    waiting: count('waiting'),
    refused: count('refused'),
    due_at: dueAt ? dueAt.toISOString() : null,
    paused: documentsOverdue(dueAt, now),
  };
}

/** A document as its provider sees it in the app. */
export interface ProviderDocumentView {
  readonly id: string;
  /** A value of the Document types list (Q202), and its words; null: "Licence document" (the list was empty). */
  readonly type: string | null;
  readonly type_label: string | null;
  /** The listing it names, if any (Q203), and its name. */
  readonly listing_type: (typeof DOCUMENT_LISTING_TYPES)[number] | null;
  readonly listing_id: string | null;
  readonly listing_name: string | null;
  readonly status: DocumentStatus;
  /** Why it was not accepted. */
  readonly note: string | null;
  readonly added_by: DocumentSource;
  readonly content_type: DocumentContentType;
  readonly created_at: string;
  readonly checked_at: string | null;
  /** Its last change: a new photo changes it, so the app never shows the old one. */
  readonly updated_at: string;
}

/** GET /account/provider/documents */
export interface ProviderDocumentsView {
  readonly documents: readonly ProviderDocumentView[];
  readonly summary: DocumentsSummary;
}

/** GET /providers: the licence documents waiting to be checked (Home's Needs you), and whose waits longest. */
export interface DocumentsWaiting {
  readonly count: number;
  readonly provider_id: string | null;
  readonly business_name: string | null;
  readonly oldest: string | null;
}

/** A document as Mohamad sees it in the dashboard. */
export interface AdminDocumentView extends ProviderDocumentView {
  readonly file_name: string | null;
  readonly bytes: number;
  readonly checked_by_name: string | null;
}

/** Where a new document goes: its type (a value of the Document types list) and the listing it names, if any. */
export const DocumentPlaceSchema = z.strictObject({
  type: z.string().trim().max(64).nullable().default(null),
  listing_type: z.enum(DOCUMENT_LISTING_TYPES).nullable().default(null),
  listing_id: IdSchema.nullable().default(null),
});
export type DocumentPlace = z.infer<typeof DocumentPlaceSchema>;

/** Not accepted, with the reason the provider reads: no phone numbers, links or emails (Q89). */
export const RefuseDocumentRequestSchema = z.strictObject({
  note: z
    .string()
    .trim()
    .min(1, 'text_required')
    .max(DOCUMENT_NOTE_MAX, 'text_too_long')
    .refine((text) => !contactInText(text), 'contact_in_text'),
});

/** POST /account/provider/agreement: the provider accepts the Provider Agreement in force (Q209). */
export const AcceptAgreementRequestSchema = z.strictObject({ version: z.string().min(1).max(20) });
