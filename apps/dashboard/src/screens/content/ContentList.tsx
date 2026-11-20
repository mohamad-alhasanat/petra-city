// One menu page (E3, from the redesign Mohamad approved on 2026-11-13): an app category, or Trails, Safety alerts,
// Villages. Its icon, how many are published and waiting, and Add at the top; tabs when it lists two tables (Things To
// Do: experiences and events); the search, the status filters with counts and the sorting; the records as a list or as
// cards with their first photo (the choice is kept in this browser). A provider's listing shows who it belongs to and
// its quality (Q94). On the five provider pages a live listing shows its place in the Petra City order, and the list
// can be sorted in that order (Stage F2, Q181); a click on the place shows its four parts.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDownUpIcon,
  ChevronDownIcon,
  InfoIcon,
  LayoutGridIcon,
  ListIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
} from 'lucide-react';
import type { ContentListItem, ContentStatus, QualityLevel } from '@petra-city/shared';
import { isListingType, isRankedCategory } from '@petra-city/shared';
import { api } from '../../api.ts';
import type { Page, PageTab } from '../../router.ts';
import { go, listPath, newPath, recordPath, tabHolds } from '../../router.ts';
import { Glyph } from '../../shell/icons.tsx';
import type { IconName } from '../../shell/menu.ts';
import { PAGE_ICONS } from '../../shell/menu.ts';
import { ErrorNotice, StatusBadge, formatDate, formatDateOnly } from '../../ui.tsx';
import { PartBars } from './ListingSteps.tsx';

/** "active" shows every record (there is no archive, Q90). Published first, as in the design. */
type Filter = 'active' | ContentStatus;
const FILTERS: readonly Filter[] = ['active', 'published', 'in_review', 'draft'];

/** "order": the Petra City order, on the five provider pages only (Q181); "changed" stays the first. */
type Sort = 'changed' | 'name' | 'quality' | 'order';

type View = 'list' | 'cards';
const VIEW_KEY = 'petra-dashboard-list-view';

function readView(): View {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list';
  } catch {
    return 'list';
  }
}

function keepView(view: View) {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Not kept: the list opens next time.
  }
}

/** Excellent first; records without a quality (Petra City's own) last. */
const QUALITY_RANK: Readonly<Record<QualityLevel, number>> = { excellent: 0, good: 1, needs_work: 2 };
const rankOf = (item: ContentListItem) => (item.quality ? QUALITY_RANK[item.quality] : 3);

const newestFirst = (a: ContentListItem, b: ContentListItem) => b.updated_at.localeCompare(a.updated_at);

/** Live listings in their place on the page, then the ones not in the app yet, last changed first. */
const byPlace = (a: ContentListItem, b: ContentListItem) =>
  (a.rank?.position ?? Number.POSITIVE_INFINITY) - (b.rank?.position ?? Number.POSITIVE_INFINITY) || newestFirst(a, b);

const sorted = (items: readonly ContentListItem[], sort: Sort): ContentListItem[] =>
  [...items].sort((a, b) =>
    sort === 'name'
      ? a.title.localeCompare(b.title, 'en', { sensitivity: 'base' })
      : sort === 'quality'
        ? rankOf(a) - rankOf(b) || newestFirst(a, b)
        : sort === 'order'
          ? byPlace(a, b)
          : newestFirst(a, b),
  );

/** A record's first photo, or the page's icon when it has none. */
function Picture({ item, icon, size }: { item: ContentListItem; icon: IconName; size: number }) {
  return item.photo_id ? (
    <img src={`/api/media/${item.photo_id}/file`} alt="" loading="lazy" />
  ) : (
    <Glyph name={icon} size={size} />
  );
}

function Quality({ level }: { level: QualityLevel | null }) {
  const { t } = useTranslation();
  return level ? (
    <span className={`badge quality-${level}`}>{t(`quality.${level}`)}</span>
  ) : (
    <span className="muted" aria-label={t('list.noQuality')}>
      —
    </span>
  );
}

