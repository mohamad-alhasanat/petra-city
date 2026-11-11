// Reviews on the phone (D1, Mohamad 2026-11-11; Q122–Q125; the canvas's TR1–TR3). A listing's reviews come from the
// content pack's reviews file, offline like the rest of the guide; the visitor's own reviews (My reviews) from the API
// when online, saved on the phone for the signed-in account. Writing, changing or deleting one needs signal; the
// reviews file is fetched again right after, so the listing's page shows it at once (Q123).
import { useFocusEffect } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useCallback, useState } from 'react';
import { availabilityId } from '@petra-city/shared';
import type {
  ListingType,
  MyReviewView,
  MyReviewsView,
  PackReviews,
  ReviewChangeRequest,
  ReviewRequest,
} from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { useAccountId } from '../bookings/store';
import { useContent, useQuery } from '../content/ContentProvider';
import { getRecord } from '../content/db';

export const REVIEWS_KEY = 'petra_my_reviews';

interface Saved {
  readonly accountId: string;
  readonly view: MyReviewsView;
}

/** What this phone saved of the account's reviews, or null. */
export function savedReviews(accountId: string): MyReviewsView | null {
  try {
    const text = Storage.getItemSync(REVIEWS_KEY);
    const saved = text ? (JSON.parse(text) as Saved) : null;
    return saved && saved.accountId === accountId ? saved.view : null;
  } catch {
    return null;
  }
}

function saveReviews(accountId: string, view: MyReviewsView): void {
  try {
    Storage.setItemSync(REVIEWS_KEY, JSON.stringify({ accountId, view } satisfies Saved));
  } catch {
    // Not saved: read again once online.
  }
}

/** A listing's reviews from the content (null when it has none; undefined while it is read). */
export function useListingReviews(type: ListingType, id: string): PackReviews | null | undefined {
  return useQuery(
    async (db) => (await getRecord(db, 'reviews', availabilityId(type, id))) as PackReviews | null,
    [type, id],
  );
}

/** My reviews: from the API each time a screen using it opens, or what the phone saved when it cannot be reached. */
export function useMyReviews() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const [data, setData] = useState<MyReviewsView | null>(() => (accountId ? savedReviews(accountId) : null));
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(async () => {
    if (!accountId) {
      setData(null);
      return;
    }
    setError(null);
    try {
      const view = await authed<MyReviewsView>('/account/reviews');
      saveReviews(accountId, view);
      setData(view);
      setOffline(false);
    } catch (e) {
      const saved = savedReviews(accountId);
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

/** Writing, changing and deleting the visitor's reviews; each keeps the saved list and the reviews file up to date. */
export function useReviewActions() {
  const { authed } = useAccount();
  const accountId = useAccountId();
  const { syncNow } = useContent();

  const keep = useCallback(
    (change: (view: MyReviewsView) => MyReviewsView) => {
      if (!accountId) return;
      saveReviews(accountId, change(savedReviews(accountId) ?? { reviews: [], waiting: [] }));
    },
    [accountId],
  );

  const write = useCallback(
    async (request: Partial<ReviewRequest> & Pick<ReviewRequest, 'listing_type' | 'listing_id' | 'stars'>) => {
      const review = await authed<MyReviewView>('/account/reviews', { method: 'POST', body: request });
      keep((view) => ({
        reviews: [review, ...view.reviews.filter((r) => r.id !== review.id)],
        waiting: view.waiting.filter((w) => w.booking_id !== review.booking_id),
      }));
      void syncNow();
      return review;
    },
    [authed, keep, syncNow],
  );

  const change = useCallback(
    async (id: string, request: ReviewChangeRequest) => {
      const review = await authed<MyReviewView>(`/account/reviews/${id}`, { method: 'POST', body: request });
      keep((view) => ({ ...view, reviews: view.reviews.map((r) => (r.id === id ? review : r)) }));
      void syncNow();
      return review;
    },
    [authed, keep, syncNow],
  );

  const remove = useCallback(
    async (id: string) => {
      await authed<null>(`/account/reviews/${id}/delete`, { method: 'POST', body: {} });
      keep((view) => ({ ...view, reviews: view.reviews.filter((r) => r.id !== id) }));
      void syncNow();
    },
    [authed, keep, syncNow],
  );

  return { write, change, remove };
}
