// MARKETPLACE → Service Providers (Mohamad, 2026-11-07; step M1.2): the applications sent from the app, and Approve or
// Reject with a reason. Text only (no documents): Mohamad reviews each one himself. Owner only.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PROVIDER_STATUSES } from '@petra-city/shared';
import type { ProviderDetail, ProviderListItem, ProviderOwned, ProviderStatus } from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { ErrorNotice, Notice, TextAreaField, fieldError, formatDate } from '../ui.tsx';

/** A provider status, styled like the content statuses (waiting, live, out). */
function ProviderBadge({ status }: { status: ProviderStatus }) {
  const { t } = useTranslation();
  const look = { pending: 'in_review', approved: 'published', rejected: 'out' }[status];
  return <span className={`badge status-${look}`}>{t(`options.provider_status.${status}`)}</span>;
}

/** Digits only, for a WhatsApp link (wa.me needs the number with its country code, no + or spaces). */
const waDigits = (phone: string) => phone.replace(/\D/g, '');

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
          <p className="eyebrow">{t('nav.marketplace')}</p>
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
