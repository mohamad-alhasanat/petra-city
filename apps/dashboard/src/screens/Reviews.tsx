// MARKETPLACE → Reviews (D3, Mohamad 2026-11-12; Q129–Q132; the canvas's DR1): the reviews a provider reported, each
// decided in place (Keep it, or Remove… with a reason the visitor reads), and all reviews by stars, listing, provider
// and a search; one review on its own page, where its provider's public reply can also be removed with a reason
// (Q132). A removed review is deleted for good (Q90). A decision is taken on the version shown: when the visitor
// changed the review meanwhile, it is shown again first. Owner only.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_STARS, REVIEW_REASON_MAX } from '@petra-city/shared';
import type { AdminReviewView, AdminReviewsView, ReviewStanding } from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import type { ReviewFilters } from '../router.ts';
import { recordPath, reviewsPath, sectionByType } from '../router.ts';
import { ErrorNotice, Notice, TextAreaField, fieldError, formatDate } from '../ui.tsx';

/** The screen's address, from the dashboard's own hash. */
const href = (filters: Partial<ReviewFilters>) => `#${reviewsPath(filters)}`;

/** Lucide's star (outline, 2px), filled for the stars given. Decorative: the words beside it say the number. */
function Star({ on }: { on: boolean }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={on ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />
    </svg>
  );
}

function Stars({ value }: { value: number }) {
  const { t } = useTranslation();
  return (
    <span className="review-stars" role="img" aria-label={t('reviewsAdmin.stars', { count: value })}>
      {Array.from({ length: MAX_STARS }, (_, i) => (
        <Star key={i} on={i < value} />
      ))}
    </span>
  );
}

/** The badge's look: reported in ember (it waits for the owner), in the app in sand, kept quiet. */
const LOOK: Record<ReviewStanding, string> = {
  reported: 'status-in_review',
  in_app: 'status-published',
  kept: 'status-out',
};

function StandingBadge({ standing }: { standing: ReviewStanding }) {
  const { t } = useTranslation();
  return <span className={`badge ${LOOK[standing]}`}>{t(`reviewsAdmin.standing.${standing}`)}</span>;
}

/** The listing and its provider, each a link to its page. */
function ListingAndProvider({ review }: { review: AdminReviewView }) {
  const { t } = useTranslation();
  const section = sectionByType(review.listing_type);
  return (
    <>
      {section ? (
        <a href={`#${recordPath(section, review.listing_id)}`}>
          {review.listing_name || t('reviewsAdmin.thisListing')}
        </a>
      ) : (
        review.listing_name
      )}
      {' · '}
      {review.provider_id ? (
        <a href={`#/providers/${review.provider_id}`}>{review.provider_name ?? t('reviewsAdmin.thisProvider')}</a>
      ) : (
        <span className="muted">{t('reviewsAdmin.providerGone')}</span>
      )}
    </>
  );
}

type Done = 'kept' | 'removed' | 'removedReported' | 'replyRemoved';

/**
 * One review with what the owner can do about it: keep it (when it is reported), remove it with a reason the visitor
 * reads, or remove its provider's reply with a reason the provider reads.
 */