export function ContentList({ view, tab, status }: { view: Page; tab: PageTab; status: ContentStatus | null }) {
  const section = tab.section;
  const { t } = useTranslation();
  const [items, setItems] = useState<ContentListItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>('changed');
  const [shape, setShape] = useState<View>(readView);
  /** The listing whose four parts are open under its row. */
  const [opened, setOpened] = useState<string | null>(null);
  const filter: Filter = status ?? 'active';
  const icon = PAGE_ICONS[view.slug] ?? 'compass';
  const words = `pages.${view.slug}.tabs.${tab.slug}`;

  useEffect(() => {
    let active = true;
    setItems(null);
    setError(null);
    api<{ items: ContentListItem[] }>(`/content/${section.type}`).then(
      // A shared table (places, services): only the records of this page's categories or types.
      (res) =>
        active &&
        setItems(res.items.filter((item) => !tab.field || tabHolds(tab, section, { [tab.field]: item.group }))),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [section, tab]);

  // Providers' listings have a quality (Q94): its column and its sorting appear only where there are some.
  const rated = useMemo(() => (items ?? []).some((item) => item.quality !== null), [items]);
  // The five provider pages' listings have a place in the Petra City order (Stage F2): events do not.
  const ranked = isRankedCategory(view.slug.replaceAll('-', '_')) && isListingType(section.type);
  const sortBy: Sort = (sort === 'quality' && !rated) || (sort === 'order' && !ranked) ? 'changed' : sort;
  const ordinal = (n: number) => t('place.position', { count: n, ordinal: true });
  // Not in the app: not published yet, or out of the app for its business's licence documents (Stage F6).
  const notInApp = (item: ContentListItem) => t(item.out_of_app ? 'list.outOfApp' : 'list.notInApp');
  const placeWords = (item: ContentListItem) =>
    item.rank
      ? `${ordinal(item.rank.position)} · ${item.rank.parts.total.toFixed(1)}${item.rank.pinned ? ` · ${t('place.recommended')}` : ''}`
      : notInApp(item);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return sorted(
      (items ?? []).filter(
        (item) =>
          (filter === 'active' || item.status === filter) && (!needle || item.title.toLowerCase().includes(needle)),
      ),
      sortBy,
    );
  }, [items, filter, search, sortBy]);

  const count = (f: Filter) => (items ?? []).filter((item) => f === 'active' || item.status === f).length;
  const choose = (next: View) => {
    setShape(next);
    keepView(next);
  };
  const showAll = () => {
    setSearch('');
    go(listPath(view, tab));
  };
  const addLabel = t(`${words}.new`);
  const byLine = (item: ContentListItem) =>
    item.provider_name ? t('list.byProvider', { name: item.provider_name }) : t('list.byPetraCity');
  const changed = (item: ContentListItem) =>
    `${formatDate(item.updated_at)}${item.updated_by_name ? ` · ${item.updated_by_name}` : ''}`;

  return (
    <>
      <div className="page-head list-head">
        <div className="list-title">
          <span className="tile-icon big" aria-hidden="true">
            <Glyph name={icon} size={30} />
          </span>
          <div>
            <p className="eyebrow">{t(view.group === 'categories' ? 'nav.groups.content' : 'nav.groups.map')}</p>
            <h1>{t(`pages.${view.slug}.title`)}</h1>
            <p className="lede">
              {t(`pages.${view.slug}.lede`)}
              {items && items.length > 0 && (
                <>
                  {' '}
                  {count('in_review') > 0
                    ? t('list.summary', { published: count('published'), waiting: count('in_review') })
                    : t('list.summaryPublished', { published: count('published') })}
                </>
              )}
            </p>
          </div>
        </div>
        <a className="primary button-link list-add" href={`#${newPath(tab)}`}>
          <PlusIcon size={18} aria-hidden="true" />
          {addLabel}
        </a>
      </div>

      {view.tabs.length > 1 && (
        <nav className="filters tabs" aria-label={t('list.tabsLabel')}>
          {view.tabs.map((other) => (
            <a
              key={other.slug}
              className="filter"
              href={`#${listPath(view, other)}`}
              aria-current={other === tab ? 'page' : undefined}
            >
              {t(`pages.${view.slug}.tabs.${other.slug}.label`)}
            </a>
          ))}
        </nav>
      )}

      <div className="list-tools">
        <label className="search-box">
          <SearchIcon size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder={t('list.search')}
            aria-label={t('list.search')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <nav className="filters" aria-label={t('list.filterLabel')}>
          {FILTERS.map((f) => (
            <a
              key={f}
              className="filter"
              href={`#${listPath(view, tab, f === 'active' ? undefined : f)}`}
              aria-current={f === filter ? 'true' : undefined}
            >
              {t(`list.filter.${f}`)}
              {items && <span className="filter-count">{count(f)}</span>}
            </a>
          ))}
        </nav>
        <label className="sort-box">
          <ArrowDownUpIcon size={16} aria-hidden="true" />
          <select aria-label={t('list.sort.label')} value={sortBy} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="changed">{t('list.sort.changed')}</option>
            <option value="name">{t('list.sort.name')}</option>
            {rated && <option value="quality">{t('list.sort.quality')}</option>}
            {ranked && <option value="order">{t('list.sort.order')}</option>}
          </select>
        </label>
        <div className="view-toggle" role="group" aria-label={t('list.view.label')}>
          <button
            type="button"
            aria-pressed={shape === 'list'}
            aria-label={t('list.view.list')}
            title={t('list.view.list')}
            onClick={() => choose('list')}
          >
            <ListIcon size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-pressed={shape === 'cards'}
            aria-label={t('list.view.cards')}
            title={t('list.view.cards')}
            onClick={() => choose('cards')}
          >
            <LayoutGridIcon size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      {error !== null && <ErrorNotice error={error} />}
      {!items && error === null && (
        <div className="records" aria-busy="true" aria-label={t('app.loading')}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="records-row skeleton" />
          ))}
        </div>
      )}
      {items && items.length > 0 && (
        <p className="list-count" aria-live="polite">
          {t(`${words}.count`, { count: shown.length })}
        </p>
      )}
      {items && items.length > 0 && sortBy === 'order' && (
        <p className="list-order-note">
          <InfoIcon size={16} aria-hidden="true" />
          <span>{t('list.orderNote')}</span>
          <a href="#/guide">{t('list.orderGuide')}</a>
        </p>
      )}

      {items?.length === 0 && (
        <section className="list-empty">
          <span className="tile-icon big" aria-hidden="true">
            <Glyph name={icon} size={30} />
          </span>
          <h2>{t(`${words}.empty`)}</h2>
          <a className="ghost button-link" href={`#${newPath(tab)}`}>
            <PlusIcon size={18} aria-hidden="true" />
            {addLabel}
          </a>
        </section>
      )}
      {items && items.length > 0 && shown.length === 0 && (
        <section className="list-empty">
          <span className="tile-icon big" aria-hidden="true">
            <SearchIcon size={28} />
          </span>
          <h2>{t('list.noMatch')}</h2>
          <p>{t('list.noMatchHint')}</p>
          <button type="button" className="ghost" onClick={showAll}>
            {t('list.showAll')}
          </button>
        </section>
      )}

      {shown.length > 0 && shape === 'list' && (
        <div
          className={`records content-list${rated ? ' rated' : ''}${ranked ? ' ranked' : ''}`}
          role="table"
          aria-label={t(`pages.${view.slug}.title`)}
        >
          <div className="records-head" role="row">
            <span role="columnheader">{t('list.name')}</span>
            {ranked && <span role="columnheader">{t('list.place')}</span>}
            <span role="columnheader">{t('list.status')}</span>
            {rated && <span role="columnheader">{t('list.quality')}</span>}
            <span role="columnheader">{t('list.lastChange')}</span>
          </div>
          {ranked &&
            shown.map((item) => (
              <Fragment key={item.id}>
                <div className="records-row linked" role="row">
                  <span role="cell" className="record-name">
                    <span className="thumb" aria-hidden="true">
                      <Picture item={item} icon={icon} size={22} />
                    </span>
                    <span className="records-title">
                      <a className="row-link" href={`#${recordPath(section, item.id)}`}>
                        {item.title || t('list.untitled')}
                      </a>
                      <span className="records-sub">{byLine(item)}</span>
                    </span>
                  </span>
                  <span role="cell" className="record-place">
                    {item.rank ? (
                      <>
                        <button
                          type="button"
                          className="place-button"
                          aria-expanded={opened === item.id}
                          aria-controls={`parts-${item.id}`}
                          aria-label={t('list.placeButton', {
                            position: ordinal(item.rank.position),
                            total: item.rank.total,
                            score: item.rank.parts.total.toFixed(1),
                          })}
                          onClick={() => setOpened(opened === item.id ? null : item.id)}
                        >
                          <span className="place-ordinal">{ordinal(item.rank.position)}</span>
                          <span className="muted">{item.rank.parts.total.toFixed(1)}</span>
                          <ChevronDownIcon size={16} aria-hidden="true" className="place-chevron" />
                        </button>
                        {item.rank.pinned && (
                          <span className="pick-mark">
                            <PinIcon size={13} aria-hidden="true" />
                            {t('place.recommended')}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="muted">{notInApp(item)}</span>
                    )}
                  </span>
                  <span role="cell">
                    <StatusBadge status={item.status} />
                    {item.live && item.status !== 'published' && <span className="live-mark">{t('list.live')}</span>}
                  </span>
                  {rated && (
                    <span role="cell">
                      <Quality level={item.quality} />
                    </span>
                  )}
                  <span role="cell" className="muted record-when">
                    {changed(item)}
                  </span>
                </div>
                {opened === item.id && item.rank && (
                  <div className="records-parts" role="row" id={`parts-${item.id}`}>
                    <div role="cell">
                      <PartBars rank={item.rank} />
                    </div>
                  </div>
                )}
              </Fragment>
            ))}
          {!ranked &&
            shown.map((item) => (
              <a key={item.id} className="records-row" role="row" href={`#${recordPath(section, item.id)}`}>
                <span role="cell" className="record-name">
                  <span className="thumb" aria-hidden="true">
                    <Picture item={item} icon={icon} size={22} />
                  </span>
                  <span className="records-title">
                    {item.title || t('list.untitled')}
                    <span className="records-sub">{byLine(item)}</span>
                  </span>
                </span>
                <span role="cell">
                  <StatusBadge status={item.status} />
                  {item.live && item.status !== 'published' && <span className="live-mark">{t('list.live')}</span>}
                </span>
                {rated && (
                  <span role="cell">
                    <Quality level={item.quality} />
                  </span>
                )}
                <span role="cell" className="muted record-when">
                  {changed(item)}
                </span>
              </a>
            ))}
        </div>
      )}

      {shown.length > 0 && shape === 'cards' && (
        <ul className="record-cards" aria-label={t(`pages.${view.slug}.title`)}>
          {shown.map((item) => (
            <li key={item.id}>
              <a className="record-card" href={`#${recordPath(section, item.id)}`}>
                <span className="record-card-photo">
                  <Picture item={item} icon={icon} size={36} />
                  <span className="record-card-status">
                    <StatusBadge status={item.status} />
                  </span>
                </span>
                <span className="record-card-body">
                  <span className="record-card-name">{item.title || t('list.untitled')}</span>
                  <span className="records-sub">{byLine(item)}</span>
                  {item.live && item.status !== 'published' && <span className="live-mark">{t('list.live')}</span>}
                  {ranked && <span className="record-card-place">{placeWords(item)}</span>}
                  <span className="record-card-foot">
                    {rated ? <Quality level={item.quality} /> : <span />}
                    <span className="muted">{formatDateOnly(item.updated_at)}</span>
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
