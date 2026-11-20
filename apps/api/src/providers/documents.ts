// Licence documents (Stage F6; Mohamad, 2026-11-20, Q162, Q173, Q202–Q211; canvas boards 1–9).
//
// In the app (a provider, signed in; an applicant too: they send them with the application, Q206):
//   GET  /account/provider/documents                         their documents and their summary
//   POST /account/provider/documents?type=&listing=          a photo (WebP or JPEG, made smaller on the phone, Q210)
//   POST /account/provider/documents/:id/replace             a new photo for it: waiting to be checked again
//   POST /account/provider/documents/:id/delete
//   GET  /account/provider/documents/:id/file
// In the dashboard (the owner only, providers.review):
//   GET  /providers/:id/documents/:docId/file                opens it (inline, never cached)
//   POST /providers/:id/documents?type=&listing=&checked=1   a file for them: a PDF, JPEG, PNG or WebP up to 10 MB (Q210)
//   POST /providers/:id/documents/:docId/check | uncheck | refuse {note} | delete
//
// Files live in the private uploads folder, under documents/<provider>/<document>.<ending>: never in the content pack,
// never in a provider's public profile (Q207). A business's first checked document clears its 30 days for good (Q211)
// and brings its listings back if they were out (Q173). The hourly check, and the daily server job, send the reminders
// and take the listings out when the 30 days are over (Q208).
import express from 'express';
import type { NextFunction, Request, Response, Router } from 'express';
import type { Knex } from 'knex';
import {
  DASHBOARD_DOCUMENT_MAX_BYTES,
  DOCUMENT_CATEGORIES,
  DOCUMENT_CONTENT_TYPES,
  DOCUMENT_EXTENSIONS,
  LISTING_RULES,
  MAX_DOCUMENTS,
  PHONE_DOCUMENT_MAX_BYTES,
  PHONE_DOCUMENT_TYPES,
  RefuseDocumentRequestSchema,
  documentReminderDue,
  documentsOverdue,
  documentsSummary,
  isListingType,
  isUlid,
  listingFromRecord,
  needsDocuments,
  newId,
  sniffDocument,
} from '@petra-city/shared';
import type {
  AdminDocumentView,
  DocumentContentType,
  DocumentSource,
  DocumentStatus,
  DocumentsSummary,
  ListingType,
  ProviderCategory,
  ProviderDocumentView,
  ProviderDocumentsView,
} from '@petra-city/shared';
import { notify } from '../accounts/notifications.ts';
import {
  documentChecked,
  documentRefused,
  documentsNeeded,
  documentsReminder,
  listingsBack,
  listingsPaused,
} from '../accounts/emails.ts';
import { requireAccount, myAccount } from '../accounts/sessions.ts';
import { writeAudit } from '../audit.ts';
import { me, requirePermission } from '../auth/guard.ts';
import { deleteFiles } from '../content/delete.ts';
import { optionValues } from '../content/options.ts';
import type { PackBuilder } from '../content/pack.ts';
import { fromRow } from '../content/rows.ts';
import { readBody, sendError } from '../http.ts';
import type { Mailer, MailMessage } from '../mail.ts';
import { currentLevel } from '../monitoring/storage.ts';
import type { Storage } from '../storage/types.ts';
import { fromDbTime, toDbTime } from '../time.ts';
import type { ProviderRow } from './rows.ts';
import { findProviderByAccount, findProviderById } from './rows.ts';

type Values = Record<string, unknown>;

