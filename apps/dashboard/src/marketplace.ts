// How much waits in MARKETPLACE (A4, Mohamad 2026-11-08): listings and offers to review, applications to decide,
// business profiles to review (B3), bookings a provider has not answered after 20 hours (C2.3), with this month's
// bookings for Home, and reported reviews to decide (D3); with the providers' own options waiting in Choice lists
// (Part 4).
// The menu and Home show it; it is read again when the screen changes and after a decision taken in place.
import { useEffect, useState } from 'react';
import type {
  BookingMonth,
  BookingsSummary,
  MoneySummaryView,
  ProviderStatus,
  ReviewsSummary,
} from '@petra-city/shared';
import { api } from './api.ts';

export interface Waiting {
  readonly listings: number;
  readonly applications: number;
  readonly profiles: number;
  /** Bookings a provider has not answered after 20 hours (C2.3). */
  readonly bookings: number;
  /** This month's bookings that stand, and their money as booked (Q121); null without them. */
  readonly month: BookingMonth | null;
  /** Reviews a provider reported, waiting for a decision (D3). */
  readonly reviews: number;
  /** Providers' own options waiting in Choice lists (Part 4). */
  readonly options: number;
  /** Money (C4.2): refunds to send, chargebacks to answer and providers to pay. */
  readonly money: number;
}

const CHANGED = 'petra:marketplace-changed';

/** Tells the menu and Home that something was published, sent back, approved or refused. */
export function marketplaceChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
}

/** The counts, for the owner (`enabled`); `key` reloads them (the current screen). */
export function useWaiting(enabled: boolean, key?: unknown): Waiting | null {
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [changes, setChanges] = useState(0);

  useEffect(() => {
    const changed = () => setChanges((n) => n + 1);
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    Promise.all([
      api<{ items: unknown[] }>('/marketplace/listings'),
      api<{ counts: Record<ProviderStatus, number>; profiles?: number }>('/providers?status=pending'),
      // Bookings (C2.3): without them (an older server), the rest still shows.
      api<BookingsSummary>('/marketplace/bookings/summary').catch(() => null),
      // Reviews (D3): the same.
      api<ReviewsSummary>('/marketplace/reviews/summary').catch(() => null),
      // Providers' own options (Part 4): the same.
      api<{ suggestions: unknown[] }>('/options/suggestions').catch(() => null),
      // Money (C4.2): the same.
      api<MoneySummaryView>('/marketplace/money/summary').catch(() => null),
    ]).then(
      ([listings, providers, bookings, reviews, options, money]) =>
        active &&
        setWaiting({
          listings: listings.items.length,
          applications: providers.counts.pending ?? 0,
          profiles: providers.profiles ?? 0,
          bookings: bookings?.slow ?? 0,
          month: bookings?.month ?? null,
          reviews: reviews?.reported ?? 0,
          options: options?.suggestions.length ?? 0,
          money: money?.todo ?? 0,
        }),
      // The counts are a convenience: without them the menu and Home still work.
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [enabled, key, changes]);

  return waiting;
}
