// MARKETPLACE → Service Providers (Mohamad, 2026-11-07; step M1.2): the applications sent from the app, and Approve or
// Reject with a reason. Text only (no documents): Mohamad reviews each one himself. Owner only. A provider's page also
// lists their listings and offers, where each stands and a listing's quality (A4, 2026-11-08).
import { Fragment, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PROVIDER_STATUSES } from '@petra-city/shared';
import type {
  ProviderBookingStats,
  ProviderDetail,
  ProviderItem,
  ProviderListItem,
  ProviderOwned,
  ProviderReviewStats,
  ProviderStatus,
} from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { bookingsPath, recordPath, reviewsPath, sectionByType } from '../router.ts';
import { ProfileCard } from './ProfileReview.tsx';
import { ErrorNotice, Notice, TextAreaField, fieldError, formatDate } from '../ui.tsx';

/**
 * Their reviews in numbers (D3): the average and how many, the ones they reported that wait for a decision, and the
 * list one link away.
 */
function ProviderReviews({ providerId, stats }: { providerId: string; stats: ProviderReviewStats }) {
  const { t } = useTranslation();
  return (
    <section className="card">
      <h2>{t('providers.reviews.title')}</h2>
      {stats.count === 0 ? (
        <p className="muted">{t('providers.reviews.none')}</p>
      ) : (
        <>
          <p>{t('providers.reviews.line', { average: stats.average.toFixed(1), count: stats.count })}</p>
          {stats.reported > 0 && (
            <p>
              <a className="card-link" href={`#${reviewsPath()}`}>
                {t('providers.reviews.reported', { count: stats.reported })}
              </a>
            </p>
          )}
          <p>
            <a className="card-link" href={`#${reviewsPath({ list: 'all', provider: providerId })}`}>
              {t('providers.reviews.open')}
            </a>
          </p>
        </>
      )}
    </section>
  );
}

/** A provider status, styled like the content statuses (waiting, live, out). */
function ProviderBadge({ status }: { status: ProviderStatus }) {
  const { t } = useTranslation();
  const look = { pending: 'in_review', approved: 'published', rejected: 'out' }[status];
  return <span className={`badge status-${look}`}>{t(`options.provider_status.${status}`)}</span>;
}

/** Digits only, for a WhatsApp link (wa.me needs the number with its country code, no + or spaces). */
const waDigits = (phone: string) => phone.replace(/\D/g, '');

/** Where a provider's listing or offer stands, styled like the content statuses. */
const STATE_LOOK = {
  draft: 'draft',
  waiting: 'in_review',
  change_waiting: 'in_review',
  live: 'published',
  sent_back: 'draft',
} as const;

/**
 * Their bookings in numbers (C2.3): all, confirmed, checked in, declined, not answered in time, and cancelled by whom,
 * with how often they cancel the bookings they confirmed (Q116); the list one link away.
 */
function ProviderBookings({ providerId, stats }: { providerId: string; stats: ProviderBookingStats }) {
  const { t } = useTranslation();
  const share = stats.confirmed > 0 ? Math.round((stats.cancelled_by_provider / stats.confirmed) * 100) : null;
  const lines = [
    { key: 'total', value: stats.total },
    { key: 'confirmed', value: stats.confirmed },
    { key: 'checked_in', value: stats.checked_in },
    { key: 'declined', value: stats.declined },
    { key: 'missed', value: stats.missed },
    { key: 'cancelled_by_provider', value: stats.cancelled_by_provider },
    { key: 'cancelled_by_visitor', value: stats.cancelled_by_visitor },
    { key: 'cancelled_by_petra_city', value: stats.cancelled_by_petra_city },
  ];
  return (
    <section className="card">
      <h2>{t('providers.bookings.title')}</h2>
      {stats.total === 0 ? (
        <p className="muted">{t('providers.bookings.none')}</p>
      ) : (
        <>
          <dl className="facts">
            {lines.map((line) => (
              <Fragment key={line.key}>
                <dt>{t(`providers.bookings.${line.key}`)}</dt>
                <dd>{line.value}</dd>
              </Fragment>
            ))}
          </dl>
          {share !== null && (
            <p className={share > 0 ? '' : 'muted'}>
              {t('providers.bookings.share', { share, count: stats.confirmed })}
            </p>
          )}
          <p>
            <a className="card-link" href={`#${bookingsPath({ provider: providerId })}`}>
              {t('providers.bookings.open')}
            </a>
          </p>
        </>
      )}
    </section>
  );
}

