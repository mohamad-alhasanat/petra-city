// GET /search (E1, Q135, Mohamad 2026-11-13): the dashboard's search box. Records by their English name, for everyone
// signed in; for the owner also service providers (business name, applicant name or email) and bookings (code, the
// visitor's name, the listing). A few of each, the most recent first.
// Record names are matched here, not in SQL: they are stored as JSON ({"en": …}) and the content tables are small.
// Providers and bookings are plain text columns, matched with LIKE (the same in MySQL and SQLite).
import express from 'express';
import type { Router } from 'express';
import type { Knex } from 'knex';
import { CONTENT_TYPES, CONTENT_TYPE_NAMES, SEARCH_LIMIT, SEARCH_MAX, SEARCH_MIN, can } from '@petra-city/shared';
import type {
  BookingStatus,
  ContentStatus,
  LocalizedText,
  ProviderCategory,
  ProviderStatus,
  SearchBooking,
  SearchProvider,
  SearchRecord,
  SearchResults,
} from '@petra-city/shared';
import { me, requireUser } from '../auth/guard.ts';
import { parseJson } from '../content/rows.ts';

type Row = Record<string, unknown>;

/** The field that sorts a shared table into categories: a place's category, a service's type, an experience's kind. */
const GROUP_FIELD: Readonly<Partial<Record<string, string>>> = {
  places: 'category',
  amenities: 'type',
  activities: 'kind',
};

const english = (value: unknown): string => ((parseJson(value) as LocalizedText | null)?.en ?? '').trim();
const text = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));
/** A LIKE pattern for the words anywhere, the LIKE signs in them taken as plain characters ('!' escapes). */
const anywhere = (words: string) => `%${words.replace(/[!%_]/g, '!$&')}%`;
const LIKE = "lower(??) like ? escape '!'";

export function searchRoutes({ db }: { db: Knex }): Router {
  const router = express.Router();

  router.get('/search', requireUser, async (req, res) => {
    const { user } = me(res);
    const q = text(req.query.q).trim().slice(0, SEARCH_MAX);
    const seesProviders = can(user.role, 'providers.review');
    const seesBookings = can(user.role, 'bookings.manage');
    if (q.length < SEARCH_MIN) {
      const empty: SearchResults = {
        q,
        records: [],
        providers: seesProviders ? [] : null,
        bookings: seesBookings ? [] : null,
      };
      res.json(empty);
      return;
    }
    const needle = q.toLowerCase();
    const pattern = anywhere(needle);

    const found: { record: SearchRecord; changed: string }[] = [];
    for (const type of CONTENT_TYPE_NAMES) {
      const nameField = CONTENT_TYPES[type].title;
      const groupField = GROUP_FIELD[type];
      const columns = ['id', nameField, 'status', 'updated_at', ...(groupField ? [groupField] : [])];
      const rows = (await db(type).select(columns)) as Row[];
      for (const row of rows) {
        const name = english(row[nameField]);
        if (!name.toLowerCase().includes(needle)) continue;
        found.push({
          record: {
            type,
            id: text(row.id),
            name,
            status: row.status as ContentStatus,
            group: groupField ? text(row[groupField]) || null : null,
          },
          changed: text(row.updated_at),
        });
      }
    }
    const records = found
      .sort((a, b) => b.changed.localeCompare(a.changed))
      .slice(0, SEARCH_LIMIT)
      .map((f) => f.record);

    let providers: SearchProvider[] | null = null;
    if (seesProviders) {
      const rows = (await db('providers')
        .leftJoin('accounts', 'accounts.id', 'providers.account_id')
        .where((w) =>
          w
            .whereRaw(LIKE, ['providers.business_name', pattern])
            .orWhereRaw(LIKE, ['accounts.name', pattern])
            .orWhereRaw(LIKE, ['accounts.email', pattern]),
        )
        .orderBy('providers.submitted_at', 'desc')
        .limit(SEARCH_LIMIT)
        .select(
          'providers.id',
          'providers.business_name',
          'providers.category',
          'providers.status',
          'accounts.name as applicant',
        )) as Row[];
      providers = rows.map((r) => ({
        id: text(r.id),
        business_name: text(r.business_name),
        applicant: text(r.applicant),
        category: r.category as ProviderCategory,
        status: r.status as ProviderStatus,
      }));
    }

    let bookings: SearchBooking[] | null = null;
    if (seesBookings) {
      const rows = (await db('bookings')
        .leftJoin('accounts', 'accounts.id', 'bookings.account_id')
        .where((w) =>
          w
            .whereRaw(LIKE, ['bookings.code', pattern])
            .orWhereRaw(LIKE, ['bookings.listing_name', pattern])
            .orWhereRaw(LIKE, ['accounts.name', pattern]),
        )
        .orderBy('bookings.created_at', 'desc')
        .limit(SEARCH_LIMIT)
        .select(
          'bookings.id',
          'bookings.code',
          'bookings.listing_name',
          'bookings.day',
          'bookings.status',
          'accounts.name as visitor',
        )) as Row[];
      bookings = rows.map((r) => ({
        id: text(r.id),
        code: text(r.code),
        listing_name: text(r.listing_name),
        visitor: r.visitor == null ? null : text(r.visitor),
        day: text(r.day).slice(0, 10),
        status: r.status as BookingStatus,
      }));
    }

    const results: SearchResults = { q, records, providers, bookings };
    res.json(results);
  });

  return router;
}
