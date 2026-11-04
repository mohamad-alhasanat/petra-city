import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ContentListItem, ContentStatus } from '@petra-city/shared';
import { CONTENT_STATUSES, STALE_TYPES, isStale } from '@petra-city/shared';
import { api } from '../../api.ts';
import type { Section } from '../../router.ts';
import { listPath, recordPath } from '../../router.ts';
import { ErrorNotice, StatusBadge, formatDate, formatDay } from '../../ui.tsx';

/** "active" shows everything except archived records. */
type Filter = 'active' | ContentStatus;
const FILTERS: readonly Filter[] = ['active', ...CONTENT_STATUSES];

/** One content section: its records, newest change first, with a status filter and a search box. */
export function ContentList({ section, status }: { section: Section; status: ContentStatus | null }) {
  /** In the app and last verified too long ago (task 1.9). */
  const stale = (item: ContentListItem) =>
    item.live &&
    item.status !== 'archived' &&
    (STALE_TYPES as readonly string[]).includes(section.type) &&
    isStale(section.type, item.last_verified, new Date());
  const { t } = useTranslation();
  const [items, setItems] = useState<ContentListItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const filter: Filter = status ?? 'active';

  useEffect(() => {
    let active = true;
    setItems(null);
    setError(null);
    api<{ items: ContentListItem[] }>(`/content/${section.type}`).then(
      (res) => active && setItems(res.items),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [section.type]);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (items ?? []).filter(
      (item) =>
        (filter === 'active' ? item.status !== 'archived' : item.status === filter) &&
        (!words || item.title.toLowerCase().includes(words)),
    );
  }, [items, filter, search]);

  const count = (f: Filter) =>
    (items ?? []).filter((item) => (f === 'active' ? item.status !== 'archived' : item.status === f)).length;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('sections.eyebrow')}</p>
          <h1>{t(`sections.${section.slug}.title`)}</h1>
          <p className="lede">{t(`sections.${section.slug}.lede`)}</p>
        </div>
        <a className="primary button-link" href={`#${recordPath(section, 'new')}`}>
          {t(`sections.${section.slug}.new`)}
        </a>
      </div>

      <div className="toolbar">
        <nav className="filters" aria-label={t('list.filterLabel')}>
          {FILTERS.map((f) => (
            <a
              key={f}
              className="filter"
              href={`#${listPath(section, f === 'active' ? undefined : f)}`}
              aria-current={f === filter ? 'true' : undefined}
            >
              {t(`list.filter.${f}`)}
              {items && <span className="filter-count">{count(f)}</span>}
            </a>
          ))}
        </nav>
        <input
          type="search"
          className="search"
          placeholder={t('list.search')}
          aria-label={t('list.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error !== null && <ErrorNotice error={error} />}
      {!items && error === null && <p className="muted">{t('app.loading')}</p>}
      {items && shown.length === 0 && (
        <section className="card empty">
          <p>{items.length === 0 ? t(`sections.${section.slug}.empty`) : t('list.noMatch')}</p>
        </section>
      )}
      {shown.length > 0 && (
        <div className="records" role="table" aria-label={t(`sections.${section.slug}.title`)}>
          <div className="records-head" role="row">
            <span role="columnheader">{t('list.name')}</span>
            <span role="columnheader">{t('list.status')}</span>
            <span role="columnheader">{t('list.confidence')}</span>
            <span role="columnheader">{t('list.lastVerified')}</span>
            <span role="columnheader">{t('list.lastChange')}</span>
          </div>
          {shown.map((item) => (
            <a key={item.id} className="records-row" role="row" href={`#${recordPath(section, item.id)}`}>
              <span role="cell" className="records-title">
                {item.title || t('list.untitled')}
              </span>
              <span role="cell">
                <StatusBadge status={item.status} />
                {item.live && item.status !== 'published' && <span className="live-mark">{t('list.live')}</span>}
              </span>
              <span role="cell" className="muted">
                {t(`options.confidence.${item.confidence}`)}
              </span>
              <span role="cell" className="muted">
                {item.last_verified ? formatDay(item.last_verified) : '—'}
                {stale(item) && <span className="badge stale">{t('stale.badge')}</span>}
              </span>
              <span role="cell" className="muted">
                {formatDate(item.updated_at)}
                {item.updated_by_name && ` · ${item.updated_by_name}`}
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}
