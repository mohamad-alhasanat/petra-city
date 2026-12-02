// MARKETPLACE → Service Providers (Mohamad, 2026-11-07; step M1.2): the applications sent from the app, and Approve or
// Reject with a reason; on Tour Guides, Transportation and Accommodation, Approve waits for a checked licence document
// (Stage F6, Q206; LicenceDocuments.tsx). Owner only. A provider's page (E4,
// the redesign approved 2026-11-13): who they are and the decision at the top, then tabs: Overview (what waits, the
// application, their figures with Their 80% this month, Q137 B, and their next closed days), Listings (A4), Business
// profile (B3), Calendar (B2), Bookings (C2.3), Reviews (D3) and Activity (the change log about them).
import { Fragment, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRightIcon,
  BanknoteIcon,
  ClipboardCheckIcon,
  IdCardIcon,
  MailIcon,
  StarIcon,
  StoreIcon,
} from 'lucide-react';
import { PROVIDER_STATUSES, documentDaysLeft, formatJod } from '@petra-city/shared';
import type {
  ChangeLogEntry,
  DocumentsSummary,
  ProviderBookingStats,
  ProviderClosedDay,
  ProviderDetail,
  ProviderItem,
  ProviderListItem,
  ProviderOwned,
  ProviderReviewStats,
  ProviderStatus,
} from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import type { ProviderTab } from '../router.ts';
import { PROVIDER_TABS, bookingsPath, providerPath, recordPath, reviewsPath, sectionByType } from '../router.ts';
import { ActivityList } from './Activity.tsx';
import { DocumentsDue, LicenceDocuments } from './LicenceDocuments.tsx';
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

/** How many marked days the Overview shows; the Calendar tab has them all. */
const OVERVIEW_DAYS = 5;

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
    // C4.2 (Q265): of their own cancellations, after contact details were shared; and "Didn't show", apart.
    { key: 'cancelled_after_sharing', value: stats.cancelled_after_sharing ?? 0, sub: true },
    { key: 'no_shows', value: stats.no_shows ?? 0, sub: true },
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
                <dt className={'sub' in line && line.sub ? 'sub-fact' : undefined}>
                  {t(`providers.bookings.${line.key}`)}
                </dt>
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
            {(stats.cancelled_after_sharing ?? 0) > 0 && (
              <>
                {' · '}
                <a className="card-link" href={`#${bookingsPath({ provider: providerId, flag: 'shared_cancel' })}`}>
                  {t('providers.bookings.openShared')}
                </a>
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}

/** Their listings and offers (A4): where each stands and a listing's quality; each opens its record. */
function ProviderItems({ items, paused }: { items: ProviderDetail['items']; paused: boolean }) {
  const { t } = useTranslation();
  const row = (item: ProviderItem) => {
    const section = sectionByType(item.type);
    // A business whose 30 days are over (Stage F6): its live listings and offers are out of the app, not live.
    const out = paused && (item.state === 'live' || item.state === 'change_waiting');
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
          {out ? (
            <span className="badge status-out">
              {t(item.state === 'live' ? 'providers.items.state.outOfApp' : 'providers.items.state.outOfAppChange')}
            </span>
          ) : (
            <span className={`badge status-${STATE_LOOK[item.state]}`}>{t(`providers.items.state.${item.state}`)}</span>
          )}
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

/**
 * The list's Documents column (Stage F6): checked, waiting, not accepted or none, with the days left of a business's
 * 30 days, so the ones to look at stand out.
 */
function DocumentsCell({ summary }: { summary: DocumentsSummary }) {
  const { t } = useTranslation();
  const days = summary.due_at ? documentDaysLeft(new Date(summary.due_at), new Date()) : null;
  if (summary.checked > 0) return <span className="badge status-published">{t('documents.cell.checked')}</span>;
  if (summary.waiting === 0 && !summary.required && summary.refused === 0) return <span className="muted">—</span>;
  // With a document waiting too, the listings out of the app or the days left still show.
  const sub = summary.paused
    ? t('documents.cell.paused')
    : days !== null
      ? t('documents.cell.days', { count: days })
      : null;
  return (
    <span className="documents-cell">
      {summary.waiting > 0 ? (
        <span className="badge status-in_review">{t('documents.cell.waiting', { count: summary.waiting })}</span>
      ) : (
        <span className={summary.paused || days !== null ? 'badge status-out' : 'badge status-draft'}>
          {summary.refused > 0 ? t('documents.cell.refused') : t('documents.cell.none')}
        </span>
      )}
      {sub && <span className="records-sub">{sub}</span>}
    </span>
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
            <span role="columnheader">{t('documents.column')}</span>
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
              <span role="cell">
                <DocumentsCell summary={item.documents} />
              </span>
            </a>
          ))}
        </div>
      )}
    </>
  );
}

