// Home (E2, from the redesign Mohamad approved on 2026-11-13): the greeting with the date and what needs you; Needs you
// as cards, each with how long the oldest has waited and one button; the Marketplace this month (Q134 A: the
// providers' listings live); recent activity from the change log; the app's content and the system; the app's nine
// categories with their own icons and counts. Needs you and the month are the owner's; an editor sees the rest.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowRightIcon,
  BanknoteIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  CheckIcon,
  ClipboardCheckIcon,
  IdCardIcon,
  ListChecksIcon,
  MessageSquareWarningIcon,
  ServerIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserCheckIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react';
import { PETRA_TIME_ZONE, can, dayPart, formatJod, petraDaysBetween } from '@petra-city/shared';
import type {
  AdminReviewsView,
  BookingsSummary,
  ChangeLogEntry,
  ContentStatus,
  ContentSummary,
  DocumentsWaiting,
  ListingsToReviewView,
  MoneySummaryView,
  OptionSuggestionView,
  ProviderListItem,
  ProviderStatus,
  ReviewsSummary,
  User,
} from '@petra-city/shared';
import { api } from '../api.ts';
import type { Page } from '../router.ts';
import { PAGES, bookingsPath, listPath, providerPath } from '../router.ts';
import { Glyph } from '../shell/icons.tsx';
import { PAGE_ICONS } from '../shell/menu.ts';
import { ErrorNotice } from '../ui.tsx';
import { ActivityList } from './Activity.tsx';
import { PackCard } from './PackCard.tsx';
import { StorageMeter, useStorage } from './Storage.tsx';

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

/** A screen's data: loading, loaded, or the error. */
type Load<T> = { readonly data: T | null; readonly error: unknown };

function useLoad<T>(load: () => Promise<T>, enabled = true): Load<T> {
  const [state, setState] = useState<Load<T>>({ data: null, error: null });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load().then(
      (data) => active && setState({ data, error: null }),
      (error: unknown) => active && setState({ data: null, error }),
    );
    return () => {
      active = false;
    };
  }, [enabled, load]);
  return state;
}

/** What waits for the owner, and the month, from the Marketplace's own lists. */
interface Marketplace {
  readonly listings: { readonly count: number; readonly oldest: string | null };
  readonly applications: { readonly count: number; readonly oldest: string | null };
  /** One waiting: its business, whose page opens on the profile (E4). */
  readonly profiles: { readonly count: number; readonly name: string | null; readonly id: string | null };
  readonly reviews: { readonly count: number; readonly oldest: string | null };
  /** Licence documents waiting to be checked (Stage F6), and the business whose waits longest. */
  readonly documents: DocumentsWaiting;
  /** Providers' own options waiting in Choice lists (Part 4). */
  readonly options: { readonly count: number; readonly oldest: string | null };
  /** Bookings a provider has not answered after 20 hours. */
  readonly slow: number;
  /** Money (C4.2): refunds to send, chargebacks to answer and providers to pay; null from an older server. */
  readonly money: MoneySummaryView | null;
  readonly providersLive: number;
  readonly listingsLive: number;
  readonly month: BookingsSummary['month'] | null;
}

const earliest = (times: readonly (string | null)[]): string | null =>
  times.filter((t): t is string => t !== null).sort()[0] ?? null;

