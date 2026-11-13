// The search screen (E1, Q135): what the box at the top found. Pages of the menu by their names; records by their
// names (GET /search); for the owner also service providers and bookings. Each result opens its own page.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarCheckIcon, SearchIcon, UsersIcon } from 'lucide-react';
import { SEARCH_MIN } from '@petra-city/shared';
import type { SearchResults } from '@petra-city/shared';
import { api } from '../api.ts';
import { pageOf, recordPath, sectionByType } from '../router.ts';
import { Glyph } from '../shell/icons.tsx';
import type { MenuEntry, MenuItem } from '../shell/menu.ts';
import { PAGE_ICONS } from '../shell/menu.ts';
import { ErrorNotice } from '../ui.tsx';

type State =
  | { readonly status: 'short' }
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: unknown }
  | { readonly status: 'done'; readonly results: SearchResults };

export function SearchScreen({ q, entries }: { q: string; entries: readonly MenuEntry[] }) {
  const { t } = useTranslation();
  const words = q.trim();
  const [state, setState] = useState<State>(words.length < SEARCH_MIN ? { status: 'short' } : { status: 'loading' });

  useEffect(() => {
    if (words.length < SEARCH_MIN) {
      setState({ status: 'short' });
      return;
    }
    let active = true;
    setState({ status: 'loading' });
    api<SearchResults>(`/search?q=${encodeURIComponent(words)}`).then(
      (results) => active && setState({ status: 'done', results }),
      (error: unknown) => active && setState({ status: 'error', error }),
    );
    return () => {
      active = false;
    };
  }, [words]);

  const needle = words.toLowerCase();
  const pages: MenuItem[] =
    words.length < SEARCH_MIN
      ? []
      : entries
          .flatMap((e) => (e.kind === 'item' ? [e.item] : e.group.items))
          .filter((item) => t(item.label).toLowerCase().includes(needle));

  const results = state.status === 'done' ? state.results : null;
  const nothing =
    results !== null &&
    pages.length === 0 &&
    results.records.length === 0 &&
    (results.providers ?? []).length === 0 &&
    (results.bookings ?? []).length === 0;

  return (
    <>
      <p className="eyebrow">{t('search.title')}</p>
      <h1>{words ? t('search.for', { q: words }) : t('search.title')}</h1>

      {state.status === 'short' && <p className="lede">{t('search.hint')}</p>}
      {state.status === 'loading' && (
        <p className="muted" role="status">
          {t('search.searching')}
        </p>
      )}
      {state.status === 'error' && <ErrorNotice error={state.error} />}

      {nothing && (
        <section className="card empty search-empty">
          <span className="tile-icon" aria-hidden="true">
            <SearchIcon size={24} />
          </span>
          <h2>{t('search.none', { q: words })}</h2>
          <p className="muted">{t('search.noneHint')}</p>
        </section>
      )}

      {pages.length > 0 && (
        <section className="search-group" aria-labelledby="found-pages">
          <h2 id="found-pages">{t('search.pages')}</h2>
          <ul className="search-list">
            {pages.map((item) => (
              <li key={item.key}>
                <a className="search-row" href={item.href}>
                  <span className="tile-icon" aria-hidden="true">
                    <Glyph name={item.icon} />
                  </span>
                  <span className="search-text">
                    <span className="search-name">{t(item.label)}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results && results.records.length > 0 && (
        <section className="search-group" aria-labelledby="found-records">
          <h2 id="found-records">{t('search.records')}</h2>
          <ul className="search-list">
            {results.records.map((record) => {
              const section = sectionByType(record.type);
              if (!section) return null;
              const group = record.group ?? '';
              const page = pageOf(section, { category: group, type: group, kind: group })?.page ?? null;
              return (
                <li key={`${record.type}:${record.id}`}>
                  <a className="search-row" href={`#${recordPath(section, record.id)}`}>
                    <span className="tile-icon" aria-hidden="true">
                      <Glyph name={page ? (PAGE_ICONS[page.slug] ?? 'compass') : 'compass'} />
                    </span>
                    <span className="search-text">
                      <span className="search-name">{record.name}</span>
                      <span className="search-sub">
                        {page ? `${t(`pages.${page.slug}.title`)} · ` : ''}
                        {t(`options.status.${record.status}`)}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {results?.providers && results.providers.length > 0 && (
        <section className="search-group" aria-labelledby="found-providers">
          <h2 id="found-providers">{t('search.providers')}</h2>
          <ul className="search-list">
            {results.providers.map((p) => (
              <li key={p.id}>
                <a className="search-row" href={`#/providers/${p.id}`}>
                  <span className="tile-icon" aria-hidden="true">
                    <UsersIcon size={20} />
                  </span>
                  <span className="search-text">
                    <span className="search-name">{p.business_name}</span>
                    <span className="search-sub">
                      {p.applicant} · {t(`options.provider_category.${p.category}`)} ·{' '}
                      {t(`options.provider_status.${p.status}`)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results?.bookings && results.bookings.length > 0 && (
        <section className="search-group" aria-labelledby="found-bookings">
          <h2 id="found-bookings">{t('search.bookings')}</h2>
          <ul className="search-list">
            {results.bookings.map((b) => (
              <li key={b.id}>
                <a className="search-row" href={`#/bookings/${b.id}`}>
                  <span className="tile-icon" aria-hidden="true">
                    <CalendarCheckIcon size={20} />
                  </span>
                  <span className="search-text">
                    <span className="search-name">
                      {b.code} · {b.listing_name}
                    </span>
                    <span className="search-sub">
                      {b.visitor ? `${b.visitor} · ` : ''}
                      {b.day} · {t(`bookingsAdmin.status.${b.status}`)}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
