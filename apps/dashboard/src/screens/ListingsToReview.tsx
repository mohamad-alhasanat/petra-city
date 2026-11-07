// MARKETPLACE → Listings to review (Mohamad, 2026-11-07; step M2.2): every new listing, offer or change a service
// provider sent from the app, oldest first. Each opens on its normal record page, where Mohamad edits it if needed and
// publishes it, or sends it back with a reason the provider sees. Owner only.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ListingToReview } from '@petra-city/shared';
import { api } from '../api.ts';
import { recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, formatDate } from '../ui.tsx';

export function ListingsToReview() {
  const { t } = useTranslation();
  const [items, setItems] = useState<ListingToReview[] | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    api<{ items: ListingToReview[] }>('/marketplace/listings').then(
      (res) => active && setItems(res.items),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.marketplace')}</p>
          <h1>{t('listingsReview.title')}</h1>
          <p className="lede">{t('listingsReview.lede')}</p>
        </div>
      </div>
      {error !== null && <ErrorNotice error={error} />}
      {!items && error === null && <p className="muted">{t('app.loading')}</p>}
      {items && items.length === 0 && (
        <section className="card empty">
          <p>{t('listingsReview.empty')}</p>
        </section>
      )}
      {items && items.length > 0 && (
        <div className="records review-queue" role="table" aria-label={t('listingsReview.title')}>
          <div className="records-head" role="row">
            <span role="columnheader">{t('listingsReview.listing')}</span>
            <span role="columnheader">{t('listingsReview.provider')}</span>
            <span role="columnheader">{t('listingsReview.what')}</span>
            <span role="columnheader">{t('listingsReview.sent')}</span>
          </div>
          {items.map((item) => {
            const section = sectionByType(item.type);
            if (!section) return null;
            return (
              <a
                key={`${item.type}:${item.id}`}
                className="records-row"
                role="row"
                href={`#${recordPath(section, item.id)}`}
              >
                <span role="cell" className="records-title">
                  {item.title || t('list.untitled')}
                </span>
                <span role="cell">
                  {item.provider_name}
                  <span className="records-sub">{t(`options.provider_category.${item.provider_category}`)}</span>
                </span>
                <span role="cell">
                  {t(`listingsReview.types.${item.type === 'offers' ? 'offer' : 'listing'}`)}
                  <span className="records-sub">
                    {item.live ? t('listingsReview.change') : t('listingsReview.new')}
                  </span>
                </span>
                <span role="cell" className="muted">
                  {formatDate(item.sent_at)}
                </span>
              </a>
            );
          })}
        </div>
      )}
    </>
  );
}
