// MARKETPLACE → Bookings (C2.3, Mohamad 2026-11-11; Q119–Q121; the canvas's D5 without payouts, which come with C4):
// this month's bookings and their money as booked (not paid: payments come with C3), every booking by days, status,
// provider and search (code, visitor, listing, provider), and one booking: the visitor (name and email, Q120), the
// money, its history, and cancelling it for Petra City with a reason (a full refund, both told, Q119). Owner only.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BOOKING_DAYS, BOOKING_REASON_MAX, formatJod } from '@petra-city/shared';
import type {
  AdminBookingRow,
  AdminBookingView,
  AdminBookingsView,
  BookingMonth,
  BookingStatus,
} from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import type { BookingFilters } from '../router.ts';
import { bookingsPath, recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, Notice, TextAreaField, fieldError, formatDate, formatDay } from '../ui.tsx';

const jod = (fils: number) => `${formatJod(fils)} JOD`;
/** The list's address, from the dashboard's own hash. */
const href = (filters: Partial<BookingFilters>) => `#${bookingsPath(filters)}`;
/** Whole hours left until a waiting booking expires (at least 0). */
const hoursLeft = (iso: string) => Math.max(0, Math.floor((Date.parse(iso) - Date.now()) / 3_600_000));

/** Where a booking stands, in words: who cancelled it and what comes back; a waiting one with the hours left. */
function useStatusWords() {
  const { t } = useTranslation();
  return (b: Pick<AdminBookingRow, 'status' | 'cancelled_by' | 'refund' | 'reply_by'>): string => {
    if (b.status === 'cancelled') {
      const who = t(`bookingsAdmin.cancelledBy.${b.cancelled_by ?? 'visitor'}`);
      return b.refund ? `${who} · ${t(`bookingsAdmin.refund.${b.refund}`)}` : who;
    }
    if (b.status === 'waiting' && b.reply_by) {
      return t('bookingsAdmin.waitingLeft', { count: hoursLeft(b.reply_by) });
    }
    return t(`bookingsAdmin.status.${b.status}`);
  };
}

/** The status filters, in the order a booking goes: waiting, confirmed, checked in; then the ones that ended. */
const STATUS_ORDER: readonly BookingStatus[] = [
  'paying',
  'waiting',
  'confirmed',
  'checked_in',
  'cancelled',
  'declined',
  'expired',
  'unpaid',
];

/** The badge's look: waiting in ember (it needs the provider), confirmed and checked in in sand, the rest quiet. */
const LOOK: Record<BookingStatus, string> = {
  paying: 'status-in_review',
  unpaid: 'status-out',
  waiting: 'status-in_review',
  confirmed: 'status-published',
  checked_in: 'status-published',
  declined: 'status-out',
  expired: 'status-out',
  cancelled: 'status-out',
};

function BookingBadge({
  booking,
}: {
  booking: Pick<AdminBookingRow, 'status' | 'cancelled_by' | 'refund' | 'reply_by'>;
}) {
  const words = useStatusWords();
  return <span className={`badge ${LOOK[booking.status]}`}>{words(booking)}</span>;
}

/** This month's bookings that stand, and their money as booked (Q121). */
function MonthFigures({ month }: { month: BookingMonth }) {
  const { t } = useTranslation();
  const [y = 0, m = 1] = month.month.split('-').map(Number);
  const name = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
  const figures = [
    { key: 'count', value: String(month.count) },
    { key: 'booked', value: jod(month.total_fils) },
    { key: 'ours', value: jod(month.commission_fils) },
    { key: 'providers', value: jod(month.provider_fils) },
  ];
  return (
    <section aria-labelledby="month-title" className="booking-month">
      <h2 id="month-title" className="card-title">
        {t('bookingsAdmin.month.title', { month: name })}
      </h2>
      <div className="figures">
        {figures.map((f) => (
          <div key={f.key} className={`figure${f.key === 'ours' ? ' ours' : ''}`}>
            <span className="figure-label">{t(`bookingsAdmin.month.${f.key}`)}</span>
            <span className="figure-value">{f.value}</span>
          </div>
        ))}
      </div>
      <p className="muted small">{t('bookingsAdmin.month.note')}</p>
    </section>
  );
}