async function loadMarketplace(): Promise<Marketplace> {
  const [queue, pending, bookings, reviews, suggested, money] = await Promise.all([
    api<ListingsToReviewView>('/marketplace/listings'),
    api<{
      items: ProviderListItem[];
      counts: Record<ProviderStatus, number>;
      profiles?: number;
      documents_waiting?: DocumentsWaiting;
    }>('/providers?status=pending'),
    api<BookingsSummary>('/marketplace/bookings/summary'),
    api<ReviewsSummary>('/marketplace/reviews/summary'),
    // Providers' own options (Part 4): without them (an older server), the rest still shows.
    api<{ suggestions: OptionSuggestionView[] }>('/options/suggestions').catch(() => ({ suggestions: [] })),
    // Money (C4.2): the same.
    api<MoneySummaryView>('/marketplace/money/summary').catch(() => null),
  ]);
  const profiles = pending.profiles ?? 0;
  const [reported, approved] = await Promise.all([
    reviews.reported > 0 ? api<AdminReviewsView>('/marketplace/reviews') : Promise.resolve(null),
    // One business profile waiting: its business is named on the card.
    profiles === 1 ? api<{ items: ProviderListItem[] }>('/providers?status=approved') : Promise.resolve(null),
  ]);
  const waiting = approved?.items.find((p) => p.profile_waiting);
  return {
    listings: { count: queue.items.length, oldest: earliest(queue.items.map((i) => i.sent_at)) },
    applications: { count: pending.items.length, oldest: earliest(pending.items.map((i) => i.submitted_at)) },
    profiles: { count: profiles, name: waiting?.business_name ?? null, id: waiting?.id ?? null },
    // Licence documents waiting to be checked (Stage F6): an older server sends none.
    documents: pending.documents_waiting ?? { count: 0, provider_id: null, business_name: null, oldest: null },
    reviews: { count: reviews.reported, oldest: earliest(reported?.reviews.map((r) => r.reported_at) ?? []) },
    options: {
      count: suggested.suggestions.length,
      oldest: earliest(suggested.suggestions.map((s) => s.created_at)),
    },
    slow: bookings.slow,
    money,
    providersLive: pending.counts.approved ?? 0,
    listingsLive: queue.live,
    month: bookings.month ?? null,
  };
}

const loadSummary = () => api<ContentSummary>('/content/summary');
const loadActivity = () => api<{ entries: ChangeLogEntry[] }>('/audit');

/** Whole days since a moment, by the calendar in Petra. */
const daysSince = (at: string) => petraDaysBetween(new Date(at), new Date());

export function Home({ user }: { user: User }) {
  const { t } = useTranslation();
  const owner = can(user.role, 'providers.review');
  const market = useLoad(loadMarketplace, owner);
  const summary = useLoad(loadSummary);
  const now = new Date();
  const firstName = user.name.trim().split(/\s+/)[0] ?? '';
  const date = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PETRA_TIME_ZONE,
  });

  const when = (at: string) => {
    const days = daysSince(at);
    return days <= 0
      ? t('home.when.today')
      : days === 1
        ? t('home.when.yesterday')
        : t('home.when.days', { count: days });
  };

  let lede: string | null = null;
  if (owner && market.data) {
    const m = market.data;
    const total =
      m.listings.count +
      m.applications.count +
      m.profiles.count +
      m.documents.count +
      m.reviews.count +
      m.options.count +
      m.slow +
      (m.money?.todo ?? 0);
    const oldest = earliest([
      m.listings.oldest,
      m.applications.oldest,
      m.documents.oldest,
      m.reviews.oldest,
      m.options.oldest,
    ]);
    const days = oldest ? daysSince(oldest) : 0;
    lede =
      total === 0
        ? t('home.nothing')
        : [
            t('home.needCount', { count: total }),
            days === 1 ? t('home.waited.yesterday') : days > 1 ? t('home.waited.days', { count: days }) : '',
          ]
            .filter(Boolean)
            .join(' ');
  } else if (!owner && summary.data) {
    const inReview = Object.values(summary.data.types).reduce((n, counts) => n + (counts.in_review ?? 0), 0);
    lede = t('home.waitingEditor', { count: inReview });
  }

  return (
    <div className="home">
      <section className="home-greeting">
        <p className="eyebrow">{date}</p>
        <h1>{t(`home.greeting.${dayPart(now)}`, { name: firstName })}</h1>
        {lede && <p className="lede">{lede}</p>}
      </section>

      {owner && <NeedsYou market={market} when={when} />}
      {owner && <MonthFigures market={market} />}

      <div className="home-columns">
        <RecentActivity />
        <div className="home-side">
          <PackCard user={user} />
          <SystemCard />
        </div>
      </div>

      <AtAGlance summary={summary} />
    </div>
  );
}

