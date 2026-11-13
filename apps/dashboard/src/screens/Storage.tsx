// Storage (task 1.10; docs/HOSTING.md → Storage monitoring): how full the hosting account is, what takes the space,
// the week's 503 and 508 answers, and cleanup suggestions the owner can delete after confirming. Nothing is deleted
// without that confirm click (CLAUDE.md).
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STORAGE_LEVELS, can } from '@petra-city/shared';
import type { CleanupItem, CleanupResult, StorageBreakdown, StorageStatus, User } from '@petra-city/shared';
import { api, post } from '../api.ts';
import { ErrorNotice, Notice, formatDate } from '../ui.tsx';

/** "850 KB", "12.4 MB", "1.61 GB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(0, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

const percentOf = (usage: StorageBreakdown) => (usage.quota ? (usage.total / usage.quota) * 100 : null);

export function useStorage() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(() => {
    api<StorageStatus>('/storage').then(setStatus, setError);
  }, []);
  useEffect(load, [load]);
  return { status, setStatus, error, setError, load };
}

/** The bar and the line under it, and the warning for the level. */
export function StorageMeter({ status }: { status: StorageStatus }) {
  const { t } = useTranslation();
  if (!status.usage) return <p className="muted">{t('storage.notMeasured')}</p>;
  const percent = percentOf(status.usage);
  return (
    <>
      {percent !== null && (
        <div
          className={`meter level-${status.level}`}
          role="meter"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percent)}
          aria-label={t('storage.used')}
        >
          <span style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
      )}
      <p>
        {percent !== null
          ? t('storage.summary', {
              used: formatBytes(status.usage.total),
              quota: formatBytes(status.usage.quota as number),
              percent: Math.round(percent),
            })
          : t('storage.summaryNoQuota', { used: formatBytes(status.usage.total) })}{' '}
        <span className="muted">
          {status.measured_at && t('storage.measured', { date: formatDate(status.measured_at) })}
        </span>
      </p>
      {status.level === 'warning' && (
        <Notice kind="warning">{t('storage.levels.warning', { at: STORAGE_LEVELS.warning * 100 })}</Notice>
      )}
      {status.level === 'danger' && (
        <Notice kind="error">{t('storage.levels.danger', { at: STORAGE_LEVELS.danger * 100 })}</Notice>
      )}
      {status.level === 'full' && (
        <Notice kind="error">{t('storage.levels.full', { at: STORAGE_LEVELS.full * 100 })}</Notice>
      )}
    </>
  );
}

const ROWS = ['content', 'images', 'audio', 'database', 'logs', 'backups', 'other'] as const;

export function StorageScreen({ me }: { me: User }) {
  const { t } = useTranslation();
  const { status, setStatus, error, setError } = useStorage();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<'versions' | 'logs' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const owner = can(me.role, 'storage.manage');

  async function measure() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setStatus(await post<StorageStatus>('/storage/measure', {}));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function clean(kind: 'versions' | 'logs', items: readonly CleanupItem[]) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await post<CleanupResult>('/storage/cleanup', { kind, items: items.map((i) => i.id) });
      setStatus(result.status);
      setMessage(t('storage.cleaned', { count: result.deleted, size: formatBytes(result.bytes) }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      setAsking(null);
    }
  }

  const group = (kind: 'versions' | 'logs', items: readonly CleanupItem[]) => {
    const total = items.reduce((sum, i) => sum + i.bytes, 0);
    return (
      <div className="cleanup-group">
        <h3>{t(`storage.cleanup.${kind}.title`)}</h3>
        <p className="hint">{t(`storage.cleanup.${kind}.hint`)}</p>
        {items.length === 0 ? (
          <p className="muted">{t('storage.cleanup.none')}</p>
        ) : (
          <>
            <ul className="problems">
              {items.map((item) => (
                <li key={item.id}>
                  {item.label} <span className="muted">({formatBytes(item.bytes)})</span>
                </li>
              ))}
            </ul>
            {owner &&
              (asking === kind ? (
                <div className="ask">
                  <p>{t('storage.cleanup.confirm', { count: items.length, size: formatBytes(total) })}</p>
                  <div className="actions wrap">
                    <button
                      type="button"
                      className="ghost strong"
                      disabled={busy}
                      onClick={() => void clean(kind, items)}
                    >
                      {t('storage.cleanup.yes')}
                    </button>
                    <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(null)}>
                      {t('storage.cleanup.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(kind)}>
                  {t('storage.cleanup.delete', { count: items.length, size: formatBytes(total) })}
                </button>
              ))}
          </>
        )}
      </div>
    );
  };

  return (
    <>
      <p className="eyebrow">{t('storage.eyebrow')}</p>
      <h1>{t('storage.title')}</h1>
      <p className="lede">{t('storage.intro')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {message && <Notice kind="success">{message}</Notice>}
      {!status && error === null && <p className="muted">{t('app.loading')}</p>}
      {status && (
        <>
          <section className="card">
            <StorageMeter status={status} />
            {owner && (
              <button type="button" className="ghost" disabled={busy} onClick={() => void measure()}>
                {busy ? t('storage.measuring') : t('storage.measureNow')}
              </button>
            )}
          </section>

          {status.usage && (
            <section className="card" aria-labelledby="storage-breakdown">
              <h2 id="storage-breakdown">{t('storage.breakdown')}</h2>
              <table className="counts storage-table">
                <tbody>
                  {ROWS.map((row) => {
                    const bytes = status.usage?.[row] ?? 0;
                    const share = status.usage?.quota ? (bytes / status.usage.quota) * 100 : null;
                    return (
                      <tr key={row}>
                        <th scope="row">{t(`storage.rows.${row}`)}</th>
                        <td>{formatBytes(bytes)}</td>
                        <td className="muted">
                          {share === null ? '' : `${share < 1 ? share.toFixed(1) : Math.round(share)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="hint">{t('storage.otherHint')}</p>
            </section>
          )}

          <section className="card" aria-labelledby="storage-errors">
            <h2 id="storage-errors">{t('storage.errorsTitle')}</h2>
            <p>
              {t('storage.errors503', { count: status.errors.counts['503'] })}
              <br />
              {t('storage.errors508', { count: status.errors.counts['508'] })}
            </p>
            <p className="hint">{t('storage.errorsHint')}</p>
          </section>

          <section className="card" aria-labelledby="storage-cleanup">
            <h2 id="storage-cleanup">{t('storage.cleanup.title')}</h2>
            <p className="hint block">{owner ? t('storage.cleanup.intro') : t('storage.cleanup.ownerOnly')}</p>
            {group('versions', status.cleanup.versions)}
            {group('logs', status.cleanup.logs)}
          </section>
        </>
      )}
    </>
  );
}

/** Home: the bar, the level, and a link to the details. */
export function StorageCard() {
  const { t } = useTranslation();
  const { status, error } = useStorage();
  const suggestions = status ? status.cleanup.versions.length + status.cleanup.logs.length : 0;
  return (
    <section className="card" aria-labelledby="storage-card">
      <h2 id="storage-card">{t('storage.title')}</h2>
      {error !== null && <ErrorNotice error={error} />}
      {!status && error === null && <p className="muted">{t('app.loading')}</p>}
      {status && <StorageMeter status={status} />}
      {status && suggestions > 0 && <p className="muted">{t('storage.suggestions', { count: suggestions })}</p>}
      <a className="card-link" href="#/storage">
        {t('storage.details')}
      </a>
    </section>
  );
}
