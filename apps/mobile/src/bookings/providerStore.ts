// The provider's bookings on the phone (C2.2, Mohamad 2026-11-10; Q118): read from the API each time Today, Bookings
// or a booking opens, and saved on the phone for the signed-in account, so the list and the codes of today's and
// tomorrow's bookings are there without signal (parts of Petra have none). Check-ins made without signal wait on the
// phone and go to the API, each with its own time, the next time a booking screen opens with signal; one that does not
// go through (the visitor cancelled meanwhile) is shown once. The tab's count of bookings to confirm reads the same list.
import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState, useSyncExternalStore } from 'react';
import { MAX_CHECK_INS } from '@petra-city/shared';
import type { CheckInOutcome, CheckInsView, ProviderBookingView, ProviderBookingsView } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { AccountApiError } from '../account/api';
import type { PendingCheckIn } from './providerRules';
import { checkOnPhone, markCheckedIn, toConfirm, withBooking } from './providerRules';
import { useAccountId } from './store';

/** Also removed on signing out (account/storage.ts). */
export const PROVIDER_BOOKINGS_KEY = 'petra_provider_bookings';
export const CHECK_INS_KEY = 'petra_provider_check_ins';

/** A check-in sent later that did not go through, shown once on Bookings, with the booking as it now stands. */
export interface CheckInProblem {
  readonly code: string;
  readonly outcome: CheckInOutcome;
  readonly booking: ProviderBookingView | null;
}

interface Saved {
  readonly accountId: string;
  readonly savedAt: string;
  readonly bookings: readonly ProviderBookingView[];
}

interface Waiting {
  readonly accountId: string;
  readonly items: readonly PendingCheckIn[];
  readonly problems: readonly CheckInProblem[];
}

function read<T>(key: string): T | null {
  try {
    const text = Storage.getItemSync(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
  } catch {
    // Not saved: read again when online.
  }
}

const savedOf = (accountId: string): Saved | null => {
  const saved = read<Saved>(PROVIDER_BOOKINGS_KEY);
  return saved?.accountId === accountId ? saved : null;
};
const waitingOf = (accountId: string): Waiting => {
  const waiting = read<Waiting>(CHECK_INS_KEY);
  return waiting?.accountId === accountId ? waiting : { accountId, items: [], problems: [] };
};

// One list for the whole app: the Bookings tab, its count, Today and a booking show the same bookings.
const listeners = new Set<() => void>();
let version = 0;
let cache: { version: number; accountId: string; saved: Saved | null; waiting: Waiting } | null = null;

function changed(): void {
  version += 1;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const snapshot = () => version;

function save(accountId: string, bookings: readonly ProviderBookingView[]): void {
  write(PROVIDER_BOOKINGS_KEY, { accountId, savedAt: new Date().toISOString(), bookings } satisfies Saved);
  changed();
}

function keepWaiting(waiting: Waiting): void {
  write(CHECK_INS_KEY, waiting);
  changed();
}

/** What this phone saved for the account, read again whenever it changes. */
function useStored(accountId: string | null): { saved: Saved | null; waiting: Waiting } | null {
  const now = useSyncExternalStore(subscribe, snapshot);
  if (!accountId) return null;
  if (!cache || cache.version !== now || cache.accountId !== accountId) {
    cache = { version: now, accountId, saved: savedOf(accountId), waiting: waitingOf(accountId) };
  }
  return cache;
}

type Authed = <T>(path: string, options?: { method?: 'GET' | 'POST'; body?: unknown }) => Promise<T>;

// No signal, or something other than the API answered (the server cannot be used now): kept to send later.
const isNetwork = (e: unknown) =>
  e instanceof AccountApiError && (e.code === 'network' || e.code === 'server_unreadable');

/** Sends the check-ins made without signal (Q118); the ones the API turns down are kept to show once. */
async function sendWaiting(authed: Authed, accountId: string): Promise<void> {
  const before = waitingOf(accountId);
  if (before.items.length === 0) return;
  const batch = before.items.slice(0, MAX_CHECK_INS);
  let results: CheckInsView['results'];
  try {
    results = (
      await authed<CheckInsView>('/account/provider/check-ins', { method: 'POST', body: { check_ins: batch } })
    ).results;
  } catch (e) {
    // Turned down as a whole (never as made here): dropped, so the others still go.
    if (e instanceof AccountApiError && e.code === 'invalid_request') {
      keepWaiting({ ...waitingOf(accountId), items: waitingOf(accountId).items.slice(batch.length) });
    }
    throw e;
  }
  let list = savedOf(accountId)?.bookings ?? [];
  for (const r of results) if (r.booking) list = withBooking(list, r.booking);
  const problems = results
    .filter((r) => r.outcome !== 'checked_in' && r.outcome !== 'already')
    .map((r) => ({ code: r.code, outcome: r.outcome, booking: r.booking }));
  const after = waitingOf(accountId);
  keepWaiting({ accountId, items: after.items.slice(batch.length), problems: [...after.problems, ...problems] });
  save(accountId, list);
}

/** The provider's bookings: from the API each time the screen opens, or what the phone saved without signal. */
export function useProviderBookings() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const stored = useStored(accountId);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!accountId) return;
    setLoading(true);
    setError(null);
    try {
      try {
        await sendWaiting(authed, accountId);
      } catch {
        // Sent next time.
      }
      const res = await authed<ProviderBookingsView>('/account/provider/bookings');
      // A check-in still waiting on this phone stays shown.
      let list: ProviderBookingView[] = [...res.bookings];
      for (const p of waitingOf(accountId).items) list = markCheckedIn(list, p.code, new Date(p.at));
      save(accountId, list);
      setOffline(false);
    } catch (e) {
      if (isNetwork(e) && savedOf(accountId)) setOffline(true);
      else setError(e);
    } finally {
      setLoading(false);
    }
  }, [authed, accountId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const clearProblems = useCallback(() => {
    if (accountId) keepWaiting({ ...waitingOf(accountId), problems: [] });
  }, [accountId]);

  return {
    data: stored?.saved?.bookings ?? null,
    offline,
    error,
    loading,
    reload: load,
    /** Check-ins made without signal, not sent yet. */
    waiting: stored?.waiting.items.length ?? 0,
    problems: stored?.waiting.problems ?? [],
    clearProblems,
  };
}

