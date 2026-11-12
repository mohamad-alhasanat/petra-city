import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { can, formatJod } from '@petra-city/shared';
import type { ContentStatus, ContentSummary, User } from '@petra-city/shared';
import { api } from '../api.ts';
import { useWaiting } from '../marketplace.ts';
import type { Page } from '../router.ts';
import { PAGES, bookingsPath, listPath } from '../router.ts';
import { ErrorNotice } from '../ui.tsx';
import { PackCard } from './PackCard.tsx';
import { StorageCard } from './Storage.tsx';

type Health =
  | { state: 'loading' }
  | { state: 'ok'; database: string; schema: string; version: string }
  | { state: 'error'; message: string };

const COLUMNS: readonly ContentStatus[] = ['draft', 'in_review', 'published'];

/** How many records a page lists in a status: its tables, or only its categories or types of a shared table. */
function countOf(summary: ContentSummary, page: Page, status: ContentStatus): number {
  return page.tabs.reduce((sum, tab) => {
    const type = tab.section.type;
    if (!tab.field) return sum + (summary.types[type][status] ?? 0);
    const groups = summary.groups[type] ?? {};
    const values = tab.except ? Object.keys(groups).filter((g) => !tab.except?.includes(g)) : (tab.values ?? []);
    return sum + values.reduce((n, value) => n + (groups[value]?.[status] ?? 0), 0);
  }, 0);
}

/**
 * Needs you (A4, 2026-11-08): what providers sent and what applicants wait for, each opening its list; bookings a provider
 * has not answered after 20 hours (C2.3) and reviews a provider reported (D3), when there are some.
 */
function NeedsYou({ bookings, reviews }: { bookings: boolean; reviews: boolean }) {
  const { t } = useTranslation();
  const waiting = useWaiting(true);
  if (!waiting) return null;
  const tiles = [
    { key: 'listings', href: '#/listings', count: waiting.listings },
    { key: 'applications', href: '#/providers?status=pending', count: waiting.applications },
    // Business profiles (B3): only when one waits, so Home does not grow a tile that is always zero.
    ...(waiting.profiles > 0
      ? [{ key: 'profiles', href: '#/providers?status=approved', count: waiting.profiles }]
      : []),
    ...(bookings && waiting.bookings > 0
      ? [{ key: 'bookings', href: `#${bookingsPath({ status: 'waiting' })}`, count: waiting.bookings }]
      : []),
    // Reviews a provider reported (D3): only when one waits.
    ...(reviews && waiting.reviews > 0 ? [{ key: 'reviews', href: '#/reviews', count: waiting.reviews }] : []),
  ];
  return (
    <section className="needs" aria-labelledby="needs-title">
      <h2 id="needs-title">{t('home.needs.title')}</h2>
      <div className="needs-grid">
        {tiles.map((tile) => (
          <a key={tile.key} className={`need${tile.count > 0 ? ' waiting' : ''}`} href={tile.href}>
            <span className="need-count">{tile.count}</span>
            <span className="need-label">{t(`home.needs.${tile.key}`, { count: tile.count })}</span>
          </a>
        ))}
      </div>
      {bookings && waiting.month && (
        <a className="month-line" href={`#${bookingsPath({ days: 'month' })}`}>
          {t('home.bookingsMonth', {
            count: waiting.month.count,
            booked: formatJod(waiting.month.total_fils),
            ours: formatJod(waiting.month.commission_fils),
          })}
        </a>
      )}
    </section>
  );
}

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

  const waiting = summary ? Object.values(summary.types).reduce((n, counts) => n + (counts.in_review ?? 0), 0) : 0;

  return (
    <>
      <p className="eyebrow">{t('home.eyebrow')}</p>
      <h1>{t('home.title')}</h1>
      <p className="lede">{t('home.lede', { name: user.name })}</p>

      {can(user.role, 'providers.review') && (
        <NeedsYou bookings={can(user.role, 'bookings.manage')} reviews={can(user.role, 'reviews.manage')} />
      )}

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
            <div className="table-scroll">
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
                  {PAGES.map((page) => (
                    <tr key={page.slug}>
                      <th scope="row">
                        <a href={`#${listPath(page)}`}>{t(`pages.${page.slug}.title`)}</a>
                      </th>
                      {COLUMNS.map((status) => {
                        const n = countOf(summary, page, status);
                        return (
                          <td key={status}>
                            {n > 0 ? (
                              <a href={`#${listPath(page, undefined, status)}`}>{n}</a>
                            ) : (
                              <span className="muted">0</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <PackCard user={user} />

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