export function BookingsList({ filters }: { filters: BookingFilters }) {
  const { t } = useTranslation();
  const [view, setView] = useState<AdminBookingsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState(filters.q);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    params.set('days', filters.days);
    if (filters.status) params.set('status', filters.status);
    if (filters.provider) params.set('provider', filters.provider);
    if (filters.q) params.set('q', filters.q);
    api<AdminBookingsView>(`/marketplace/bookings?${params.toString()}`).then(
      (res) => active && setView(res),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, [filters]);

  function find(event: FormEvent) {
    event.preventDefault();
    window.location.hash = bookingsPath({ ...filters, q: search.trim() });
  }

  // All: every booking but the ones never paid (Part 6), as the list shows them.
  const total = view
    ? Object.entries(view.counts).reduce((n, [status, c]) => (status === 'unpaid' ? n : n + c), 0)
    : 0;
  const providerName = filters.provider ? (view?.bookings[0]?.provider_name ?? null) : null;
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('bookingsAdmin.title')}</h1>
          <p className="lede">{t('bookingsAdmin.lede')}</p>
        </div>
      </div>
      {error !== null && <ErrorNotice error={error} />}
      {!view && error === null && <p className="muted">{t('app.loading')}</p>}
      {view && (
        <>
          <MonthFigures month={view.month} />

          <nav className="filters booking-filters" aria-label={t('bookingsAdmin.daysLabel')}>
            {BOOKING_DAYS.map((days) => (
              <a
                key={days}
                className="filter"
                href={href({ ...filters, days })}
                aria-current={filters.days === days ? 'true' : undefined}
              >
                {t(`bookingsAdmin.days.${days}`)}
              </a>
            ))}
          </nav>
          <nav className="filters booking-filters" aria-label={t('bookingsAdmin.statusLabel')}>
            <a
              className="filter"
              href={href({ ...filters, status: null })}
              aria-current={filters.status === null ? 'true' : undefined}
            >
              {t('bookingsAdmin.allStatuses')} <span className="filter-count">{total}</span>
            </a>
            {STATUS_ORDER.map((status) => (
              <a
                key={status}
                className="filter"
                href={href({ ...filters, status })}
                aria-current={filters.status === status ? 'true' : undefined}
              >
                {t(`bookingsAdmin.filter.${status}`)} <span className="filter-count">{view.counts[status]}</span>
              </a>
            ))}
          </nav>

          <div className="list-tools">
            <form role="search" onSubmit={find} className="booking-search">
              <label htmlFor="booking-search" className="visually-hidden">
                {t('bookingsAdmin.search')}
              </label>
              <input
                id="booking-search"
                className="search"
                type="search"
                value={search}
                placeholder={t('bookingsAdmin.search')}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button type="submit" className="ghost">
                {t('bookingsAdmin.find')}
              </button>
            </form>
            {filters.provider && (
              <p className="muted">
                {t('bookingsAdmin.oneProvider', { name: providerName ?? t('bookingsAdmin.thisProvider') })}{' '}
                <a href={href({ ...filters, provider: null })}>{t('bookingsAdmin.allProviders')}</a>
              </p>
            )}
          </div>

          {view.bookings.length === 0 ? (
            <section className="card empty">
              <p>
                {filters.q || filters.status || filters.days !== 'all' || filters.provider
                  ? t('bookingsAdmin.noMatch')
                  : t('bookingsAdmin.empty')}
              </p>
            </section>
          ) : (
            <div className="records bookings-table" role="table" aria-label={t('bookingsAdmin.title')}>
              <div className="records-head" role="row">
                <span role="columnheader">{t('bookingsAdmin.col.code')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.listing')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.when')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.guests')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.total')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.ours')}</span>
                <span role="columnheader">{t('bookingsAdmin.col.status')}</span>
              </div>
              {view.bookings.map((b) => (
                <a key={b.id} className="records-row" role="row" href={`#/bookings/${b.id}`}>
                  <span role="cell" className="booking-code">
                    {b.code}
                  </span>
                  <span role="cell">
                    <span className="records-title">{b.listing_name}</span>
                    <span className="records-sub">{b.provider_name ?? t('bookingsAdmin.providerGone')}</span>
                  </span>
                  <span role="cell">
                    {formatDay(b.day)} · {b.start_time}
                  </span>
                  {/* On a phone the column names are hidden: these cells say what they are. */}
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.guests')}: </span>
                    {b.guests}
                  </span>
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.total')}: </span>
                    {jod(b.total_fils)}
                  </span>
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.ours')}: </span>
                    {jod(b.commission_fils)}
                  </span>
                  <span role="cell">
                    <BookingBadge booking={b} />
                  </span>
                </a>
              ))}
            </div>
          )}
          {view.bookings.length >= 500 && <p className="muted small">{t('bookingsAdmin.first500')}</p>}
        </>
      )}
    </>
  );
}

