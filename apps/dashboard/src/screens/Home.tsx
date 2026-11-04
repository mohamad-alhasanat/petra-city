import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContentStatus, ContentSummary, User } from '@petra-city/shared';
import { api } from '../api.ts';
import { SECTIONS, listPath } from '../router.ts';
import { ErrorNotice } from '../ui.tsx';
import { PackCard } from './PackCard.tsx';
import { StaleCard } from './StaleCard.tsx';
import { StorageCard } from './Storage.tsx';

type Health =
  | { state: 'loading' }
  | { state: 'ok'; database: string; schema: string; version: string }
  | { state: 'error'; message: string };

const COLUMNS: readonly ContentStatus[] = ['draft', 'in_review', 'published'];

export function Home({ user }: { user: User }) {
  const { t } = useTranslation();
  const [health, setHealth] = useState<Health>({ state: 'loading' });
  const [summary, setSummary] = useState<ContentSummary | null>(null);
  const [summaryError, setSummaryError] = useState<unknown>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as { database?: string; schema?: string; version?: string };
        setHealth({
          state: 'ok',
          database: body.database ?? 'unknown',
          schema: body.schema ?? 'unknown',
          version: body.version ?? 'unknown',
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setHealth({ state: 'error', message: error instanceof Error ? error.message : t('errors.network') });
        }
      });
    api<ContentSummary>('/content/summary').then(setSummary, setSummaryError);
    return () => controller.abort();
  }, [t]);

  const waiting = summary ? SECTIONS.reduce((n, s) => n + (summary[s.type].in_review ?? 0), 0) : 0;

  return (
    <>
      <p className="eyebrow">{t('home.eyebrow')}</p>
      <h1>{t('home.title')}</h1>
      <p className="lede">{t('home.lede', { name: user.name })}</p>

      <section className="card">
        <h2>{t('home.contentTitle')}</h2>
        {summaryError !== null && <ErrorNotice error={summaryError} />}
        {!summary && summaryError === null && <p className="muted">{t('app.loading')}</p>}
        {summary && (
          <>
            <p className="muted">
              {user.role === 'owner'
                ? t('home.waitingOwner', { count: waiting })
                : t('home.waitingEditor', { count: waiting })}
            </p>
            <table className="counts">
              <thead>
                <tr>
                  <th scope="col">{t('home.section')}</th>
                  {COLUMNS.map((status) => (
                    <th key={status} scope="col">
                      {t(`options.status.${status}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SECTIONS.map((section) => (
                  <tr key={section.slug}>
                    <th scope="row">
                      <a href={`#${listPath(section)}`}>{t(`sections.${section.slug}.title`)}</a>
                    </th>
                    {COLUMNS.map((status) => {
                      const n = summary[section.type][status] ?? 0;
                      return (
                        <td key={status}>
                          {n > 0 ? <a href={`#${listPath(section, status)}`}>{n}</a> : <span className="muted">0</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </section>

      <PackCard user={user} />

      <StaleCard />

      <StorageCard />

      <section className="card" aria-live="polite">
        <h2>{t('home.statusTitle')}</h2>
        {health.state === 'loading' && <p className="muted">{t('home.checking')}</p>}
        {health.state === 'ok' && (
          <p>
            <span className="badge ok">{t('home.online')}</span>{' '}
            {t('home.statusLine', { version: health.version, database: health.database, schema: health.schema })}
          </p>
        )}
        {health.state === 'error' && (
          <p>
            <span className="badge attention">{t('home.offline')}</span> {health.message}
          </p>
        )}
      </section>
    </>
  );
}
