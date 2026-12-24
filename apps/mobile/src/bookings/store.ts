// The visitor's bookings on the phone (C2.1, Mohamad 2026-11-10; the canvas's My bookings and A booking): read from the
// API when online and saved on the phone for the signed-in account, so the booking codes show without signal (parts
// of Petra have none), with their payments and receipts (Part 6). Whether booking is switched on comes from the API
// too: off for real visitors until the real payment company (Q109), on for the accounts Mohamad names (Q153 A).
import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';
import type { BookingView, BookingsOpenView, MyBookingsView } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { call } from '../account/api';

export const BOOKINGS_KEY = 'petra_my_bookings';

interface Saved {
  readonly accountId: string;
  readonly bookings: readonly BookingView[];
}

/** The bookings this phone saved for the account, or null. */
export function savedBookings(accountId: string): BookingView[] | null {
  try {
    const text = Storage.getItemSync(BOOKINGS_KEY);
    const saved = text ? (JSON.parse(text) as Saved) : null;
    return saved && saved.accountId === accountId ? [...saved.bookings] : null;
  } catch {
    return null;
  }
}

function saveBookings(accountId: string, bookings: readonly BookingView[]): void {
  try {
    Storage.setItemSync(BOOKINGS_KEY, JSON.stringify({ accountId, bookings } satisfies Saved));
  } catch {
    // Not saved: shown again once online.
  }
}

/** One booking changed (booked or cancelled): kept in the saved list too. */
export function saveBooking(accountId: string, booking: BookingView): void {
  const list = savedBookings(accountId) ?? [];
  saveBookings(accountId, [booking, ...list.filter((b) => b.id !== booking.id)]);
}

/** The signed-in account's id, or null for a guest. */
export function useAccountId(): string | null {
  const { state } = useAccount();
  return state.status === 'signed_in' ? state.view.account.id : null;
}

/** My bookings: from the API each time the screen opens, or what the phone saved when it cannot be reached. */
export function useMyBookings() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const [data, setData] = useState<readonly BookingView[] | null>(() => (accountId ? savedBookings(accountId) : null));
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!accountId) {
      setData(null);
      return;
    }
    setError(null);
    try {
      const res = await authed<MyBookingsView>('/account/bookings');
      saveBookings(accountId, res.bookings);
      setData(res.bookings);
      setOffline(false);
    } catch (e) {
      const saved = savedBookings(accountId);
      if (saved) {
        setData(saved);
        setOffline(true);
      } else setError(e);
    }
  }, [authed, accountId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { data, offline, error, reload: load };
}

/** One booking: from the API, or what the phone saved when it cannot be reached. */
export function useBooking(id: string) {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const [data, setData] = useState<BookingView | null>(() =>
    accountId ? (savedBookings(accountId)?.find((b) => b.id === id) ?? null) : null,
  );
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    setError(null);
    try {
      const booking = await authed<BookingView>(`/account/bookings/${id}`);
      saveBooking(accountId, booking);
      setData(booking);
      setOffline(false);
    } catch (e) {
      const saved = savedBookings(accountId)?.find((b) => b.id === id) ?? null;
      if (saved) {
        setData(saved);
        setOffline(true);
      } else setError(e);
    }
  }, [authed, accountId, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { data, setData, offline, error, reload: load };
}

/**
 * Whether booking is switched on for this visitor (signed in, the API knows them: Q153 A): 'checking' until the API
 * answers, 'unknown' when it could not be asked (offline).
 */
export type BookingsOpenState = 'checking' | 'open' | 'closed' | 'unknown';

export function useBookingsOpenState(): BookingsOpenState {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const [state, setState] = useState<BookingsOpenState>('checking');
  useFocusEffect(
    useCallback(() => {
      let active = true;
      (accountId ? authed<BookingsOpenView>('/bookings/open') : call<BookingsOpenView>('/bookings/open')).then(
        (res) => active && setState(res.open ? 'open' : 'closed'),
        () => active && setState('unknown'),
      );
      return () => {
        active = false;
      };
    }, [authed, accountId]),
  );
  return state;
}

/** The same as true or false; null while unknown or offline (then no Book button). */
export function useBookingsOpen(): boolean | null {
  const state = useBookingsOpenState();
  return state === 'open' ? true : state === 'closed' ? false : null;
}