/** How many bookings wait for the provider's answer (the Bookings tab's count), from the saved list. */
export function useToConfirmCount(): number {
  const accountId = useAccountId();
  const stored = useStored(accountId);
  return stored?.saved ? toConfirm(stored.saved.bookings, new Date()).length : 0;
}

/** One of the provider's bookings: from the API, or what the phone saved without signal. */
export function useProviderBooking(id: string) {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const stored = useStored(accountId);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!accountId) return;
    setError(null);
    try {
      let booking = await authed<ProviderBookingView>(`/account/provider/bookings/${id}`);
      const waiting = waitingOf(accountId).items.find((p) => p.code === booking.code);
      if (waiting && booking.status === 'confirmed') {
        booking = { ...booking, status: 'checked_in', checked_in_at: waiting.at };
      }
      save(accountId, withBooking(savedOf(accountId)?.bookings ?? [], booking));
      setOffline(false);
    } catch (e) {
      if (isNetwork(e) && savedOf(accountId)?.bookings.some((b) => b.id === id)) setOffline(true);
      else setError(e);
    }
  }, [authed, accountId, id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return { data: stored?.saved?.bookings.find((b) => b.id === id) ?? null, offline, error, reload: load };
}

/** Confirms, declines (with a reason) or cancels (with a reason, Q116) one of the provider's bookings. */
export function useBookingAction() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  return useCallback(
    async (id: string, action: 'confirm' | 'decline' | 'cancel', reason?: string): Promise<ProviderBookingView> => {
      const booking = await authed<ProviderBookingView>(`/account/provider/bookings/${id}/${action}`, {
        method: 'POST',
        body: reason === undefined ? {} : { reason },
      });
      if (accountId) save(accountId, withBooking(savedOf(accountId)?.bookings ?? [], booking));
      return booking;
    },
    [authed, accountId],
  );
}

/** What a check-in came to, and whether it was done on the phone without signal (sent later, Q118). */
export interface CheckInResult {
  readonly outcome: CheckInOutcome | 'not_on_phone';
  readonly booking: ProviderBookingView | null;
  readonly offline: boolean;
  readonly at: string;
}

/** Checks a visitor in by their code: with the API, or without signal from what the phone saved (Q118). */
export function useCheckIn() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  return useCallback(
    async (code: string): Promise<CheckInResult> => {
      if (!accountId) throw new AccountApiError(401, 'not_signed_in');
      const at = new Date();
      try {
        try {
          await sendWaiting(authed, accountId);
        } catch (e) {
          if (isNetwork(e)) throw e;
        }
        const results = (
          await authed<CheckInsView>('/account/provider/check-ins', {
            method: 'POST',
            body: { check_ins: [{ code, at: at.toISOString() }] },
          })
        ).results;
        const result = results[0];
        if (!result) throw new AccountApiError(500, 'unknown');
        if (result.booking) save(accountId, withBooking(savedOf(accountId)?.bookings ?? [], result.booking));
        return { outcome: result.outcome, booking: result.booking, offline: false, at: result.at };
      } catch (e) {
        if (!isNetwork(e)) throw e;
        const list = savedOf(accountId)?.bookings ?? [];
        const waiting = waitingOf(accountId);
        const check = checkOnPhone(code, list, waiting.items, at);
        if (check.outcome !== 'checked_in') return { ...check, offline: true, at: at.toISOString() };
        keepWaiting({ ...waiting, items: [...waiting.items, { code, at: at.toISOString() }] });
        const marked = markCheckedIn(list, code, at);
        save(accountId, marked);
        return {
          outcome: 'checked_in',
          booking: marked.find((b) => b.code === code) ?? null,
          offline: true,
          at: at.toISOString(),
        };
      }
    },
    [authed, accountId],
  );
}
