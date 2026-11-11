// The provider's reviews on the phone (D2, Mohamad 2026-11-11; Q126–Q128; the canvas's P11, P11A and P11B): read from
// the API whenever Reviews, Today or Account opens (they need signal, like Bookings). The last list is kept in memory,
// so Reply and Report open at once and every screen shows a change as soon as it is sent. A reply changes the listing's
// page, so the reviews file is fetched again right after.
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ProviderReviewView, ProviderReviewsView } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { useAccountId } from '../bookings/store';
import { useContent } from '../content/ContentProvider';

let last: { accountId: string; view: ProviderReviewsView } | null = null;
const listeners = new Set<() => void>();

function keep(accountId: string, view: ProviderReviewsView): void {
  last = { accountId, view };
  for (const listener of listeners) listener();
}

/** The list kept for this account, or null. */
const kept = (accountId: string | null): ProviderReviewsView | null =>
  accountId && last?.accountId === accountId ? last.view : null;

/** One review changed (a reply, a report): in the kept list at once, with how many still wait for a reply. */
function keepReview(accountId: string, review: ProviderReviewView): void {
  const view = kept(accountId);
  if (!view) return;
  const reviews = view.reviews.map((r) => (r.id === review.id ? review : r));
  keep(accountId, { ...view, reviews, not_replied: reviews.filter((r) => r.reply === null).length });
}

/** The provider's reviews: from the API each time a screen using it opens; the kept list meanwhile. */
export function useProviderReviews() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const [data, setData] = useState<ProviderReviewsView | null>(() => kept(accountId));
  const [error, setError] = useState<unknown>(null);

  // A change sent from another screen (Reply, Report) shows here too.
  useEffect(() => {
    setData(kept(accountId));
    const listener = () => setData(kept(accountId));
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [accountId]);

  const load = useCallback(async () => {
    if (!accountId) return;
    setError(null);
    try {
      keep(accountId, await authed<ProviderReviewsView>('/account/provider/reviews'));
    } catch (e) {
      setError(e);
    }
  }, [authed, accountId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { data, error, reload: load };
}

/** One of the provider's reviews (Reply and Report open from Reviews, so it is usually kept already). */
export function useProviderReview(id: string | undefined) {
  const { data, error, reload } = useProviderReviews();
  return { data: data?.reviews.find((r) => r.id === id) ?? null, loaded: data !== null, error, reload };
}

/** Replying, changing or removing the reply, and reporting; each answer replaces the review in the kept list. */
export function useProviderReviewActions() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const { syncNow } = useContent();

  const done = useCallback(
    (review: ProviderReviewView, shownInApp: boolean) => {
      if (accountId) keepReview(accountId, review);
      // The reply is under the review on the listing's page: fetch the reviews file again (a report changes nothing there).
      if (shownInApp) void syncNow();
      return review;
    },
    [accountId, syncNow],
  );

  const reply = useCallback(
    async (id: string, text: string) =>
      done(
        await authed<ProviderReviewView>(`/account/provider/reviews/${id}/reply`, { method: 'POST', body: { text } }),
        true,
      ),
    [authed, done],
  );

  const removeReply = useCallback(
    async (id: string) =>
      done(
        await authed<ProviderReviewView>(`/account/provider/reviews/${id}/reply/remove`, { method: 'POST', body: {} }),
        true,
      ),
    [authed, done],
  );

  const report = useCallback(
    async (id: string, reason: string) =>
      done(
        await authed<ProviderReviewView>(`/account/provider/reviews/${id}/report`, {
          method: 'POST',
          body: { reason },
        }),
        false,
      ),
    [authed, done],
  );

  return { reply, removeReply, report };
}