interface NeedCardProps {
  readonly icon: LucideIcon;
  readonly attention?: boolean;
  readonly count: number;
  readonly title: string;
  readonly meta: string | null;
  readonly href: string;
  readonly action: string;
  readonly primary: boolean;
}

function NeedCard({ icon: Icon, attention = false, count, title, meta, href, action, primary }: NeedCardProps) {
  const { t } = useTranslation();
  const zero = count === 0;
  return (
    <article className={zero ? 'need-card zero' : 'need-card'}>
      <span className={attention && !zero ? 'tile-icon attention' : 'tile-icon'} aria-hidden="true">
        <Icon size={22} />
      </span>
      <div className="need-body">
        <p className="need-count">{count}</p>
        <h3>{title}</h3>
        {meta && <p className="need-meta">{meta}</p>}
      </div>
      {zero ? (
        <p className="need-none">
          <CheckIcon size={16} aria-hidden="true" />
          {t('home.cards.nothingWaiting')}
        </p>
      ) : (
        <a className={primary ? 'primary button-link need-action' : 'ghost button-link need-action'} href={href}>
          {action}
          {primary && <ArrowRightIcon size={16} aria-hidden="true" />}
        </a>
      )}
    </article>
  );
}

/** What Money's card says waits: refunds to send, chargebacks, payouts due (C4.2). */
function moneyMeta(t: TFunction, money: MoneySummaryView): string | null {
  const refunds = money.refunds_due.bookings;
  const payouts = money.todo - refunds - money.chargebacks;
  const parts = [
    refunds > 0 ? t('home.moneyRefunds', { count: refunds }) : null,
    money.chargebacks > 0 ? t('home.moneyChargebacks', { count: money.chargebacks }) : null,
    payouts > 0
      ? t(money.next_payout.payout_day < money.today ? 'home.moneyPayoutsLate' : 'home.moneyPayouts', {
          count: payouts,
          date: moneyDay(money.next_payout.payout_day),
        })
      : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** "Tue 22 Dec" for a day. */
const moneyDay = (day: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${day}T12:00:00Z`),
  );

function NeedsYou({ market, when }: { market: Load<Marketplace>; when: (at: string) => string }) {
  const { t } = useTranslation();
  const m = market.data;
  const cards: Omit<NeedCardProps, 'primary'>[] = m
    ? [
        {
          icon: ClipboardCheckIcon,
          count: m.listings.count,
          title: t('home.cards.listings'),
          meta: m.listings.oldest ? t('home.sent', { count: m.listings.count, when: when(m.listings.oldest) }) : null,
          href: '#/listings',
          action: t('home.cards.review'),
        },
        {
          icon: UserCheckIcon,
          count: m.applications.count,
          title: t('home.cards.applications'),
          meta: m.applications.oldest
            ? t('home.sent', { count: m.applications.count, when: when(m.applications.oldest) })
            : null,
          href: '#/providers?status=pending',
          action: t('home.cards.open'),
        },
        {
          icon: IdCardIcon,
          count: m.profiles.count,
          title: t('home.cards.profiles'),
          meta: m.profiles.name,
          href: m.profiles.id ? `#${providerPath(m.profiles.id, 'profile')}` : '#/providers?status=approved',
          action: t('home.cards.open'),
        },
        {
          icon: ShieldCheckIcon,
          count: m.documents.count,
          title: t('home.cards.documents'),
          meta: m.documents.business_name
            ? m.documents.count > 1
              ? t('home.documentsFrom', { name: m.documents.business_name })
              : m.documents.business_name
            : null,
          href: m.documents.provider_id ? `#${providerPath(m.documents.provider_id)}` : '#/providers?status=pending',
          action: t('home.cards.open'),
        },
        {
          icon: MessageSquareWarningIcon,
          attention: true,
          count: m.reviews.count,
          title: t('home.cards.reviews'),
          meta: m.reviews.oldest ? t('home.reported', { count: m.reviews.count, when: when(m.reviews.oldest) }) : null,
          href: '#/reviews',
          action: t('home.cards.decide'),
        },
        {
          icon: ListChecksIcon,
          count: m.options.count,
          title: t('home.cards.options'),
          meta: m.options.oldest ? t('home.suggested', { count: m.options.count, when: when(m.options.oldest) }) : null,
          href: '#/options?list=suggested',
          action: t('home.cards.review'),
        },
        {
          icon: WalletIcon,
          attention: (m.money?.refunds_due.bookings ?? 0) + (m.money?.chargebacks ?? 0) > 0,
          count: m.money?.todo ?? 0,
          title: t('home.cards.money'),
          meta: m.money ? moneyMeta(t, m.money) : null,
          href: '#/money',
          action: t('home.cards.open'),
        },
        {
          icon: CalendarClockIcon,
          count: m.slow,
          title: t('home.cards.bookings'),
          meta: t('home.cards.bookingsRule'),
          href: `#${bookingsPath({ status: 'waiting' })}`,
          action: t('home.cards.open'),
        },
      ]
    : [];
  // The one primary action of the screen: the first card where something waits.
  const first = cards.findIndex((c) => c.count > 0);
  return (
    <section className="home-section" aria-labelledby="needs-title">
      <h2 id="needs-title" className="section-title">
        {t('home.needsTitle')}
      </h2>
      {market.error !== null && <ErrorNotice error={market.error} />}
      {!m && market.error === null && (
        <div className="need-grid" aria-busy="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
            <div key={i} className="need-card skeleton" />
          ))}
        </div>
      )}
      {m && (
        <div className="need-grid">
          {cards.map((card, index) => (
            <NeedCard key={card.title} {...card} primary={index === first} />
          ))}
        </div>
      )}
    </section>
  );
}