export function BookingPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const [booking, setBooking] = useState<AdminBookingView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<AdminBookingView>(`/marketplace/bookings/${id}`).then(
      (b) => active && setBooking(b),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, [id]);

  async function cancel(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setBooking(await post<AdminBookingView>(`/marketplace/bookings/${id}/cancel`, { reason }));
      setCancelling(false);
      setReason('');
      setDone(t('bookingsAdmin.cancelDone'));
      marketplaceChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <a className="back" href="#/bookings">
      ← {t('bookingsAdmin.title')}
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
  if (!booking) return <p className="muted">{t('app.loading')}</p>;
  const b = booking;
  const section = sectionByType(b.listing_type);
  const canCancel = (b.status === 'waiting' || b.status === 'confirmed') && Date.parse(b.starts_at) > Date.now();
  const changed = error instanceof ApiError && error.code === 'not_allowed_now';

  return (
    <>
      {back}
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('bookingsAdmin.booking')}</p>
          <h1 className="booking-title">{b.code}</h1>
          <p>
            <BookingBadge booking={b} />
          </p>
        </div>
      </div>
      {done && <Notice kind="success">{done}</Notice>}

      <section className="card">
        <h2>{t('bookingsAdmin.details')}</h2>
        <dl className="facts">
          <dt>{t('bookingsAdmin.listing')}</dt>
          <dd>
            {b.listing_id && section ? (
              <a href={`#${recordPath(section, b.listing_id)}`}>{b.listing_name}</a>
            ) : (
              <>
                {b.listing_name} <span className="muted">· {t('bookingsAdmin.listingGone')}</span>
              </>
            )}
          </dd>
          <dt>{t('bookingsAdmin.provider')}</dt>
          <dd>
            {b.provider_id ? (
              <a href={`#/providers/${b.provider_id}`}>{b.provider_name}</a>
            ) : (
              t('bookingsAdmin.providerGone')
            )}
          </dd>
          <dt>{t('bookingsAdmin.visitor')}</dt>
          <dd>
            {b.visitor ?? t('bookingsAdmin.visitorGone')}
            {b.visitor_email && (
              <>
                {' · '}
                <a
                  href={`mailto:${b.visitor_email}?subject=${encodeURIComponent(t('bookingsAdmin.emailSubject', { code: b.code }))}`}
                >
                  {b.visitor_email}
                </a>
              </>
            )}
          </dd>
          <dt>{t('bookingsAdmin.when')}</dt>
          <dd>
            {formatDay(b.day)} · {b.start_time}
          </dd>
          <dt>{t('bookingsAdmin.guests')}</dt>
          <dd>{b.guests}</dd>
          {b.meeting_point && (
            <>
              <dt>{t('bookingsAdmin.meetingPoint')}</dt>
              <dd>{b.meeting_point}</dd>
            </>
          )}
          <dt>{t('bookingsAdmin.confirms')}</dt>
          <dd>{b.instant ? t('bookingsAdmin.instant') : t('bookingsAdmin.providerConfirms')}</dd>
        </dl>
      </section>

      <section className="card">
        <h2>{t('bookingsAdmin.money')}</h2>
        <dl className="facts">
          <dt>{t('bookingsAdmin.total')}</dt>
          <dd>{jod(b.total_fils)}</dd>
          <dt>{t('bookingsAdmin.ours')}</dt>
          <dd>{jod(b.commission_fils)}</dd>
          <dt>{t('bookingsAdmin.theirs')}</dt>
          <dd>{jod(b.provider_fils)}</dd>
          <dt>{t('bookingsAdmin.price')}</dt>
          <dd>
            {b.price_unit
              ? t('bookingsAdmin.pricePer', {
                  price: jod(b.price_fils),
                  unit: t(`options.price_unit.${b.price_unit}`, { defaultValue: b.price_unit }),
                })
              : jod(b.price_fils)}
          </dd>
        </dl>
        <p className="muted small">{t('bookingsAdmin.moneyNote')}</p>
      </section>

      <section className="card">
        <h2>{t('bookingsAdmin.history')}</h2>
        <dl className="facts">
          <dt>{t('bookingsAdmin.bookedOn')}</dt>
          <dd>{formatDate(b.created_at)}</dd>
          {b.status === 'waiting' && b.reply_by && (
            <>
              <dt>{t('bookingsAdmin.replyBy')}</dt>
              <dd>{formatDate(b.reply_by)}</dd>
            </>
          )}
          {b.confirmed_at && (
            <>
              <dt>{t('bookingsAdmin.confirmedOn')}</dt>
              <dd>{formatDate(b.confirmed_at)}</dd>
            </>
          )}
          {b.checked_in_at && (
            <>
              <dt>{t('bookingsAdmin.checkedInOn')}</dt>
              <dd>{formatDate(b.checked_in_at)}</dd>
            </>
          )}
          {b.ended_at && (
            <>
              <dt>{t(`bookingsAdmin.endedOn.${b.status}`, { defaultValue: t('bookingsAdmin.endedOn.cancelled') })}</dt>
              <dd>{formatDate(b.ended_at)}</dd>
            </>
          )}
          {b.cancel_reason && (
            <>
              <dt>{t('bookingsAdmin.reason')}</dt>
              <dd className="pre-line">{b.cancel_reason}</dd>
            </>
          )}
        </dl>
      </section>

      {canCancel && (
        <section className="card">
          <h2>{t('bookingsAdmin.cancelTitle')}</h2>
          <p className="muted">{t('bookingsAdmin.cancelText')}</p>
          {error !== null && (
            <ErrorNotice error={error}>{changed && <span>{t('bookingsAdmin.changed')}</span>}</ErrorNotice>
          )}
          {!cancelling ? (
            <div className="actions">
              <button type="button" className="ghost" onClick={() => setCancelling(true)}>
                {t('bookingsAdmin.cancel')}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void cancel(e)} className="reject-form">
              <TextAreaField
                id="reason"
                label={t('bookingsAdmin.reasonLabel')}
                hint={t('bookingsAdmin.reasonHint')}
                rows={3}
                maxLength={BOOKING_REASON_MAX}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                error={fieldError(error, 'reason')}
              />
              <div className="actions">
                <button type="submit" className="danger" disabled={busy || reason.trim() === ''}>
                  {busy ? t('app.loading') : t('bookingsAdmin.cancelConfirm')}
                </button>
                <button type="button" className="ghost" disabled={busy} onClick={() => setCancelling(false)}>
                  {t('bookingsAdmin.keep')}
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </>
  );
}