/** "Thu 12 Nov", for a marked day (the year when it is not this one). */
function dayLabel(day: string): string {
  const date = new Date(`${day}T12:00:00Z`);
  const thisYear = new Date().getUTCFullYear() === date.getUTCFullYear();
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(thisYear ? {} : { year: 'numeric' }),
    timeZone: 'UTC',
  });
}

/** "SE" for "Sample Experiences": the business's mark when it has no logo in the app. */
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

/** Their marked days (B2): the day, sold out or not operating, and the listing (each opens its record). */
function ClosedDays({ days }: { days: readonly ProviderClosedDay[] }) {
  const { t } = useTranslation();
  return (
    <ul className="closed-days">
      {days.map((d) => {
        const section = sectionByType(d.type);
        return (
          <li key={`${d.day}:${d.type}:${d.listing_id}`}>
            <span className="closed-day">{dayLabel(d.day)}</span>
            <span className={`badge day-${d.status}`}>{t(`edit.calendar.${d.status}`)}</span>
            <span className="closed-listing">
              {section ? (
                <a href={`#${recordPath(section, d.listing_id)}`}>{d.listing_name || t('list.untitled')}</a>
              ) : (
                d.listing_name
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Overview: what waits, their licence documents (Stage F6), the application, their figures this month and their next
 * closed days.
 */
function Overview({ provider, onChanged }: { provider: ProviderDetail; onChanged: (p: ProviderDetail) => void }) {
  const { t } = useTranslation();
  const approved = provider.status === 'approved';
  const all = [...provider.items.listings, ...provider.items.offers];
  const published = all.filter((i) => i.state === 'live' || i.state === 'change_waiting').length;
  // A business whose 30 days are over (Stage F6) has nothing in the app until a document is checked.
  const paused = provider.documents.paused;
  const live = paused ? 0 : published;
  const inReview = all.filter((i) => i.state === 'waiting' || i.state === 'change_waiting').length;
  const profileWaiting = provider.profile?.state === 'waiting' || provider.profile?.state === 'change_waiting';
  const next = provider.closed_days.slice(0, OVERVIEW_DAYS);
  const { reviews, bookings } = provider;
  return (
    <div className="provider-overview">
      <div className="provider-main">
        {profileWaiting && (
          <section className="card waiting-card" aria-labelledby="profile-waiting-title">
            <span className="tile-icon" aria-hidden="true">
              <IdCardIcon size={20} />
            </span>
            <div className="waiting-text">
              <p className="eyebrow">{t('providers.overview.waiting')}</p>
              <h2 id="profile-waiting-title">{t('providers.overview.profileTitle')}</h2>
              <p className="muted">{t('providers.overview.profileText')}</p>
            </div>
            <a className="primary button-link" href={`#${providerPath(provider.id, 'profile')}`}>
              {t('providers.overview.profileOpen')}
            </a>
          </section>
        )}

        <LicenceDocuments provider={provider} onChanged={onChanged} />

        <section className="card" aria-labelledby="application-title">
          <h2 id="application-title">{t('providers.overview.application')}</h2>
          <dl className="facts">
            <dt>{t('field.category')}</dt>
            <dd>{t(`options.provider_category.${provider.category}`)}</dd>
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
            <dt>{t('providers.applicant')}</dt>
            <dd>
              {provider.account_name}
              <span className="muted">
                {' · '}
                {t('providers.overview.since', { date: formatDate(provider.account_created_at) })}
              </span>
            </dd>
            <dt>{t('providers.overview.contact')}</dt>
            <dd className="contact-links">
              <a href={`tel:${provider.phone.replace(/[^\d+]/g, '')}`}>{provider.phone}</a>
              {provider.whatsapp ? (
                <a href={`https://wa.me/${waDigits(provider.whatsapp)}`} target="_blank" rel="noopener noreferrer">
                  {t('field.whatsapp')} {provider.whatsapp}
                </a>
              ) : (
                <span className="muted">{t('providers.noWhatsapp')}</span>
              )}
              <a href={`mailto:${provider.account_email}`}>{provider.account_email}</a>
            </dd>
          </dl>
        </section>
      </div>

      {approved && (
        <div className="provider-side">
          <div className="figure-grid provider-figures">
            <div className="figure">
              <p className="figure-label">
                <StoreIcon size={16} aria-hidden="true" />
                {t('providers.figures.live')}
              </p>
              <p className="figure-value">{live}</p>
              <p className="figure-sub">
                {paused ? t('providers.figures.livePaused', { count: published }) : t('providers.figures.liveSub')}
              </p>
            </div>
            <div className="figure">
              <p className="figure-label">
                <ClipboardCheckIcon size={16} aria-hidden="true" />
                {t('providers.figures.review')}
              </p>
              <p className="figure-value">{inReview}</p>
              <p className="figure-sub">{t('providers.figures.reviewSub')}</p>
            </div>
            <div className="figure">
              <p className="figure-label">
                <StarIcon size={16} aria-hidden="true" />
                {t('providers.figures.rating')}
              </p>
              <p className="figure-value">
                {reviews.count > 0 ? <span className="accent">{reviews.average.toFixed(1)}</span> : '—'}
              </p>
              <p className="figure-sub">
                {reviews.count > 0
                  ? t('providers.figures.ratingSub', { count: reviews.count })
                  : t('providers.figures.noRating')}
              </p>
            </div>
            <div className="figure ours">
              <p className="figure-label">
                <BanknoteIcon size={16} aria-hidden="true" />
                {t('providers.figures.theirs')}
              </p>
              <p className="figure-value">
                <span className="accent">{formatJod(bookings.month.provider_fils)}</span>
                <span className="figure-unit">{t('home.month.currency')}</span>
              </p>
              <p className="figure-sub">{t('providers.figures.theirsSub', { count: bookings.month.count })}</p>
            </div>
          </div>

          <section className="card" aria-labelledby="closed-title">
            <div className="section-head">
              <h2 id="closed-title">{t('providers.closed.next')}</h2>
              {provider.closed_days.length > 0 && (
                <a className="card-link" href={`#${providerPath(provider.id, 'calendar')}`}>
                  {t('providers.closed.all')}
                  <ArrowRightIcon size={16} aria-hidden="true" />
                </a>
              )}
            </div>
            {next.length === 0 ? <p className="muted">{t('providers.closed.none')}</p> : <ClosedDays days={next} />}
            <p className="hint">{t('providers.closed.hint')}</p>
          </section>
        </div>
      )}
    </div>
  );
}

/** Activity: the change log's lines about this provider, their listings and offers, and their bookings. */
function ProviderActivity({ providerId }: { providerId: string }) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<ChangeLogEntry[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    api<{ entries: ChangeLogEntry[] }>(`/audit?provider=${providerId}`).then(
      (res) => active && setEntries(res.entries),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [providerId]);
  return (
    <section className="card" aria-labelledby="activity-title">
      <h2 id="activity-title">{t('providers.activity.title')}</h2>
      <p className="hint">{t('providers.activity.hint')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {!entries && error === null && <p className="muted">{t('app.loading')}</p>}
      {entries?.length === 0 && <p className="muted">{t('providers.activity.none')}</p>}
      {entries && entries.length > 0 && <ActivityList entries={entries} />}
    </section>
  );
}

export function ProviderPage({ id, tab }: { id: string; tab: ProviderTab }) {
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

  if (loadError !== null) return <ErrorNotice error={loadError} />;
  if (!provider) {
    return (
      <div aria-busy="true" aria-label={t('app.loading')}>
        <div className="provider-head skeleton" />
      </div>
    );
  }

  const approved = provider.status === 'approved';
  // Tour Guides, Transportation and Accommodation: Approve waits for one checked licence document (Q206).
  const documentsMissing = provider.documents.required && provider.documents.checked === 0;
  const conflict = error instanceof ApiError && error.code === 'revision_conflict';
  // What withdrawing the approval would delete with it (Q90): said before the button, never after only.
  const toDelete = approved ? whatOf(provider.owned) : null;
  const logo = provider.profile?.live?.logo_media_id ?? null;
  const profileWaiting = provider.profile?.state === 'waiting' || provider.profile?.state === 'change_waiting';
  const itemCount = provider.items.listings.length + provider.items.offers.length;
  // An application (waiting or rejected) has no listings, calendar, bookings or reviews yet.
  const tabs: readonly ProviderTab[] = approved ? PROVIDER_TABS : ['overview', 'activity'];
  const shown: ProviderTab = tabs.includes(tab) ? tab : 'overview';
  const counts: Partial<Record<ProviderTab, { count: number; waiting?: boolean }>> = {
    listings: { count: itemCount },
    profile: profileWaiting ? { count: 1, waiting: true } : undefined,
    calendar: provider.closed_days.length > 0 ? { count: provider.closed_days.length } : undefined,
    bookings: { count: provider.bookings.total },
    reviews: { count: provider.reviews.count, waiting: provider.reviews.reported > 0 },
  };
  const decided = provider.reviewed_at
    ? t(`providers.head.${provider.status}`, { date: formatDate(provider.reviewed_at) })
    : t('providers.head.pending', { date: formatDate(provider.submitted_at) });

  return (
    <>
      <section className="provider-head">
        <div className="provider-who">
          <span className="provider-mark" aria-hidden="true">
            {logo ? <img src={`/api/media/${logo}/file`} alt="" /> : initialsOf(provider.business_name)}
          </span>
          <div className="provider-name">
            <h1>{provider.business_name}</h1>
            <div className="provider-meta">
              <span className="pill">{t(`options.provider_category.${provider.category}`)}</span>
              <ProviderBadge status={provider.status} />
              <span className="muted">
                {decided}
                {provider.reviewed_at &&
                  provider.reviewed_by_name &&
                  ` · ${t('providers.head.by', { name: provider.reviewed_by_name })}`}
              </span>
            </div>
          </div>
        </div>
        <div className="provider-actions">
          <a className="ghost button-link" href={`mailto:${provider.account_email}`}>
            <MailIcon size={18} aria-hidden="true" />
            {t('providers.head.email')}
          </a>
          {!approved && (
            <button
              type="button"
              className="primary"
              disabled={busy || documentsMissing}
              aria-describedby={documentsMissing ? 'approve-waits' : undefined}
              onClick={() => void decide('approve')}
            >
              {t('providers.approve')}
            </button>
          )}
          {!rejecting && provider.status !== 'rejected' && (
            <button type="button" className="ghost" disabled={busy} onClick={() => setRejecting(true)}>
              {approved ? t('providers.withdraw') : t('providers.reject')}
            </button>
          )}
        </div>
      </section>

      {!approved && documentsMissing && (
        <p id="approve-waits" className="provider-reason">
          {t('documents.approveWaits')}
        </p>
      )}
      <DocumentsDue provider={provider} />
      {provider.status === 'rejected' && provider.review_note && (
        <p className="provider-reason">{t('providers.reason', { note: provider.review_note })}</p>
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
      {rejecting && (
        <section className="card">
          <form onSubmit={(e) => void decide('reject', e)} className="reject-form">
            {approved && (
              <Notice kind="warning">
                {toDelete ? t('providers.withdrawWarning', { what: toDelete }) : t('providers.withdrawNothing')}
              </Notice>
            )}
            <TextAreaField
              id="note"
              label={t('providers.reasonLabel')}
              hint={approved ? t('providers.withdrawHint') : t('providers.reasonHint')}
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              error={fieldError(error, 'note')}
            />
            <div className="actions">
              <button type="submit" className={toDelete ? 'danger' : 'primary'} disabled={busy || note.trim() === ''}>
                {!approved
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
        </section>
      )}

      <nav className="page-tabs" aria-label={t('providers.tabs.label')}>
        {tabs.map((key) => {
          const count = counts[key];
          return (
            <a key={key} href={`#${providerPath(provider.id, key)}`} aria-current={key === shown ? 'page' : undefined}>
              {t(`providers.tabs.${key}`)}
              {count && <span className={`tab-count${count.waiting ? ' waiting' : ''}`}>{count.count}</span>}
            </a>
          );
        })}
      </nav>

      <div className="provider-panel">
        {shown === 'overview' && <Overview provider={provider} onChanged={setProvider} />}
        {shown === 'listings' && <ProviderItems items={provider.items} paused={provider.documents.paused} />}
        {shown === 'profile' &&
          (provider.profile ? (
            <ProfileCard providerId={provider.id} profile={provider.profile} onChanged={setProvider} />
          ) : (
            <section className="card">
              <h2>{t('providers.profile.title')}</h2>
              <p className="muted">{t('providers.profile.explain.none')}</p>
            </section>
          ))}
        {shown === 'calendar' && (
          <section className="card" aria-labelledby="calendar-title">
            <h2 id="calendar-title">{t('providers.closed.title')}</h2>
            <p className="hint">{t('providers.closed.hintAll')}</p>
            {provider.closed_days.length === 0 ? (
              <p className="muted">{t('providers.closed.none')}</p>
            ) : (
              <ClosedDays days={provider.closed_days} />
            )}
          </section>
        )}
        {shown === 'bookings' && <ProviderBookings providerId={provider.id} stats={provider.bookings} />}
        {shown === 'reviews' && <ProviderReviews providerId={provider.id} stats={provider.reviews} />}
        {shown === 'activity' && <ProviderActivity providerId={provider.id} />}
      </div>
    </>
  );
}
