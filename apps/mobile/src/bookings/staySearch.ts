// The search bar of Accommodation (Stage F9; Mohamad, 2026-11-26, Q169, Q232, Q237; canvas boards 1–3): the dates,
// rooms and party a visitor looks for, kept while the app is open, so Accommodation, a stay's page and its booking
// share it. With dates, the places to stay that can take the party are asked of the API (online only); without signal
// every place shows as before and the dates are chosen on its page.
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { MAX_STAY_NIGHTS, MAX_STAY_ROOMS, addDays, checkOutOf, petraDate } from '@petra-city/shared';
import type { StayAvailabilityView } from '@petra-city/shared';
import { call } from '../account/api';
import { shortDay } from './parts';

export interface StaySearch {
  /** The night guests arrive (YYYY-MM-DD, in Petra). */
  readonly check_in: string;
  readonly nights: number;
  readonly rooms: number;
  readonly adults: number;
  /** Each child's age on the day they arrive (Q232), 0 to 17. */
  readonly ages: readonly number[];
}

/** The party before any dates: 1 room, 2 adults (canvas board 1). */
export const FIRST_PARTY = { rooms: 1, adults: 2, ages: [] as readonly number[] } as const;

/** At most this many adults and children in one search (a booking's most guests). */
export const MAX_SEARCH_PEOPLE = 20;

let current: StaySearch | null = null;
let party: Pick<StaySearch, 'rooms' | 'adults' | 'ages'> = FIRST_PARTY;
const listeners = new Set<() => void>();
const emit = () => {
  for (const listener of listeners) listener();
};

/** Whether a search still holds: its first night from today, 1 to 30 nights, 1 to 5 rooms (Q237). */
export const searchValid = (s: StaySearch, today: string): boolean =>
  s.check_in >= today &&
  s.check_in <= addDays(today, 365) &&
  s.nights >= 1 &&
  s.nights <= MAX_STAY_NIGHTS &&
  s.rooms >= 1 &&
  s.rooms <= MAX_STAY_ROOMS &&
  s.adults >= 1;

/** The dates and party chosen, or null; one from an earlier day is forgotten. */
export function useStaySearch(): StaySearch | null {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
  return value && searchValid(value, petraDate(new Date())) ? value : null;
}

/** The rooms and party last chosen, with or without dates (the dates screen opens with them). */
export function useStayParty(): Pick<StaySearch, 'rooms' | 'adults' | 'ages'> {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => party,
  );
}

/** Chooses dates and a party (Show places), or clears the dates (Clear the dates). */
export function setStaySearch(next: StaySearch | null): void {
  current = next;
  if (next) party = { rooms: next.rooms, adults: next.adults, ages: next.ages };
  emit();
}

/** The search as the API reads it (GET /stays/availability). */
export const searchQuery = (s: StaySearch, listing?: string): string =>
  [
    `check_in=${s.check_in}`,
    `nights=${s.nights}`,
    `rooms=${s.rooms}`,
    `adults=${s.adults}`,
    `ages=${s.ages.join(',')}`,
    ...(listing ? [`listing=${listing}`] : []),
  ].join('&');

/** "Tue 15 – Thu 17 Dec · 2 nights". */
export function searchDates(t: TFunction, s: Pick<StaySearch, 'check_in' | 'nights'>): string {
  return t('stays.search.dates', {
    from: shortDay(s.check_in),
    to: shortDay(checkOutOf(s.check_in, s.nights)),
    nights: t('stays.nights', { count: s.nights }),
  });
}

/** "1 room · 2 adults · 1 child (6)". */
export function searchParty(t: TFunction, s: Pick<StaySearch, 'rooms' | 'adults' | 'ages'>): string {
  return [
    t('stays.rooms', { count: s.rooms }),
    t('stays.adults', { count: s.adults }),
    ...(s.ages.length > 0 ? [t('stays.children', { count: s.ages.length, ages: s.ages.join(', ') })] : []),
  ].join(' · ');
}

/**
 * The places to stay on the search's dates (or one of them), from the API: loading (undefined), the answer, or the
 * error; null without a search.
 */
export function useStayAvailability(search: StaySearch | null, listing?: string) {
  const [data, setData] = useState<StayAvailabilityView | null | undefined>(search ? undefined : null);
  const [error, setError] = useState<unknown>(null);
  const query = search ? searchQuery(search, listing) : null;

  const load = useCallback(async () => {
    if (!query) {
      setData(null);
      setError(null);
      return;
    }
    setData(undefined);
    setError(null);
    try {
      setData(await call<StayAvailabilityView>(`/stays/availability?${query}`));
    } catch (e) {
      setError(e);
      setData(null);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, reload: load };
}