function ReviewCard({
  review,
  onChanged,
  onRemoved,
  onDone,
  link = false,
}: {
  review: AdminReviewView;
  /** After a keep or a removed reply, and after reading it again. */
  onChanged: (review: AdminReviewView) => void;
  onRemoved: () => void;
  onDone: (done: Done) => void;
  /** In a list: the date opens the review's own page. */
  link?: boolean;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<'remove' | 'reply' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const r = review;
  const base = `/marketplace/reviews/${r.id}`;
  // The visitor changed the review, or the provider the reply, since it was shown: read it again before deciding.
  const changed = error instanceof ApiError && (error.code === 'revision_conflict' || error.code === 'not_allowed_now');

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setAsking(null);
      setReason('');
      marketplaceChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const keep = () =>
    run(async () => {
      onChanged(await post<AdminReviewView>(`${base}/keep`, { updated_at: r.updated_at }));
      onDone('kept');
    });

  function send(event: FormEvent) {
    event.preventDefault();
    if (asking === 'remove') {
      void run(async () => {
        await post<void>(`${base}/remove`, { updated_at: r.updated_at, reason });
        onDone(r.standing === 'reported' ? 'removedReported' : 'removed');
        onRemoved();
      });
    } else if (asking === 'reply') {
      void run(async () => {
        onChanged(await post<AdminReviewView>(`${base}/reply/remove`, { replied_at: r.replied_at, reason }));
        onDone('replyRemoved');
      });
    }
  }

  async function readAgain() {
    setBusy(true);
    try {
      onChanged(await api<AdminReviewView>(base));
      setError(null);
      setAsking(null);
    } catch (e) {
      // Deleted meanwhile (by the visitor): it leaves the list.
      if (e instanceof ApiError && e.status === 404) onRemoved();
      else setError(e);
    } finally {
      setBusy(false);
    }
  }

  const when = formatDate(r.created_at);
  return (
    <article className="card review-card" aria-label={t('reviewsAdmin.reviewOf', { name: r.listing_name })}>
      <header className="review-head">
        <Stars value={r.stars} />
        <span className="muted">{link ? <a href={`#/reviews/${r.id}`}>{when}</a> : when}</span>
        <StandingBadge standing={r.standing} />
      </header>
      <p className="review-who">
        <strong>{r.name || t('reviewsAdmin.aVisitor')}</strong> · <ListingAndProvider review={r} />
      </p>
      {r.booked && <p className="review-booked">{t('reviewsAdmin.booked')}</p>}
      {r.text ? <p className="pre-line">{r.text}</p> : <p className="muted">{t('reviewsAdmin.noWords')}</p>}
      {r.updated_at !== r.created_at && (
        <p className="muted small">{t('reviewsAdmin.changedOn', { date: formatDate(r.updated_at) })}</p>
      )}

      {r.reply !== null && (
        <div className="review-block">
          <p className="review-block-title">
            {t('reviewsAdmin.replyTitle')}
            {r.replied_at && <span className="muted"> · {formatDate(r.replied_at)}</span>}
          </p>
          <p className="pre-line">{r.reply}</p>
        </div>
      )}

      {r.reported_at !== null && (
        <div className={`review-block${r.standing === 'reported' ? ' waiting' : ''}`}>
          <p className="review-block-title">
            {t('reviewsAdmin.reportedBy', {
              name: r.provider_name ?? t('reviewsAdmin.thisProvider'),
              date: formatDate(r.reported_at),
            })}
          </p>
          {r.report_reason && <p className="pre-line">{r.report_reason}</p>}
          {r.report_kept_at && (
            <p className="muted small">{t('reviewsAdmin.keptOn', { date: formatDate(r.report_kept_at) })}</p>
          )}
        </div>
      )}

      {error !== null && (
        <ErrorNotice error={error}>
          {changed && (
            <span>
              {t('reviewsAdmin.changed')}{' '}
              <button type="button" className="ghost" disabled={busy} onClick={() => void readAgain()}>
                {t('reviewsAdmin.readAgain')}
              </button>
            </span>
          )}
        </ErrorNotice>
      )}

      {asking === null ? (
        <div className="actions">
          {r.standing === 'reported' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void keep()}>
              {busy ? t('app.loading') : t('reviewsAdmin.keep')}
            </button>
          )}
          <button type="button" className="ghost" disabled={busy} onClick={() => setAsking('remove')}>
            {t('reviewsAdmin.remove')}
          </button>
          {r.reply !== null && (
            <button type="button" className="ghost" disabled={busy} onClick={() => setAsking('reply')}>
              {t('reviewsAdmin.removeReply')}
            </button>
          )}
        </div>
      ) : (
        <form onSubmit={send} className="reject-form">
          <TextAreaField
            id={`reason-${r.id}`}
            label={asking === 'remove' ? t('reviewsAdmin.removeLabel') : t('reviewsAdmin.replyLabel')}
            hint={asking === 'remove' ? t('reviewsAdmin.removeHint') : t('reviewsAdmin.replyHint')}
            rows={3}
            maxLength={REVIEW_REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={fieldError(error, 'reason')}
          />
          <div className="actions">
            <button type="submit" className="danger" disabled={busy || reason.trim() === ''}>
              {busy
                ? t('app.loading')
                : asking === 'remove'
                  ? t('reviewsAdmin.removeConfirm')
                  : t('reviewsAdmin.replyConfirm')}
            </button>
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={() => {
                setAsking(null);
                setError(null);
              }}
            >
              {t('reviewsAdmin.back')}
            </button>
          </div>
        </form>
      )}
    </article>
  );
}