function Figure({
  icon: Icon,
  label,
  value,
  unit,
  sub,
  accent = false,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  unit?: string;
  sub: string;
  accent?: boolean;
}) {
  return (
    <div className="figure">
      <p className="figure-label">
        <Icon size={16} aria-hidden="true" />
        {label}
      </p>
      <p className="figure-value">
        <span className={accent ? 'accent' : undefined}>{value}</span>
        {unit && <span className="figure-unit">{unit}</span>}
      </p>
      <p className="figure-sub">{sub}</p>
    </div>
  );
}

function MonthFigures({ market }: { market: Load<Marketplace> }) {
  const { t } = useTranslation();
  const m = market.data;
  if (!m) return null;
  return (
    <section className="home-section" aria-labelledby="month-title">
      <div className="section-head">
        <h2 id="month-title" className="section-title">
          {t('home.month.title')}
        </h2>
        <a className="card-link" href={`#${bookingsPath({ days: 'month' })}`}>
          {t('home.month.open')}
          <ArrowRightIcon size={16} aria-hidden="true" />
        </a>
      </div>
      <div className="figure-grid">
        <Figure
          icon={UsersIcon}
          label={t('home.month.providers')}
          value={m.providersLive}
          sub={t('home.month.providersSub')}
        />
        <Figure
          icon={StoreIcon}
          label={t('home.month.listings')}
          value={m.listingsLive}
          sub={t('home.month.listingsSub')}
        />
        <Figure
          icon={CalendarCheckIcon}
          label={t('home.month.bookings')}
          value={m.month?.count ?? 0}
          sub={t('home.month.bookingsSub')}
        />
        <Figure
          icon={BanknoteIcon}
          label={t('home.month.ours')}
          value={formatJod(m.month?.commission_fils ?? 0)}
          unit={t('home.month.currency')}
          sub={t('home.month.oursSub')}
          accent
        />
      </div>
    </section>
  );
}

function RecentActivity() {
  const { t } = useTranslation();
  const activity = useLoad(loadActivity);
  const entries = activity.data?.entries.slice(0, 5) ?? null;
  return (
    <section className="card home-card" aria-labelledby="activity-title">
      <div className="section-head">
        <h2 id="activity-title">{t('home.activity.title')}</h2>
        <a className="card-link" href="#/changes">
          {t('home.activity.all')}
          <ArrowRightIcon size={16} aria-hidden="true" />
        </a>
      </div>
      {activity.error !== null && <ErrorNotice error={activity.error} />}
      {!entries && activity.error === null && <p className="muted">{t('app.loading')}</p>}
      {entries?.length === 0 && <p className="muted">{t('home.activity.empty')}</p>}
      {entries && entries.length > 0 && <ActivityList entries={entries} />}
    </section>
  );
}