/** Their listings and offers (A4): where each stands and a listing's quality; each opens its record. */
function ProviderItems({ items }: { items: ProviderDetail['items'] }) {
  const { t } = useTranslation();
  const row = (item: ProviderItem) => {
    const section = sectionByType(item.type);
    const content = (
      <>
        <span role="cell" className="records-title">
          {item.title || t('list.untitled')}
          {item.ends_on && (
            <span className="records-sub">
              {item.listing_name ? `${item.listing_name} · ` : ''}
              {t('providers.items.until', { date: item.ends_on })}
            </span>
          )}
        </span>
        <span role="cell">
          <span className={`badge status-${STATE_LOOK[item.state]}`}>{t(`providers.items.state.${item.state}`)}</span>
        </span>
        <span role="cell">
          {item.quality ? (
            <span className={`badge quality-${item.quality}`}>{t(`quality.${item.quality}`)}</span>
          ) : (
            <span className="muted">—</span>
          )}
        </span>
      </>
    );
    return section ? (
      <a key={item.id} className="records-row" role="row" href={`#${recordPath(section, item.id)}`}>
        {content}
      </a>
    ) : (
      <div key={item.id} className="records-row" role="row">
        {content}
      </div>
    );
  };
  const all = [...items.listings, ...items.offers];
  return (
    <section className="card">
      <h2>{t('providers.items.title')}</h2>
      {all.length === 0 ? (
        <p className="muted">{t('providers.items.none')}</p>
      ) : (
        <div className="records provider-items" role="table" aria-label={t('providers.items.title')}>
          <div className="records-head" role="row">
            <span role="columnheader">{t('providers.items.name')}</span>
            <span role="columnheader">{t('providers.items.where')}</span>
            <span role="columnheader">{t('providers.items.quality')}</span>
          </div>
          {all.map(row)}
        </div>
      )}
    </section>
  );
}