export function ReviewsList({ filters }: { filters: ReviewFilters }) {
  const { t } = useTranslation();
  const [view, setView] = useState<AdminReviewsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState(filters.q);
  const [done, setDone] = useState<Done | null>(null);
  const all = filters.list === 'all';

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set('list', filters.list);
    if (filters.stars) params.set('stars', String(filters.stars));
    if (filters.provider) params.set('provider', filters.provider);
    if (filters.listing) {
      params.set('listing_type', filters.listing.type);
      params.set('listing_id', filters.listing.id);
    }
    if (filters.q) params.set('q', filters.q);
    api<AdminReviewsView>(`/marketplace/reviews?${params.toString()}`).then(
      (res) => active && setView(res),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [filters]);

  function find(event: FormEvent) {
    event.preventDefault();
    window.location.hash = reviewsPath({ ...filters, q: search.trim() });
  }

  /** A decided review leaves the reported list; the count follows. */
  const leave = (id: string) =>
    setView((v) =>
      v ? { ...v, reviews: v.reviews.filter((r) => r.id !== id), reported: Math.max(0, v.reported - 1) } : v,
    );

  const total = view ? view.bars.reduce((n, c) => n + c, 0) : 0;
  const first = view?.reviews[0];
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('reviewsAdmin.title')}</h1>
          <p className="lede">{t('reviewsAdmin.lede')}</p>
        </div>
      </div>
      <nav className="filters" aria-label={t('reviewsAdmin.lists')}>
        <a className="filter" href={href({})} aria-current={!all ? 'true' : undefined}>
          {t('reviewsAdmin.reported')} {view && <span className="filter-count">{view.reported}</span>}
        </a>
        <a className="filter" href={href({ list: 'all' })} aria-current={all ? 'true' : undefined}>
          {t('reviewsAdmin.all')}
        </a>
      </nav>
      {done && <Notice kind="success">{t(`reviewsAdmin.done.${done}`)}</Notice>}
      {error !== null && <ErrorNotice error={error} />}
      {!view && error === null && <p className="muted">{t('app.loading')}</p>}

      {view && !all && (
        <div className="review-list">
          {view.reviews.length === 0 ? (
            <section className="card empty">
              <p>{t('reviewsAdmin.noneReported')}</p>
            </section>
          ) : (
            view.reviews.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                link
                onDone={setDone}
                // Kept: it is decided, so it leaves this list. Read again: it stays, as it reads now.
                onChanged={(next) =>
                  next.standing === 'reported'
                    ? setView((v) => (v ? { ...v, reviews: v.reviews.map((r) => (r.id === next.id ? next : r)) } : v))
                    : leave(next.id)
                }
                onRemoved={() => leave(review.id)}
              />
            ))
          )}
        </div>
      )}

      {view && all && (
        <>
          <nav className="filters booking-filters" aria-label={t('reviewsAdmin.starsLabel')}>
            <a
              className="filter"
              href={href({ ...filters, stars: null })}
              aria-current={filters.stars === null ? 'true' : undefined}
            >
              {t('reviewsAdmin.allStars')} <span className="filter-count">{total}</span>
            </a>
            {view.bars.map((count, i) => {
              const stars = MAX_STARS - i;
              return (
                <a
                  key={stars}
                  className="filter"
                  href={href({ ...filters, stars })}
                  aria-current={filters.stars === stars ? 'true' : undefined}
                >
                  {t('reviewsAdmin.stars', { count: stars })} <span className="filter-count">{count}</span>
                </a>
              );
            })}
          </nav>

          <div className="list-tools">
            <form role="search" onSubmit={find} className="booking-search">
              <label htmlFor="review-search" className="visually-hidden">
                {t('reviewsAdmin.search')}
              </label>
              <input
                id="review-search"
                className="search"
                type="search"
                value={search}
                placeholder={t('reviewsAdmin.search')}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button type="submit" className="ghost">
                {t('reviewsAdmin.find')}
              </button>
            </form>
            {filters.provider && (
              <p className="muted">
                {t('reviewsAdmin.oneProvider', { name: first?.provider_name ?? t('reviewsAdmin.thisProvider') })}{' '}
                <a href={href({ ...filters, provider: null })}>{t('reviewsAdmin.allProviders')}</a>
              </p>
            )}
            {filters.listing && (
              <p className="muted">
                {t('reviewsAdmin.oneListing', { name: first?.listing_name || t('reviewsAdmin.thisListing') })}{' '}
                <a href={href({ ...filters, listing: null })}>{t('reviewsAdmin.allListings')}</a>
              </p>
            )}
          </div>

          {view.reviews.length === 0 ? (
            <section className="card empty">
              <p>
                {filters.q || filters.stars || filters.provider || filters.listing
                  ? t('reviewsAdmin.noMatch')
                  : t('reviewsAdmin.empty')}
              </p>
            </section>
          ) : (
            <div className="records reviews-table" role="table" aria-label={t('reviewsAdmin.all')}>
              <div className="records-head" role="row">
                <span role="columnheader">{t('reviewsAdmin.col.listing')}</span>
                <span role="columnheader">{t('reviewsAdmin.col.stars')}</span>
                <span role="columnheader">{t('reviewsAdmin.col.visitor')}</span>
                <span role="columnheader">{t('reviewsAdmin.col.date')}</span>
                <span role="columnheader">{t('reviewsAdmin.col.reply')}</span>
                <span role="columnheader">{t('reviewsAdmin.col.standing')}</span>
              </div>
              {view.reviews.map((r) => (
                <a key={r.id} className="records-row" role="row" href={`#/reviews/${r.id}`}>
                  <span role="cell">
                    <span className="records-title">{r.listing_name || t('reviewsAdmin.thisListing')}</span>
                    <span className="records-sub">{r.provider_name ?? t('reviewsAdmin.providerGone')}</span>
                  </span>
                  <span role="cell">
                    <Stars value={r.stars} />
                  </span>
                  {/* On a phone the column names are hidden: these cells say what they are. */}
                  <span role="cell">
                    <span className="cell-label">{t('reviewsAdmin.col.visitor')}: </span>
                    {r.name || t('reviewsAdmin.aVisitor')}
                  </span>
                  <span role="cell">{formatDate(r.created_at)}</span>
                  <span role="cell">
                    <span className="cell-label">{t('reviewsAdmin.col.reply')}: </span>
                    {r.reply !== null ? t('reviewsAdmin.replied') : '—'}
                  </span>
                  <span role="cell">
                    <StandingBadge standing={r.standing} />
                  </span>
                </a>
              ))}
            </div>
          )}
          {view.reviews.length >= 500 && <p className="muted small">{t('reviewsAdmin.first500')}</p>}
        </>
      )}
    </>
  );
}

export function ReviewPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const [review, setReview] = useState<AdminReviewView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    let active = true;
    api<AdminReviewView>(`/marketplace/reviews/${id}`).then(
      (r) => active && setReview(r),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [id]);

  const back = (
    <a className="back" href={href({ list: 'all' })}>
      ← {t('reviewsAdmin.all')}
    </a>
  );
  if (loadError !== null) {
    return (
      <>
        {back}
        <ErrorNotice error={loadError} />
      </>
    );
  }
  if (!review) return <p className="muted">{t('app.loading')}</p>;

  return (
    <>
      {back}
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('reviewsAdmin.review')}</p>
          <h1>{review.listing_name || t('reviewsAdmin.thisListing')}</h1>
        </div>
      </div>
      {done && <Notice kind="success">{t(`reviewsAdmin.done.${done}`)}</Notice>}
      {/* Gone without a decision here: the visitor deleted it meanwhile. */}
      {removed && !done && <Notice kind="warning">{t('reviewsAdmin.gone')}</Notice>}
      {!removed && (
        <ReviewCard review={review} onChanged={setReview} onRemoved={() => setRemoved(true)} onDone={setDone} />
      )}
    </>
  );
}