type Health =
  | { readonly state: 'loading' }
  | {
      readonly state: 'ok';
      readonly database: string;
      readonly schema: string;
      readonly mail: string;
      readonly version: string;
    }
  | { readonly state: 'error'; readonly message: string };

function useHealth(): Health {
  const { t } = useTranslation();
  const [health, setHealth] = useState<Health>({ state: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as { database?: string; schema?: string; mail?: string; version?: string };
        setHealth({
          state: 'ok',
          database: body.database ?? 'unknown',
          schema: body.schema ?? 'unknown',
          mail: body.mail ?? 'unknown',
          version: body.version ?? 'unknown',
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setHealth({ state: 'error', message: error instanceof Error ? error.message : t('errors.network') });
        }
      });
    return () => controller.abort();
  }, [t]);
  return health;
}

/** The hosting's disk and whether the server, the database and mail answer (the details on Settings → Storage). */
function SystemCard() {
  const { t } = useTranslation();
  const storage = useStorage();
  const health = useHealth();
  const fine = health.state === 'ok' && health.database === 'ok' && health.schema === 'ok' && health.mail === 'ok';
  return (
    <section className="card home-card" aria-labelledby="system-title">
      <div className="card-head">
        <span className="tile-icon" aria-hidden="true">
          <ServerIcon size={20} />
        </span>
        <h2 id="system-title">{t('home.system')}</h2>
      </div>
      {storage.error !== null && <ErrorNotice error={storage.error} />}
      {!storage.status && storage.error === null && <p className="muted">{t('app.loading')}</p>}
      {storage.status && <StorageMeter status={storage.status} />}
      <p className="system-line" aria-live="polite">
        {health.state === 'loading' && <span className="muted">{t('home.checking')}</span>}
        {fine && (
          <>
            <CheckIcon size={16} aria-hidden="true" />
            {t('home.systemOk')}
          </>
        )}
        {health.state === 'ok' && !fine && (
          <>
            <span className="badge attention">{t('home.attention')}</span>
            {t('home.statusLine', { database: health.database, schema: health.schema, mail: health.mail })}
          </>
        )}
        {health.state === 'error' && (
          <>
            <span className="badge attention">{t('home.offline')}</span>
            {health.message}
          </>
        )}
      </p>
      <a className="card-link" href="#/storage">
        {t('storage.details')}
      </a>
    </section>
  );
}

function AtAGlance({ summary }: { summary: Load<ContentSummary> }) {
  const { t } = useTranslation();
  return (
    <section className="home-section" aria-labelledby="glance-title">
      <div className="section-head">
        <h2 id="glance-title" className="section-title">
          {t('home.glance.title')}
        </h2>
        <span className="muted small">{t('home.glance.sub')}</span>
      </div>
      {summary.error !== null && <ErrorNotice error={summary.error} />}
      {!summary.data && summary.error === null && <p className="muted">{t('app.loading')}</p>}
      {summary.data && (
        <div className="glance-grid">
          {PAGES.filter((page) => page.group === 'categories').map((page) => {
            const published = countOf(summary.data as ContentSummary, page, 'published');
            const review = countOf(summary.data as ContentSummary, page, 'in_review');
            return (
              <a key={page.slug} className="glance-tile" href={`#${listPath(page)}`}>
                <span className="tile-icon" aria-hidden="true">
                  <Glyph name={PAGE_ICONS[page.slug] ?? 'compass'} />
                </span>
                <span className="glance-text">
                  <span className="glance-name">{t(`pages.${page.slug}.title`)}</span>
                  <span className="glance-sub">{t('home.glance.published', { count: published })}</span>
                </span>
                {review > 0 && <span className="pill-badge">{t('home.glance.inReview', { count: review })}</span>}
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}