/** A provider_documents row as the database returns it. */
export interface DocumentRow {
  id: string;
  provider_id: string;
  type: string | null;
  listing_type: ListingType | null;
  listing_id: string | null;
  file_key: string;
  file_name: string | null;
  content_type: DocumentContentType;
  bytes: number | string;
  status: DocumentStatus;
  note: string | null;
  added_by: DocumentSource;
  checked_by: string | null;
  checked_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A provider as the documents need it: its business, its category and its 30 days. */
type DocumentsProvider = Pick<ProviderRow, 'id' | 'account_id' | 'category' | 'business_name' | 'status'> & {
  documents_due_at: string | null;
  documents_reminders: number | string;
};

const dueOf = (p: { documents_due_at: string | null }): Date | null => {
  const iso = fromDbTime(p.documents_due_at);
  return iso ? new Date(iso) : null;
};

// ── Reading ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A provider's documents, newest first. */
export const documentRows = async (db: Knex, providerId: string): Promise<DocumentRow[]> =>
  (await db('provider_documents').where({ provider_id: providerId }).orderBy('created_at', 'desc')) as DocumentRow[];

/** One of a provider's documents (another provider's is never revealed). */
const documentOf = async (db: Knex, providerId: string, id: string): Promise<DocumentRow | undefined> =>
  isUlid(id)
    ? ((await db('provider_documents').where({ id, provider_id: providerId }).first()) as DocumentRow | undefined)
    : undefined;

/** Whether a business has a checked document (one covers it, Q203). */
export async function hasCheckedDocument(db: Knex, providerId: string): Promise<boolean> {
  return (
    (await db('provider_documents').where({ provider_id: providerId, status: 'checked' }).first('id')) !== undefined
  );
}

/**
 * Whether publishing a provider's listing waits for a checked licence document of its business (Q204, Q211): on Tour
 * Guides, Transportation and Accommodation, a listing not live yet, or any listing while its business's listings are
 * out of the app. A change to a live listing publishes as usual.
 */
export async function documentsBlockPublish(db: Knex, providerId: string, live: boolean, now: Date): Promise<boolean> {
  const p = (await db('providers').where({ id: providerId }).first('category', 'documents_due_at')) as
    Pick<DocumentsProvider, 'category' | 'documents_due_at'> | undefined;
  if (!p || !needsDocuments(p.category)) return false;
  if (live && !documentsOverdue(dueOf(p), now)) return false;
  return !(await hasCheckedDocument(db, providerId));
}

/** A business's documents in numbers (the app's Today and Account, the dashboard's lists). */
export async function documentsSummaryOf(
  db: Knex,
  provider: Pick<DocumentsProvider, 'id' | 'category' | 'documents_due_at'>,
  now: Date,
): Promise<DocumentsSummary> {
  const rows = (await db('provider_documents').where({ provider_id: provider.id }).select('status')) as {
    status: DocumentStatus;
  }[];
  return documentsSummary(provider.category, rows, dueOf(provider), now);
}

/** Each business's documents in numbers, for a list of businesses (one query). */
export async function documentsSummaries(
  db: Knex,
  providers: readonly Pick<DocumentsProvider, 'id' | 'category' | 'documents_due_at'>[],
  now: Date,
): Promise<Map<string, DocumentsSummary>> {
  const ids = providers.map((p) => p.id);
  const rows =
    ids.length === 0
      ? []
      : ((await db('provider_documents').whereIn('provider_id', ids).select('provider_id', 'status')) as {
          provider_id: string;
          status: DocumentStatus;
        }[]);
  return new Map(
    providers.map((p) => [
      p.id,
      documentsSummary(
        p.category,
        rows.filter((r) => r.provider_id === p.id),
        dueOf(p),
        now,
      ),
    ]),
  );
}

/** The names of the listings documents name. */
async function listingNames(db: Knex, rows: readonly DocumentRow[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  for (const row of rows) {
    if (!row.listing_type || !row.listing_id || names.has(`${row.listing_type}:${row.listing_id}`)) continue;
    const listing = (await db(row.listing_type).where({ id: row.listing_id }).first()) as Values | undefined;
    if (listing) {
      const record = fromRow<Values>(row.listing_type, listing);
      names.set(`${row.listing_type}:${row.listing_id}`, listingFromRecord(row.listing_type, record).name);
    }
  }
  return names;
}

/** The words of the Document types list's values. */
async function typeLabels(db: Knex): Promise<Map<string, string>> {
  const rows = (await db('options').where({ list: 'document_type' }).select('value', 'label')) as {
    value: string;
    label: string | { en: string };
  }[];
  return new Map(
    rows.map((r) => [r.value, (typeof r.label === 'string' ? (JSON.parse(r.label) as { en: string }) : r.label).en]),
  );
}

const providerView = (
  row: DocumentRow,
  names: Map<string, string>,
  labels: Map<string, string>,
): ProviderDocumentView => ({
  id: row.id,
  type: row.type,
  type_label: row.type ? (labels.get(row.type) ?? row.type) : null,
  listing_type: row.listing_type,
  listing_id: row.listing_id,
  listing_name:
    row.listing_type && row.listing_id ? (names.get(`${row.listing_type}:${row.listing_id}`) ?? null) : null,
  status: row.status,
  note: row.note,
  added_by: row.added_by,
  content_type: row.content_type,
  created_at: fromDbTime(row.created_at) as string,
  checked_at: fromDbTime(row.checked_at),
  updated_at: fromDbTime(row.updated_at) as string,
});

/** A provider's documents as the dashboard shows them, with who checked each. */
export async function adminDocuments(db: Knex, providerId: string): Promise<AdminDocumentView[]> {
  const rows = await documentRows(db, providerId);
  const names = await listingNames(db, rows);
  const labels = await typeLabels(db);
  const checkers = new Set(rows.map((r) => r.checked_by).filter((id): id is string => id !== null));
  const users =
    checkers.size === 0
      ? new Map<string, string>()
      : new Map(
          (
            (await db('users')
              .whereIn('id', [...checkers])
              .select('id', 'name')) as { id: string; name: string }[]
          ).map((u) => [u.id, u.name]),
        );
  return rows.map((row) => ({
    ...providerView(row, names, labels),
    file_name: row.file_name,
    bytes: Number(row.bytes),
    checked_by_name: row.checked_by ? (users.get(row.checked_by) ?? null) : null,
  }));
}

async function providerDocuments(db: Knex, provider: DocumentsProvider, now: Date): Promise<ProviderDocumentsView> {
  const rows = await documentRows(db, provider.id);
  const names = await listingNames(db, rows);
  const labels = await typeLabels(db);
  return {
    documents: rows.map((row) => providerView(row, names, labels)),
    summary: documentsSummary(provider.category, rows, dueOf(provider), now),
  };
}

// ── Deleting ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Deletes every document of these businesses, rows then files: with an account, a withdrawn approval, or a rejected
 * application 14 days on (Privacy Policy). Returns how many.
 */
export async function deleteProviderDocuments(
  db: Knex,
  uploads: Storage | null,
  providerIds: readonly string[],
): Promise<number> {
  if (providerIds.length === 0) return 0;
  const keys = (await db('provider_documents').whereIn('provider_id', providerIds).pluck('file_key')) as string[];
  await db('provider_documents').whereIn('provider_id', providerIds).delete();
  await deleteFiles(uploads, keys);
  return keys.length;
}

// ── Telling the provider ───────────────────────────────────────────────────────────────────────────────────────────

/** The pages a business's listings are on, in words: its category's page (a business has one, Q173). */
const PAGE_WORDS: Readonly<Record<ProviderCategory, string>> = {
  tour_guide: 'Tour Guides',
  transport: 'Transportation',
  accommodation: 'Accommodation',
  restaurant: 'Restaurants',
  experience: 'Things To Do',
};

async function accountEmail(db: Knex, accountId: string): Promise<string | null> {
  const row = (await db('accounts').where({ id: accountId }).first('email')) as { email: string } | undefined;
  return row?.email ?? null;
}

async function send(mailer: Mailer | null, message: MailMessage | null) {
  if (!mailer || !message) return;
  try {
    await mailer(message);
  } catch (error) {
    console.error('Licence document email not sent:', error);
  }
}

// ── The 30 days (Q173, Q208) ───────────────────────────────────────────────────────────────────────────────────────

/** How long after applying an applicant who sent no document is told (the photos follow the application). */
const APPLICANT_WAIT_MS = 60 * 60 * 1000;

/** Whether a business has a listing live (published), on its category's page. */
async function hasLiveListing(db: Knex, p: Pick<DocumentsProvider, 'id' | 'category'>): Promise<boolean> {
  const table = LISTING_RULES[p.category].type;
  return (await db(table).where({ provider_id: p.id }).whereNotNull('published_data').first('id')) !== undefined;
}

export interface DocumentsCheckDependencies {
  readonly db: Knex;
  readonly mailer: Mailer | null;
  /** Builds the app's content again when listings leave it. */
  readonly pack: PackBuilder | null;
}

/**
 * Sends the reminders that are due (each once: the first notice, 7 days left, the day the listings leave) and, when a
 * business's 30 days end, builds the app's content again without its listings. Applicants on the three pages who sent
 * no document (an application made before F6, or from an older app) are told once. Safe to run twice at once.
 */
export async function runDocumentsCheck(
  { db, mailer, pack }: DocumentsCheckDependencies,
  now: Date,
): Promise<{ reminded: number; paused: number }> {
  let reminded = 0;
  let paused = 0;
  const running = (await db('providers')
    .where({ status: 'approved' })
    .whereNotNull('documents_due_at')) as DocumentsProvider[];
  for (const p of running) {
    // A business with no listing live any more has nothing to take out: its 30 days end (a new listing waits for a
    // checked document anyway, Q204).
    if (!(await hasLiveListing(db, p))) {
      await db('providers').where({ id: p.id }).update({ documents_due_at: null });
      continue;
    }
    const due = dueOf(p);
    const stage = documentReminderDue(due, Number(p.documents_reminders), now);
    if (!stage || !due) continue;
    // Only the run that moves the stage on tells the provider.
    const moved = await db('providers')
      .where({ id: p.id })
      .whereNotNull('documents_due_at')
      .andWhere('documents_reminders', '<', stage)
      .update({ documents_reminders: stage });
    if (moved !== 1) continue;
    reminded += 1;
    const email = await accountEmail(db, p.account_id);
    const page = PAGE_WORDS[p.category];
    if (stage === 3) {
      paused += 1;
      await notify(
        db,
        p.account_id,
        { kind: 'listings_paused', subject: p.business_name, target_type: 'documents' },
        now,
      );
      await send(mailer, email ? listingsPaused(email, p.business_name, page) : null);
    } else {
      await notify(
        db,
        p.account_id,
        {
          kind: stage === 1 ? 'documents_needed' : 'documents_reminder',
          subject: p.business_name,
          note: due.toISOString(),
          target_type: 'documents',
        },
        now,
      );
      await send(
        mailer,
        email
          ? stage === 1
            ? documentsNeeded(email, p.business_name, page, due)
            : documentsReminder(email, p.business_name, page, due)
          : null,
      );
    }
  }

  // An hour's wait: the app sends the application first, then its photos.
  const applicants = (await db('providers')
    .where({ status: 'pending', documents_reminders: 0 })
    .whereIn('category', DOCUMENT_CATEGORIES)
    .andWhere('submitted_at', '<=', toDbTime(new Date(now.getTime() - APPLICANT_WAIT_MS)))
    .whereNotExists(db('provider_documents').whereRaw('provider_documents.provider_id = providers.id').select('id'))
    .select('id', 'account_id', 'business_name', 'category')) as DocumentsProvider[];
  for (const p of applicants) {
    const moved = await db('providers').where({ id: p.id, documents_reminders: 0 }).update({ documents_reminders: 1 });
    if (moved !== 1) continue;
    reminded += 1;
    await notify(
      db,
      p.account_id,
      { kind: 'documents_needed', subject: p.business_name, target_type: 'application' },
      now,
    );
    const email = await accountEmail(db, p.account_id);
    await send(mailer, email ? documentsNeeded(email, p.business_name, PAGE_WORDS[p.category], null) : null);
  }

  if (paused > 0 && pack) {
    try {
      await pack.build(null, 'documents.pause');
    } catch (error) {
      console.error('Content not built after listings left the app:', error);
    }
  }
  return { reminded, paused };
}

/** Runs the check at most once an hour (per API process), on the requests that use the database. */
export function hourlyDocumentsCheck(deps: DocumentsCheckDependencies, now: () => Date) {
  let last = 0;
  return async (): Promise<void> => {
    const t = now();
    if (t.getTime() - last < 60 * 60 * 1000) return;
    last = t.getTime();
    try {
      await runDocumentsCheck(deps, t);
    } catch (error) {
      console.error('Licence documents not checked:', error);
    }
  };
}

// ── The routes ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface DocumentRoutesDependencies {
  readonly db: Knex;
  readonly now: () => Date;
  readonly uploads: Storage | null;
  readonly mailer: Mailer | null;
  readonly pack: PackBuilder | null;
}

/** An upload over its limit answers in words, not as a server error. */
function tooLarge(err: unknown, _req: Request, res: Response, next: NextFunction) {
  if ((err as { type?: string } | null)?.type === 'entity.too.large') {
    return sendError(res, 413, 'invalid_request', { fields: [{ field: 'file', message: 'file_too_large' }] });
  }
  next(err);
}

/** The listing a document names, from `?listing=places:<id>`: one of the business's own, or none. */
async function namedListing(
  db: Knex,
  providerId: string,
  value: unknown,
): Promise<{ type: ListingType; id: string } | null | 'invalid'> {
  if (value === undefined || value === null || value === '') return null;
  const [type, id] = String(value).split(':');
  if (!type || !id || !isListingType(type) || !isUlid(id)) return 'invalid';
  const own = await db(type).where({ id, provider_id: providerId }).first('id');
  return own ? { type, id } : 'invalid';
}

export function documentRoutes({ db, now, uploads, mailer, pack }: DocumentRoutesDependencies): Router {
  const router = express.Router();
  const review = requirePermission('providers.review');

  /** The signed-in account's business: an applicant or an approved provider (rejected ones apply again first). */
  async function myBusiness(res: Response): Promise<DocumentsProvider | null> {
    const row = (await findProviderByAccount(db, myAccount(res).account.id)) as DocumentsProvider | undefined;
    if (row && (row.status === 'pending' || row.status === 'approved')) return row;
    sendError(res, 403, 'not_a_provider');
    return null;
  }

  /**
   * Checks an upload and stores it; answers the problem and returns null when it cannot be kept. The type must be one of
   * the Document types list, chosen once the list has any (Q202); the listing, one of the business's own (Q203).
   */
  async function store(
    req: Request,
    res: Response,
    provider: DocumentsProvider,
    from: DocumentSource,
    t: Date,
  ): Promise<DocumentRow | null> {
    if (!uploads) {
      sendError(res, 503, 'database_unavailable');
      return null;
    }
    const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
    const sniffed = bytes && bytes.length > 0 ? sniffDocument(bytes) : null;
    const allowed: readonly string[] = from === 'provider' ? PHONE_DOCUMENT_TYPES : Object.keys(DOCUMENT_EXTENSIONS);
    if (!bytes || !sniffed || !allowed.includes(sniffed)) {
      sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_invalid' }] });
      return null;
    }
    const count = Number(
      (
        (await db('provider_documents').where({ provider_id: provider.id }).count({ n: '*' }).first()) as {
          n: number | string;
        }
      ).n,
    );
    if (count >= MAX_DOCUMENTS) {
      sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'too_many_documents' }] });
      return null;
    }
    const types = await optionValues(db, 'document_type');
    const type = typeof req.query.type === 'string' && req.query.type.trim() !== '' ? req.query.type.trim() : null;
    if (type !== null ? !types.has(type) : types.size > 0) {
      sendError(res, 400, 'invalid_request', { fields: [{ field: 'type', message: 'choice_required' }] });
      return null;
    }
    const listing = await namedListing(db, provider.id, req.query.listing);
    if (listing === 'invalid') {
      sendError(res, 400, 'invalid_request', { fields: [{ field: 'listing', message: 'choice_required' }] });
      return null;
    }
    if ((await currentLevel(db)) === 'full') {
      sendError(res, 507, 'storage_full');
      return null;
    }
    const id = newId(t.getTime());
    const key = `documents/${provider.id}/${id}.${DOCUMENT_EXTENSIONS[sniffed]}`;
    await uploads.put(key, bytes, sniffed);
    const fileName =
      from === 'petra_city' && typeof req.query.name === 'string' ? req.query.name.trim().slice(0, 200) || null : null;
    const row: DocumentRow = {
      id,
      provider_id: provider.id,
      type,
      listing_type: listing?.type ?? null,
      listing_id: listing?.id ?? null,
      file_key: key,
      file_name: fileName,
      content_type: sniffed,
      bytes: bytes.length,
      status: 'waiting',
      note: null,
      added_by: from,
      checked_by: null,
      checked_at: null,
      created_at: toDbTime(t),
      updated_at: toDbTime(t),
    };
    await db('provider_documents').insert(row);
    return row;
  }

  /** Streams a document's file: only to its provider or the owner, never cached. */
  async function sendFile(res: Response, row: DocumentRow | undefined) {
    const bytes = row && uploads ? await uploads.get(row.file_key) : null;
    if (!row || !bytes) return sendError(res, 404, 'not_found');
    res.set('Cache-Control', 'private, no-store');
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Content-Disposition', `inline; filename="document.${DOCUMENT_EXTENSIONS[row.content_type]}"`);
    res.type(row.content_type).send(Buffer.from(bytes));
  }

  const audit = (
    userId: string | null,
    action: string,
    row: Pick<DocumentRow, 'id' | 'provider_id' | 'status' | 'type'>,
    t: Date,
    note?: string,
  ) =>
    writeAudit(
      db,
      {
        userId,
        action,
        entityType: 'provider_documents',
        entityId: row.id,
        after: { provider_id: row.provider_id, status: row.status, type: row.type },
        note: note ?? null,
      },
      t,
    );

  /**
   * A document is checked (Q206): the provider is told; the business's 30 days are cleared for good (Q211) and, if its
   * listings were out of the app, they come back (Q173) and the app's content is built again.
   */
  async function checked(provider: DocumentsProvider, t: Date) {
    await notify(
      db,
      provider.account_id,
      { kind: 'document_checked', subject: provider.business_name, target_type: 'documents' },
      t,
    );
    const email = await accountEmail(db, provider.account_id);
    await send(mailer, email ? documentChecked(email, provider.business_name) : null);
    const due = dueOf(provider);
    if (!due) return;
    await db('providers')
      .where({ id: provider.id })
      .update({ documents_due_at: null, updated_at: toDbTime(t) });
    if (!documentsOverdue(due, t)) return;
    await notify(
      db,
      provider.account_id,
      { kind: 'listings_back', subject: provider.business_name, target_type: 'documents' },
      t,
    );
    await send(mailer, email ? listingsBack(email, provider.business_name, PAGE_WORDS[provider.category]) : null);
    if (pack) {
      try {
        await pack.build(null, 'documents.back');
      } catch (error) {
        console.error('Content not built after listings came back:', error);
      }
    }
  }

  // ── The app ───────────────────────────────────────────────────────────────────────────────────────────────────────

  router.get('/account/provider/documents', requireAccount, async (_req, res) => {
    const provider = await myBusiness(res);
    if (!provider) return;
    res.json(await providerDocuments(db, provider, now()));
  });

  router.post(
    '/account/provider/documents',
    requireAccount,
    express.raw({ type: [...PHONE_DOCUMENT_TYPES], limit: PHONE_DOCUMENT_MAX_BYTES }),
    tooLarge,
    async (req: Request, res: Response) => {
      const provider = await myBusiness(res);
      if (!provider) return;
      const t = now();
      const row = await store(req, res, provider, 'provider', t);
      if (!row) return;
      await audit(null, 'document.add', row, t, `By the provider ${provider.business_name}`);
      res.status(201).json(await providerDocuments(db, provider, t));
    },
  );

  router.post(
    '/account/provider/documents/:id/replace',
    requireAccount,
    express.raw({ type: [...PHONE_DOCUMENT_TYPES], limit: PHONE_DOCUMENT_MAX_BYTES }),
    tooLarge,
    async (req: Request, res: Response) => {
      const provider = await myBusiness(res);
      if (!provider) return;
      const before = await documentOf(db, provider.id, String(req.params.id));
      if (!before) return sendError(res, 404, 'not_found');
      if (!uploads) return sendError(res, 503, 'database_unavailable');
      const bytes = Buffer.isBuffer(req.body) ? new Uint8Array(req.body) : null;
      const sniffed = bytes && bytes.length > 0 ? sniffDocument(bytes) : null;
      if (!bytes || !sniffed || !(PHONE_DOCUMENT_TYPES as readonly string[]).includes(sniffed)) {
        return sendError(res, 400, 'invalid_request', { fields: [{ field: 'file', message: 'file_invalid' }] });
      }
      if ((await currentLevel(db)) === 'full') return sendError(res, 507, 'storage_full');
      const t = now();
      // A new file name, so no copy of the old photo is ever served for it.
      const key = `documents/${provider.id}/${before.id}-${t.getTime().toString(36)}.${DOCUMENT_EXTENSIONS[sniffed]}`;
      await uploads.put(key, bytes, sniffed);
      await db('provider_documents')
        .where({ id: before.id })
        .update({
          file_key: key,
          file_name: null,
          content_type: sniffed,
          bytes: bytes.length,
          status: 'waiting',
          note: null,
          added_by: 'provider',
          checked_by: null,
          checked_at: null,
          updated_at: toDbTime(t),
        });
      await deleteFiles(uploads, [before.file_key]);
      await audit(
        null,
        'document.replace',
        { ...before, status: 'waiting' },
        t,
        `By the provider ${provider.business_name}`,
      );
      res.json(await providerDocuments(db, provider, t));
    },
  );

  router.post('/account/provider/documents/:id/delete', requireAccount, async (req, res) => {
    const provider = await myBusiness(res);
    if (!provider) return;
    const before = await documentOf(db, provider.id, String(req.params.id));
    if (!before) return sendError(res, 404, 'not_found');
    const t = now();
    await db('provider_documents').where({ id: before.id }).delete();
    await deleteFiles(uploads, [before.file_key]);
    await audit(null, 'document.delete', before, t, `By the provider ${provider.business_name}`);
    res.json(await providerDocuments(db, provider, t));
  });

  router.get('/account/provider/documents/:id/file', requireAccount, async (req, res) => {
    const provider = await myBusiness(res);
    if (!provider) return;
    await sendFile(res, await documentOf(db, provider.id, String(req.params.id)));
  });

  // ── The dashboard (the owner) ─────────────────────────────────────────────────────────────────────────────────────

  async function business(res: Response, id: string): Promise<DocumentsProvider | null> {
    const row = isUlid(id) ? ((await findProviderById(db, id)) as DocumentsProvider | undefined) : undefined;
    if (!row) {
      sendError(res, 404, 'not_found');
      return null;
    }
    return row;
  }

  const answer = async (res: Response, providerId: string, status = 200) => {
    const provider = (await findProviderById(db, providerId)) as DocumentsProvider;
    res.status(status).json({
      documents: await adminDocuments(db, providerId),
      summary: await documentsSummaryOf(db, provider, now()),
    });
  };

  router.get('/providers/:id/documents/:docId/file', review, async (req, res) => {
    await sendFile(res, await documentOf(db, String(req.params.id), String(req.params.docId)));
  });

  router.post(
    '/providers/:id/documents',
    review,
    express.raw({ type: [...DOCUMENT_CONTENT_TYPES], limit: DASHBOARD_DOCUMENT_MAX_BYTES }),
    tooLarge,
    async (req: Request, res: Response) => {
      const provider = await business(res, String(req.params.id));
      if (!provider) return;
      const t = now();
      const row = await store(req, res, provider, 'petra_city', t);
      if (!row) return;
      const reviewer = me(res).user;
      await audit(reviewer.id, 'document.add', row, t);
      if (req.query.checked === '1') {
        await db('provider_documents')
          .where({ id: row.id })
          .update({ status: 'checked', checked_by: reviewer.id, checked_at: toDbTime(t), updated_at: toDbTime(t) });
        await audit(reviewer.id, 'document.check', { ...row, status: 'checked' }, t);
        await checked(provider, t);
      }
      await answer(res, provider.id, 201);
    },
  );

  router.post('/providers/:id/documents/:docId/check', review, async (req, res) => {
    const provider = await business(res, String(req.params.id));
    if (!provider) return;
    const before = await documentOf(db, provider.id, String(req.params.docId));
    if (!before) return sendError(res, 404, 'not_found');
    if (before.status !== 'checked') {
      const t = now();
      const reviewer = me(res).user;
      await db('provider_documents')
        .where({ id: before.id })
        .update({
          status: 'checked',
          note: null,
          checked_by: reviewer.id,
          checked_at: toDbTime(t),
          updated_at: toDbTime(t),
        });
      await audit(reviewer.id, 'document.check', { ...before, status: 'checked' }, t);
      await checked(provider, t);
    }
    await answer(res, provider.id);
  });

  router.post('/providers/:id/documents/:docId/uncheck', review, async (req, res) => {
    const provider = await business(res, String(req.params.id));
    if (!provider) return;
    const before = await documentOf(db, provider.id, String(req.params.docId));
    if (!before) return sendError(res, 404, 'not_found');
    if (before.status === 'checked') {
      const t = now();
      // Losing the last checked document changes nothing for live listings (Q211).
      await db('provider_documents')
        .where({ id: before.id })
        .update({ status: 'waiting', checked_by: null, checked_at: null, updated_at: toDbTime(t) });
      await audit(me(res).user.id, 'document.uncheck', { ...before, status: 'waiting' }, t);
    }
    await answer(res, provider.id);
  });

  router.post('/providers/:id/documents/:docId/refuse', review, async (req, res) => {
    const body = readBody(RefuseDocumentRequestSchema, req, res);
    if (!body) return;
    const provider = await business(res, String(req.params.id));
    if (!provider) return;
    const before = await documentOf(db, provider.id, String(req.params.docId));
    if (!before) return sendError(res, 404, 'not_found');
    const t = now();
    await db('provider_documents')
      .where({ id: before.id })
      .update({ status: 'refused', note: body.note, checked_by: null, checked_at: null, updated_at: toDbTime(t) });
    await audit(me(res).user.id, 'document.refuse', { ...before, status: 'refused' }, t);
    await notify(
      db,
      provider.account_id,
      { kind: 'document_refused', subject: provider.business_name, note: body.note, target_type: 'documents' },
      t,
    );
    const email = await accountEmail(db, provider.account_id);
    await send(mailer, email ? documentRefused(email, provider.business_name, body.note) : null);
    await answer(res, provider.id);
  });

  router.post('/providers/:id/documents/:docId/delete', review, async (req, res) => {
    const provider = await business(res, String(req.params.id));
    if (!provider) return;
    const before = await documentOf(db, provider.id, String(req.params.docId));
    if (!before) return sendError(res, 404, 'not_found');
    const t = now();
    await db('provider_documents').where({ id: before.id }).delete();
    await deleteFiles(uploads, [before.file_key]);
    await audit(me(res).user.id, 'document.delete', before, t);
    await answer(res, provider.id);
  });

  return router;
}
