// The dashboard's search (E1, Q135, Mohamad 2026-11-13): one box at the top of every screen. GET /search?q= finds
// records by their name; for the owner also service providers (business name, applicant name or email) and bookings
// (code, the visitor's name, the listing).
import type { BookingStatus } from './booking.ts';
import type { ContentType } from './content.ts';
import type { ContentStatus, ProviderCategory, ProviderStatus } from './model.ts';

/** Shorter words find too much; longer ones are cut. */
export const SEARCH_MIN = 2;
export const SEARCH_MAX = 100;
/** The most results of each kind. */
export const SEARCH_LIMIT = 8;

/** A record whose name holds the words; `group` is its category, type or kind, for the page that lists it. */
export interface SearchRecord {
  readonly type: ContentType;
  readonly id: string;
  readonly name: string;
  readonly status: ContentStatus;
  readonly group: string | null;
}

export interface SearchProvider {
  readonly id: string;
  readonly business_name: string;
  readonly applicant: string;
  readonly category: ProviderCategory;
  readonly status: ProviderStatus;
}

export interface SearchBooking {
  readonly id: string;
  readonly code: string;
  readonly listing_name: string;
  /** The visitor's name, or null once their account is deleted. */
  readonly visitor: string | null;
  readonly day: string;
  readonly status: BookingStatus;
}

/** GET /search: providers and bookings are null when the signed-in role may not see them. */
export interface SearchResults {
  readonly q: string;
  readonly records: readonly SearchRecord[];
  readonly providers: readonly SearchProvider[] | null;
  readonly bookings: readonly SearchBooking[] | null;
}