export function ProviderList({ status }: { status: ProviderStatus }) {
  const { t } = useTranslation();
  const [data, setData] = useState<{ items: ProviderListItem[]; counts: Record<ProviderStatus, number> } | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    api<{ items: ProviderListItem[]; counts: Record<ProviderStatus, number> }>(`/providers?status=${status}`).then(
      (res) => active && setData(res),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [status]);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('providers.title')}</h1>
          <p className="lede">{t('providers.lede')}</p>
        </div>
      </div>
      <div className="toolbar">
        <nav className="filters" aria-label={t('list.filterLabel')}>
          {PROVIDER_STATUSES.map((s) => (
            <a
              key={s}
              className="filter"
              href={`#/providers?status=${s}`}
              aria-current={s === status ? 'true' : undefined}
            >
              {t(`options.provider_status.${s}`)}
              {data && <span className="filter-count">{data.counts[s]}</span>}
            </a>
          ))}
        </nav>
      </div>
      {error !== null && <ErrorNotice error={error} />}
      {!data && error === null && <p className="muted">{t('app.loading')}</p>}
      {data && data.items.length === 0 && (
        <section className="card empty">
          <p>{t(`providers.empty.${status}`)}</p>
        </section>
      )}
      {data && data.items.length > 0 && (
        <div className="records providers" role="table" aria-label={t('providers.title')}>
          <div className="records-head" role="row">
            <span role="columnheader">{t('providers.name')}</span>
            <span role="columnheader">{t('field.category')}</span>
            <span role="columnheader">{t('providers.applicant')}</span>
            <span role="columnheader">{t('field.location')}</span>
            <span role="columnheader">{t('providers.submitted')}</span>
          </div>
          {data.items.map((item) => (
            <a key={item.id} className="records-row" role="row" href={`#/providers/${item.id}`}>
              <span role="cell" className="records-title">
                {item.business_name}
                {item.profile_waiting && (
                  <span className="records-sub">
                    <span className="badge status-in_review">{t('providers.profileWaiting')}</span>
                  </span>
                )}
              </span>
              <span role="cell">{t(`options.provider_category.${item.category}`)}</span>
              <span role="cell" className="muted">
                {item.account_name} · {item.account_email}
              </span>
              <span role="cell" className="muted">
                {item.location}
              </span>
              <span role="cell" className="muted">
                {formatDate(item.submitted_at)}
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}

export function ProviderReview({ id }: { id: string }) {
  const { t } = useTranslation();
  const [provider, setProvider] = useState<ProviderDetail | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<{ provider: ProviderDetail }>(`/providers/${id}`).then(
      (res) => active && setProvider(res.provider),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [id]);

  /** "2 listings and 1 offer": only what there is; null when there is nothing. */
  function whatOf(o: ProviderOwned): string | null {
    const parts = [
      o.listings > 0 ? t('providers.listings', { count: o.listings }) : null,
      o.offers > 0 ? t('providers.offers', { count: o.offers }) : null,
    ].filter((p): p is string => p !== null);
    return parts.length === 0 ? null : parts.join(t('providers.and'));
  }

  async function decide(action: 'approve' | 'reject', event?: FormEvent) {
    event?.preventDefault();
    if (!provider) return;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await post<{ provider: ProviderDetail; deleted?: ProviderOwned }>(`/providers/${id}/${action}`, {
        submitted_at: provider.submitted_at,
        ...(action === 'reject' ? { note } : {}),
      });
      setProvider(res.provider);
      marketplaceChanged();
      setRejecting(false);
      setNote('');
      // A withdrawn approval says what was deleted with it (Q90).
      const deleted = res.deleted ? whatOf(res.deleted) : null;
      if (res.deleted) {
        setDone(deleted ? t('providers.done.withdraw', { what: deleted }) : t('providers.done.withdrawNothing'));
      } else {
        setDone(t(`providers.done.${action}`));
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <a className="back" href="#/providers">
      ← {t('providers.title')}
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
  if (!provider) return <p className="muted">{t('app.loading')}</p>;
  const conflict = error instanceof ApiError && error.code === 'revision_conflict';
  const withdrawing = provider.status === 'approved';
  // What withdrawing the approval would delete with it (Q90): said before the button, never after only.
  const toDelete = withdrawing ? whatOf(provider.owned) : null;

  return (
    <>
      {back}
      <h1>{provider.business_name}</h1>
      <section className="card">
        <p>
          <ProviderBadge status={provider.status} />{' '}
          <span className="muted">
            {t('providers.submittedOn', { date: formatDate(provider.submitted_at) })}
            {provider.reviewed_at &&
              ` · ${t('providers.reviewedOn', {
                date: formatDate(provider.reviewed_at),
                name: provider.reviewed_by_name ?? t('changes.system'),
              })}`}
          </span>
        </p>
        {provider.status === 'rejected' && provider.review_note && (
          <p>{t('providers.reason', { note: provider.review_note })}</p>
        )}
        {done && <Notice kind="success">{done}</Notice>}
        {error !== null && (
          <ErrorNotice error={error}>
            {conflict && (
              <button type="button" className="ghost on-notice" onClick={() => window.location.reload()}>
                {t('edit.reload')}
              </button>
            )}
          </ErrorNotice>
        )}
        <div className="actions">
          {provider.status !== 'approved' && (
            <button type="button" className="primary" disabled={busy} onClick={() => void decide('approve')}>
              {t('providers.approve')}
            </button>
          )}
          {!rejecting && provider.status !== 'rejected' && (
            <button type="button" className="ghost" disabled={busy} onClick={() => setRejecting(true)}>
              {provider.status === 'approved' ? t('providers.withdraw') : t('providers.reject')}
            </button>
          )}
        </div>
        {rejecting && (
          <form onSubmit={(e) => void decide('reject', e)} className="reject-form">
            {withdrawing && (
              <Notice kind="warning">
                {toDelete ? t('providers.withdrawWarning', { what: toDelete }) : t('providers.withdrawNothing')}
              </Notice>
            )}
            <TextAreaField
              id="note"
              label={t('providers.reasonLabel')}
              hint={withdrawing ? t('providers.withdrawHint') : t('providers.reasonHint')}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={fieldError(error, 'note')}
            />
            <div className="actions">
              <button type="submit" className={toDelete ? 'danger' : 'primary'} disabled={busy || note.trim() === ''}>
                {!withdrawing
                  ? t('providers.rejectConfirm')
                  : toDelete
                    ? t('providers.withdrawDeleteConfirm')
                    : t('providers.withdrawConfirm')}
              </button>
              <button type="button" className="ghost" disabled={busy} onClick={() => setRejecting(false)}>
                {t('providers.cancel')}
              </button>
            </div>
          </form>
        )}
      </section>

      {provider.profile && <ProfileCard providerId={provider.id} profile={provider.profile} onChanged={setProvider} />}

      <ProviderItems items={provider.items} />

      {provider.status === 'approved' && <ProviderBookings providerId={provider.id} stats={provider.bookings} />}

      {provider.status === 'approved' && <ProviderReviews providerId={provider.id} stats={provider.reviews} />}

      <section className="card">
        <h2>{t('providers.details')}</h2>
        <dl className="facts">
          <dt>{t('field.category')}</dt>
          <dd>{t(`options.provider_category.${provider.category}`)}</dd>
          <dt>{t('field.phone')}</dt>
          <dd>
            <a href={`tel:${provider.phone.replace(/[^\d+]/g, '')}`}>{provider.phone}</a>
          </dd>
          <dt>{t('field.whatsapp')}</dt>
          <dd>
            {provider.whatsapp ? (
              <a href={`https://wa.me/${waDigits(provider.whatsapp)}`} target="_blank" rel="noopener noreferrer">
                {provider.whatsapp}
              </a>
            ) : (
              <span className="muted">{t('providers.noWhatsapp')}</span>
            )}
          </dd>
          <dt>{t('field.location')}</dt>
          <dd>{provider.location}</dd>
          <dt>{t('field.description')}</dt>
          <dd className="pre-line">{provider.description}</dd>
          <dt>{t('providers.agreementLabel')}</dt>
          <dd>
            {provider.agreement_accepted_at
              ? t('providers.agreement', {
                  date: formatDate(provider.agreement_accepted_at),
                  version: provider.agreement_version,
                })
              : t('providers.noAgreement')}
          </dd>
        </dl>
      </section>

      <section className="card">
        <h2>{t('providers.applicant')}</h2>
        <dl className="facts">
          <dt>{t('field.name')}</dt>
          <dd>{provider.account_name}</dd>
          <dt>{t('field.email')}</dt>
          <dd>
            <a href={`mailto:${provider.account_email}`}>{provider.account_email}</a>
          </dd>
          <dt>{t('providers.accountSince')}</dt>
          <dd>{formatDate(provider.account_created_at)}</dd>
        </dl>
      </section>
    </>
  );
}
