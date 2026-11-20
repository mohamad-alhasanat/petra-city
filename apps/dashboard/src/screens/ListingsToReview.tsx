// MARKETPLACE → Listings to review (Mohamad, 2026-11-07; step M2.2; with a review panel from 2026-11-08, A4): every new
// listing, offer or change a service provider sent from the app, oldest first, beside a panel to review the one chosen
// (what changed, the checks, the quality) and Publish it or Send it back with a reason the provider sees, without
// leaving the page. The full record page stays one link away for corrections. Owner only.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListingToReview } from '@petra-city/shared';
import { api } from '../api.ts';
import { ErrorNotice, Notice, formatDate } from '../ui.tsx';
import { ReviewPanel } from './ReviewPanel.tsx';

const keyOf = (item: ListingToReview) => `${item.type}:${item.id}`;

export function ListingsToReview() {
  const { t } = useTranslation();
  const [items, setItems] = useState<ListingToReview[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<{ items: ListingToReview[] }>('/marketplace/listings').then(
      (res) => {
        if (!active) return;
        setItems(res.items);
        setChosen((c) => c ?? (res.items[0] ? keyOf(res.items[0]) : null));
      },
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  /** Published or sent back: it leaves the queue, and the next one opens. */
  function decided(item: ListingToReview, message: string) {
    setDone(message);
    if (!items) return;
    const at = items.findIndex((i) => keyOf(i) === keyOf(item));
    const rest = items.filter((i) => keyOf(i) !== keyOf(item));
    const next = rest[Math.min(at, rest.length - 1)];
    setItems(rest);
    setChosen(next ? keyOf(next) : null);
  }

  const current = items?.find((i) => keyOf(i) === chosen) ?? null;
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('listingsReview.title')}</h1>
          <p className="lede">{t('listingsReview.lede')}</p>
        </div>
      </div>
      {done && <Notice kind="success">{done}</Notice>}
      {error !== null && <ErrorNotice error={error} />}
      {!items && error === null && <p className="muted">{t('app.loading')}</p>}
      {items && items.length === 0 && (
        <section className="card empty">
          <p>{t('listingsReview.empty')}</p>
        </section>
      )}
      {items && items.length > 0 && (
        <div className="review-layout">
          <nav className="review-queue-list" aria-label={t('listingsReview.queue', { count: items.length })}>
            <p className="queue-count muted">{t('listingsReview.queue', { count: items.length })}</p>
            {items.map((item) => {
              const on = keyOf(item) === chosen;
              return (
                <button
                  key={keyOf(item)}
                  type="button"
                  className="queue-item"
                  aria-current={on ? 'true' : undefined}
                  onClick={() => {
                    setDone(null);
                    setChosen(keyOf(item));
                  }}
                >
                  <span className="queue-title">{item.title || t('list.untitled')}</span>
                  <span className="queue-sub">
                    {item.provider_name} · {t(`options.provider_category.${item.provider_category}`)}
                  </span>
                  <span className="queue-meta">
                    <span className={`badge ${item.live ? 'status-draft' : 'status-in_review'}`}>
                      {item.live ? t('listingsReview.change') : t('listingsReview.new')}
                    </span>
                    {item.documents_needed && <span className="badge status-out">{t('documents.queue')}</span>}
                    <span className="muted">
                      {t(`listingsReview.types.${item.type === 'offers' ? 'offer' : 'listing'}`)} ·{' '}
                      {formatDate(item.sent_at)}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
          <div className="review-side">
            {current ? (
              <ReviewPanel key={keyOf(current)} item={current} onDone={(message) => decided(current, message)} />
            ) : (
              <section className="card empty">
                <p>{t('listingsReview.panel.choose')}</p>
              </section>
            )}
          </div>
        </div>
      )}
    </>
  );
}
