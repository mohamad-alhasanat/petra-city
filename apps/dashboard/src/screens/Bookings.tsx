// MARKETPLACE → Bookings (C2.3, Mohamad 2026-11-11; Q119–Q121; the canvas's D5 without payouts, which come with C4):
// this month's bookings and their money as booked (not paid: payments come with C3), every booking by days, status,
// provider and search (code, visitor, listing, provider), and one booking: the visitor (name and email, Q120), the
// money, its history, and cancelling it for Petra City with a reason (a full refund, both told, Q119). Owner only.
// From Part 6 (Mohamad approved 2026-11-17; the canvas's "A booking and its payment"): each booking's payment under its
// status in the list; on its page the Sandbox banner, its Payment (paid, how, the receipt, any refunds with theirs) and
// those in its history; how many, in the listing's price unit (Q147 A: "2 × Per Family").
// From C4.2 (canvas board 10): the money is on Money ("Providers 80%" moved there, Q260); the flag for bookings the
// provider cancelled after contact details were shared (Q265), with each provider's count and "Didn't show" apart; on
// a booking, the flag and "Provider didn't show", with a link to its money.
import { Fragment, Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { TriangleAlertIcon } from 'lucide-react';
import {
  BOOKING_DAYS,
  BOOKING_REASON_MAX,
  FREE_CANCELLATION_HOURS,
  countsGuests,
  doneRefunds,
  formatJod,
  paidCharge,
  petraDate,
  petraTime,
} from '@petra-city/shared';
import type {
  AdminBookingRow,
  AdminBookingView,
  AdminBookingsView,
  BookingMonth,
  BookingStatus,
  OptionLists,
  SharedCancelsView,
} from '@petra-city/shared';
import { ApiError, api, post } from '../api.ts';
import { MapFallback } from '../map/MapFallback.tsx';
import type { RoutePointMark } from '../map/PointsMap.tsx';
import { marketplaceChanged } from '../marketplace.ts';
import { useOptions } from '../options.ts';
import type { BookingFilters } from '../router.ts';
import { bookingsPath, recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, Notice, TextAreaField, fieldError, formatDate, formatDay, useCurrentTheme } from '../ui.tsx';

const jod = (fils: number) => `${formatJod(fils)} JOD`;
// The map of a ride's points (Stage H2) loads only when a ride's page is opened.
const PointsMap = lazy(() => import('../map/PointsMap.tsx').then((m) => ({ default: m.PointsMap })));
/** The list's address, from the dashboard's own hash. */
const href = (filters: Partial<BookingFilters>) => `#${bookingsPath(filters)}`;
/** Whole hours left until a waiting booking expires (at least 0). */
const hoursLeft = (iso: string) => Math.max(0, Math.floor((Date.parse(iso) - Date.now()) / 3_600_000));

/** A price unit's words, as named in Choice lists ("Per Family"), or the built-in words. */
function unitWords(t: TFunction, lists: OptionLists | null, unit: string): string {
  const named = lists?.price_unit?.find((o) => o.value === unit)?.label;
  return named ?? t(`options.price_unit.${unit}`, { defaultValue: unit.replaceAll('_', ' ') });
}

/**
 * How many: people since Stage F5 ("4 guests"). Before (Q147 A): "2 guests" per person or per hour, "2 × Per Family" in
 * another unit.
 */
function useCountWords() {
  const { t } = useTranslation();
  const lists = useOptions();
  // A transport trip (Stage F7): its passengers.
  return (b: Pick<AdminBookingRow, 'guests' | 'price_unit' | 'adults' | 'trip_ends'>): string =>
    b.trip_ends
      ? t('bookingsAdmin.trip.passengers', { count: b.guests })
      : b.adults !== null || b.price_unit === null || countsGuests(b.price_unit)
        ? t('bookingsAdmin.guestsCount', { count: b.guests })
        : t('bookingsAdmin.countUnit', { count: b.guests, unit: unitWords(t, lists, b.price_unit) });
}

/** Who's coming as booked (Stage F5): "2 adults, 1 child, 1 infant", or "3 people" where ages were not asked. */
function partyWords(t: TFunction, b: AdminBookingView): string | null {
  if (b.adults === null) return null;
  if (!(b.lines ?? []).some((l) => l.kind === 'adult')) return t('bookingsAdmin.people', { count: b.guests });
  return [
    t('bookingsAdmin.adults', { count: b.adults }),
    ...(b.children ? [t('bookingsAdmin.children', { count: b.children })] : []),
    ...(b.infants ? [t('bookingsAdmin.infants', { count: b.infants })] : []),
  ].join(', ');
}

/**
 * One line of the price as booked (Stage F5): "2 adults × 25 JOD", "One price for the group", "1 infant"; a transport
 * trip's vehicle (Stage F7): "Minivan, the whole vehicle".
 */
function lineWords(
  t: TFunction,
  line: NonNullable<AdminBookingView['lines']>[number],
  vehicle: string | null,
  ride = false,
): string {
  switch (line.kind) {
    // A place to stay's rooms and extra beds (Stage F9): "Family apartment, 1 room × 2 nights × 95 JOD".
    case 'room':
      return t((line.rooms ?? 1) > 1 ? 'bookingsAdmin.line.rooms' : 'bookingsAdmin.line.room', {
        name: line.label ?? '',
        rooms: t('bookingsAdmin.stay.rooms', { count: line.rooms ?? 1 }),
        nights: t('bookingsAdmin.stay.nights', { count: line.nights ?? 1 }),
        price: jod(line.price_fils),
      });
    case 'extra_bed':
      return t((line.rooms ?? 1) > 1 ? 'bookingsAdmin.line.extraBeds' : 'bookingsAdmin.line.extraBed', {
        name: line.label ?? '',
        beds: t('bookingsAdmin.stay.extraBeds', { count: line.rooms ?? 1 }),
        nights: t('bookingsAdmin.stay.nights', { count: line.nights ?? 1 }),
        price: jod(line.price_fils),
      });
    case 'group':
      return t('bookingsAdmin.line.group');
    case 'seat':
      // Seats on a shared departure (Stage H3): "3 seats × 20.000 JOD".
      return t('bookingsAdmin.line.seats', { count: line.count, price: jod(line.price_fils) });
    case 'vehicle':
      // The new Driver's whole car (Stage H2): the route is the booking's version, so there is no vehicle name.
      if (ride) return t('bookingsAdmin.line.wholeCar');
      return vehicle ? t('bookingsAdmin.line.vehicle', { name: vehicle }) : t('bookingsAdmin.line.vehicleOnly');
    case 'hours':
      return t('bookingsAdmin.line.hours', { minutes: line.count, price: jod(line.price_fils) });
    case 'infant':
      return t('bookingsAdmin.infants', { count: line.count });
    default:
      return t('bookingsAdmin.line.each', {
        who: t(`bookingsAdmin.${line.kind === 'adult' ? 'adults' : line.kind === 'child' ? 'children' : 'people'}`, {
          count: line.count,
        }),
        price: jod(line.price_fils),
      });
  }
}

/** A moment in Petra, as the stay's times read: "Dec 3, 2026, 14:00" (a booking's free cancellation). */
const petraMoment = (iso: string) => `${formatDay(petraDate(new Date(iso)))}, ${petraTime(new Date(iso))}`;

/** How long after contact details were shared it was cancelled (C4.2): the same minute, minutes, or hours. */
function sharedAfter(t: TFunction, from: string, to: string): string {
  const minutes = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 60_000));
  if (minutes < 1) return t('bookingsAdmin.shared.sameMinute');
  if (minutes < 60) return t('bookingsAdmin.shared.afterMinutes', { count: minutes });
  return t('bookingsAdmin.shared.after', { count: Math.round(minutes / 60) });
}

/** A stay's dates (Stage F9): "Tue 15 Dec → Thu 17 Dec". */
const stayDays = (t: TFunction, day: string, checkOut: string) =>
  t('bookingsAdmin.stay.dates', { from: formatDay(day), to: formatDay(checkOut) });

/**
 * A place to stay's booking (Stage F9, canvas board 10): its dates and nights, check-in and check-out with the arrival
 * the guest gave, its rooms with their extra beds, and the guests with each child's age and the cribs.
 */
function StayCard({ b }: { b: AdminBookingView }) {
  const { t } = useTranslation();
  const stay = b.stay;
  if (!stay) return null;
  const times = [
    stay.check_in_until
      ? t('bookingsAdmin.stay.checkInRange', { from: b.start_time, until: stay.check_in_until })
      : t('bookingsAdmin.stay.checkInFrom', { from: b.start_time }),
    t('bookingsAdmin.stay.checkOut', { until: stay.check_out_until }),
    stay.arrival ? t('bookingsAdmin.stay.arrival', { time: stay.arrival }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const rooms = stay.rooms
    .map((r) =>
      [
        r.count > 1 ? `${r.count} × ${r.name}` : `${r.count} ${r.name}`,
        r.extra_beds ? t('bookingsAdmin.stay.extraBeds', { count: r.extra_beds }) : t('bookingsAdmin.stay.noExtraBed'),
      ].join(' · '),
    )
    .join('; ');
  const ages = stay.children_ages;
  const guests = [
    t('bookingsAdmin.adults', { count: b.adults ?? b.guests }),
    ...(ages.length > 0 ? [t('bookingsAdmin.stay.children', { count: ages.length, ages: ages.join(', ') })] : []),
    stay.cribs ? t('bookingsAdmin.stay.cribs', { count: stay.cribs }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="card">
      <h2>{t('bookingsAdmin.stay.title')}</h2>
      <dl className="facts">
        <dt>{t('bookingsAdmin.stay.datesLabel')}</dt>
        <dd>
          {stayDays(t, b.day, stay.check_out)} · {t('bookingsAdmin.stay.nights', { count: stay.nights })}
        </dd>
        <dt>{t('bookingsAdmin.stay.times')}</dt>
        <dd>{times}</dd>
        <dt>{t('bookingsAdmin.stay.roomsLabel')}</dt>
        <dd>{rooms}</dd>
        <dt>{t('bookingsAdmin.stay.guests')}</dt>
        <dd>{guests}</dd>
      </dl>
    </section>
  );
}

/** A transport booking's way and vehicle in a line (Stage F7): "Queen Alia Airport → Wadi Musa · Minivan". */
function tripLine(t: TFunction, ends: NonNullable<AdminBookingRow['trip_ends']>, vehicle: string | null): string {
  const way = ends.from && ends.to ? t('bookingsAdmin.trip.way', { from: ends.from, to: ends.to }) : ends.from;
  return [way, vehicle].filter(Boolean).join(' · ');
}

/**
 * A transport booking's trip (Stage F7, canvas board 10): its service and way, the pickup and drop-off the visitor
 * typed, the time back, the flight, the vehicle and until when it is kept, and who is travelling. Mohamad's own page
 * (`bookings.manage`): only he and the driver see what the visitor typed.
 */
function TripCard({ b }: { b: AdminBookingView }) {
  const { t } = useTranslation();
  const trip = b.trip;
  if (!trip) return null;
  if (trip.ride) return <RideCard b={b} ride={trip.ride} />;
  const transfer = trip.service === 'one_way' || trip.service === 'return';
  const way = trip.from && trip.to ? t('bookingsAdmin.trip.way', { from: trip.from, to: trip.to }) : trip.from;
  const kept = trip.kept_until ? petraTime(new Date(trip.kept_until)) : null;
  const who = [
    t('bookingsAdmin.trip.passengers', { count: b.guests }),
    ...(trip.bags ? [t('bookingsAdmin.trip.bags', { count: trip.bags })] : []),
    ...(trip.child_seats ? [t('bookingsAdmin.trip.childSeats', { count: trip.child_seats })] : []),
  ].join(' · ');
  return (
    <section className="card">
      <h2>{t('bookingsAdmin.trip.title')}</h2>
      <dl className="facts">
        <dt>{t('bookingsAdmin.trip.service')}</dt>
        <dd>{[t(`bookingsAdmin.trip.services.${trip.service}`), way].filter(Boolean).join(', ')}</dd>
        <dt>{t('bookingsAdmin.trip.pickup')}</dt>
        <dd>{[`${formatDay(b.day)}, ${b.start_time}`, trip.pickup].filter(Boolean).join(' · ')}</dd>
        {transfer && trip.dropoff && (
          <>
            <dt>{t('bookingsAdmin.trip.dropoff')}</dt>
            <dd>{trip.dropoff}</dd>
          </>
        )}
        {trip.back_time && (
          <>
            <dt>{t('bookingsAdmin.trip.back')}</dt>
            <dd>{trip.back_time}</dd>
          </>
        )}
        {trip.hours !== null && trip.service === 'by_hour' && (
          <>
            <dt>{t('bookingsAdmin.trip.hours')}</dt>
            <dd>{t('bookingsAdmin.trip.hoursCount', { count: trip.hours })}</dd>
          </>
        )}
        {trip.flight && (
          <>
            <dt>{t('bookingsAdmin.trip.flight')}</dt>
            <dd>{trip.flight}</dd>
          </>
        )}
        <dt>{t('bookingsAdmin.trip.vehicle')}</dt>
        <dd>
          {[b.version_name, kept ? t('bookingsAdmin.trip.kept', { from: b.start_time, to: kept }) : null]
            .filter(Boolean)
            .join(' · ') || '—'}
        </dd>
        <dt>{t('bookingsAdmin.trip.who')}</dt>
        <dd>{who}</dd>
      </dl>
    </section>
  );
}

/**
 * The new Driver's ride (Stage H2): its route, the whole car or seats on a shared departure (Stage H3, with the
 * departure's seats booked, bags left and whether it runs), the pickup, the driver's meeting and drop-off points as
 * booked (1A) in words and on the map, until when the car is kept (twice the route's time), and who is travelling with
 * their luggage by size.
 */
function RideCard({
  b,
  ride,
}: {
  b: AdminBookingView;
  ride: NonNullable<NonNullable<AdminBookingView['trip']>['ride']>;
}) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const trip = b.trip;
  const kept = trip?.kept_until ? petraTime(new Date(trip.kept_until)) : null;
  // Seats on a shared departure (Stage H3): the departure as it stands now.
  const departure = trip?.departure ?? null;
  const marks = useMemo<RoutePointMark[]>(
    () =>
      (['meeting', 'dropoff'] as const).map((end) => ({
        lng: ride[end].lng,
        lat: ride[end].lat,
        label: end === 'meeting' ? 'A' : 'B',
        end,
        name: t('bookingsAdmin.ride.pointName', { point: t(`bookingsAdmin.ride.${end}`), words: ride[end].words }),
      })),
    [ride, t],
  );
  const who = [
    t('bookingsAdmin.trip.passengers', { count: b.guests }),
    // Seats on a shared departure (Stage H3) may take extra seats for luggage.
    ...(ride.luggage_seats ? [t('bookingsAdmin.ride.luggageSeats', { count: ride.luggage_seats })] : []),
    ...(ride.large_bags ? [t('bookingsAdmin.ride.large', { count: ride.large_bags })] : []),
    ...(ride.small_bags ? [t('bookingsAdmin.ride.small', { count: ride.small_bags })] : []),
  ].join(' · ');
  return (
    <section className="card">
      <h2>{t('bookingsAdmin.ride.title')}</h2>
      <dl className="facts">
        <dt>{t('bookingsAdmin.ride.route')}</dt>
        <dd>
          {trip?.from && trip.to ? t('bookingsAdmin.trip.way', { from: trip.from, to: trip.to }) : '—'}
          {' · '}
          {t(`bookingsAdmin.ride.kinds.${ride.kind}`)}
        </dd>
        <dt>{t('bookingsAdmin.trip.pickup')}</dt>
        <dd>{`${formatDay(b.day)}, ${b.start_time}`}</dd>
        <dt>{t('bookingsAdmin.ride.meeting')}</dt>
        <dd>{ride.meeting.words}</dd>
        <dt>{t('bookingsAdmin.ride.dropoff')}</dt>
        <dd>{ride.dropoff.words}</dd>
        <dt>{t('bookingsAdmin.ride.car')}</dt>
        <dd>{kept ? t('bookingsAdmin.ride.kept', { from: b.start_time, to: kept }) : '—'}</dd>
        {departure && (
          <>
            <dt>{t('bookingsAdmin.ride.departure')}</dt>
            <dd>
              {t('bookingsAdmin.ride.departureLine', {
                booked: departure.booked,
                seats: departure.seats,
                large: departure.large_left,
                small: departure.small_left,
              })}
              {' · '}
              {departure.status === 'cancelled'
                ? t(`bookingsAdmin.ride.departureCancelled.${departure.cancelled_by ?? 'provider'}`)
                : departure.status === 'runs' || departure.paid >= departure.min_passengers
                  ? t('bookingsAdmin.ride.departureRuns', { count: departure.min_passengers })
                  : t('bookingsAdmin.ride.departureNeeds', {
                      count: departure.min_passengers,
                      deadline: formatDate(departure.decides_at),
                    })}
            </dd>
          </>
        )}
        <dt>{t('bookingsAdmin.trip.who')}</dt>
        <dd>{who}</dd>
      </dl>
      <h3>{t('bookingsAdmin.ride.pointsMap')}</h3>
      <p className="hint">{t('bookingsAdmin.ride.pointsHint')}</p>
      <MapFallback>
        <Suspense fallback={<div className="district-map" aria-busy="true" />}>
          <PointsMap theme={theme} points={marks} label={t('bookingsAdmin.ride.pointsMap')} />
        </Suspense>
      </MapFallback>
    </section>
  );
}

/** Where a booking stands, in words: who cancelled it and what comes back; a waiting one with the hours left. */
function useStatusWords() {
  const { t } = useTranslation();
  return (b: Pick<AdminBookingRow, 'status' | 'cancelled_by' | 'refund' | 'reply_by' | 'no_show'>): string => {
    // Marked "Provider didn't show" (C4.2, Q255).
    if (b.status === 'cancelled' && b.no_show) return t('bookingsAdmin.noShowStatus');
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
  booking: Pick<AdminBookingRow, 'status' | 'cancelled_by' | 'refund' | 'reply_by' | 'no_show'>;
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
  // The providers' 80% is on Money (C4.2, Q260).
  const figures = [
    { key: 'count', value: String(month.count) },
    { key: 'booked', value: jod(month.total_fils) },
    { key: 'ours', value: jod(month.commission_fils) },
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
      <p className="muted small">
        {t('bookingsAdmin.month.note')} <a href="#/money">{t('bookingsAdmin.month.money')}</a>
      </p>
    </section>
  );
}

/**
 * Bookings the provider cancelled after contact details were shared (C4.2, Q265; canvas board 10): when they were
 * shared, when it was cancelled and how long after, and the reason the provider gave.
 */
function SharedCancelsTable({ bookings }: { bookings: AdminBookingsView['bookings'] }) {
  const { t } = useTranslation();
  return (
    <div className="records shared-table" role="table" aria-label={t('bookingsAdmin.shared.title')}>
      <div className="records-head" role="row">
        <span role="columnheader">{t('bookingsAdmin.col.code')}</span>
        <span role="columnheader">{t('bookingsAdmin.shared.providerListing')}</span>
        <span role="columnheader">{t('bookingsAdmin.shared.sharedAt')}</span>
        <span role="columnheader">{t('bookingsAdmin.shared.cancelledAt')}</span>
        <span role="columnheader">{t('bookingsAdmin.shared.reason')}</span>
      </div>
      {bookings.map((b) => (
        <a key={b.id} className="records-row" role="row" href={`#/bookings/${b.id}`}>
          <span role="cell">
            <span className="booking-code">{b.code}</span>
            <span className="records-sub">{b.visitor ?? t('bookingsAdmin.visitorGone')}</span>
          </span>
          <span role="cell">
            <span className="records-title">{b.provider_name ?? t('bookingsAdmin.providerGone')}</span>
            <span className="records-sub">
              {b.listing_name} · {formatDay(b.day)}, {b.start_time}
            </span>
          </span>
          <span role="cell">
            <span className="cell-label">{t('bookingsAdmin.shared.sharedAt')}: </span>
            {b.shared_cancel ? petraMoment(b.shared_cancel.shared_at) : '—'}
          </span>
          <span role="cell">
            <span className="cell-label">{t('bookingsAdmin.shared.cancelledAt')}: </span>
            {b.shared_cancel ? (
              <>
                {petraMoment(b.shared_cancel.cancelled_at)}
                <span className="records-sub">
                  {sharedAfter(t, b.shared_cancel.shared_at, b.shared_cancel.cancelled_at)}
                </span>
              </>
            ) : (
              '—'
            )}
          </span>
          <span role="cell" className="pre-line">
            {b.shared_cancel?.reason ? t('bookingsAdmin.shared.quote', { reason: b.shared_cancel.reason }) : '—'}
          </span>
        </a>
      ))}
    </div>
  );
}

/** Each provider's cancellations after contact details were shared, and "Didn't show" apart (Q265). */
function SharedCancelsByProvider() {
  const { t } = useTranslation();
  const [view, setView] = useState<SharedCancelsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    let active = true;
    api<SharedCancelsView>('/marketplace/bookings/shared-cancels').then(
      (res) => active && setView(res),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="card" aria-labelledby="by-provider-title">
      <h2 id="by-provider-title">{t('bookingsAdmin.shared.byProvider')}</h2>
      {error !== null && <ErrorNotice error={error} />}
      {!view && error === null && <p className="muted">{t('app.loading')}</p>}
      {view && view.providers.length === 0 && <p className="muted">{t('bookingsAdmin.shared.noneYet')}</p>}
      {view && view.providers.length > 0 && (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t('bookingsAdmin.provider')}</th>
                <th scope="col">{t('bookingsAdmin.shared.countShared')}</th>
                <th scope="col">{t('bookingsAdmin.shared.countNoShow')}</th>
                <th scope="col">{t('bookingsAdmin.shared.last')}</th>
              </tr>
            </thead>
            <tbody>
              {view.providers.map((p) => (
                <tr key={p.provider_id}>
                  <td>
                    <a href={`#/providers/${p.provider_id}`}>{p.provider_name}</a>
                  </td>
                  <td>{p.cancelled_after_sharing}</td>
                  <td>{p.no_shows}</td>
                  <td>{p.last ? formatDay(petraDate(new Date(p.last))) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">{t('bookingsAdmin.shared.note')}</p>
    </section>
  );
}

export function BookingsList({ filters }: { filters: BookingFilters }) {
  const { t } = useTranslation();
  const count = useCountWords();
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
    if (filters.flag) params.set('flag', filters.flag);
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
  const total = view ? Object.entries(view.counts).reduce((n, [status, c]) => (status === 'unpaid' ? n : n + c), 0) : 0;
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
              href={href({ ...filters, status: null, flag: null })}
              aria-current={filters.status === null && !filters.flag ? 'true' : undefined}
            >
              {t('bookingsAdmin.allStatuses')} <span className="filter-count">{total}</span>
            </a>
            {STATUS_ORDER.map((status) => (
              <a
                key={status}
                className="filter"
                href={href({ ...filters, status, flag: null })}
                aria-current={filters.status === status && !filters.flag ? 'true' : undefined}
              >
                {t(`bookingsAdmin.filter.${status}`)} <span className="filter-count">{view.counts[status]}</span>
              </a>
            ))}
            {/* C4.2 (Q265): the provider cancelled after contact details were shared. */}
            <a
              className="filter flag-filter"
              href={href({ ...filters, status: null, flag: 'shared_cancel' })}
              aria-current={filters.flag === 'shared_cancel' ? 'true' : undefined}
            >
              {t('bookingsAdmin.shared.filter')} <span className="filter-count">{view.shared_cancels ?? 0}</span>
            </a>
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

          {filters.flag === 'shared_cancel' ? (
            <>
              {view.bookings.length === 0 ? (
                <section className="card empty">
                  <p>{t('bookingsAdmin.shared.empty')}</p>
                </section>
              ) : (
                <SharedCancelsTable bookings={view.bookings} />
              )}
              <SharedCancelsByProvider />
            </>
          ) : view.bookings.length === 0 ? (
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
                    {/* A transport booking (Stage F7): "Queen Alia Airport → Wadi Musa · Minivan". */}
                    {b.trip_ends && <span className="records-sub">{tripLine(t, b.trip_ends, b.version_name)}</span>}
                    {/* A place to stay (Stage F9, canvas board 10): "2 nights · 1 room". */}
                    {b.stay_dates && (
                      <span className="records-sub">
                        {t('bookingsAdmin.stay.line', {
                          nights: t('bookingsAdmin.stay.nights', { count: b.stay_dates.nights }),
                          rooms: t('bookingsAdmin.stay.rooms', { count: b.stay_dates.rooms }),
                        })}
                      </span>
                    )}
                  </span>
                  <span role="cell">
                    {b.stay_dates ? (
                      stayDays(t, b.day, b.stay_dates.check_out)
                    ) : (
                      <>
                        {formatDay(b.day)} · {b.start_time}
                      </>
                    )}
                  </span>
                  {/* On a phone the column names are hidden: these cells say what they are. */}
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.guests')}: </span>
                    {count(b)}
                  </span>
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.total')}: </span>
                    {jod(b.total_fils)}
                  </span>
                  <span role="cell">
                    <span className="cell-label">{t('bookingsAdmin.col.ours')}: </span>
                    {/* Refunded in full (C4.2): Petra City keeps nothing. */}
                    {b.status === 'declined' ||
                    b.status === 'expired' ||
                    (b.status === 'cancelled' && b.refund === 'full')
                      ? '—'
                      : jod(b.commission_fils)}
                  </span>
                  <span role="cell">
                    <BookingBadge booking={b} />
                    {/* Its payment (Part 6): being paid and never paid say so in the badge already. */}
                    {(b.paid === 'paid' || b.paid === 'refunded') && (
                      <span className="records-sub">{t(`bookingsAdmin.paid.${b.paid}`)}</span>
                    )}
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
  const count = useCountWords();
  const lists = useOptions();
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
  // Refunded in full (C4.2): the provider is not paid for it, and Petra City keeps nothing.
  const refundedAll =
    b.status === 'declined' || b.status === 'expired' || (b.status === 'cancelled' && b.refund === 'full');
  const section = sectionByType(b.listing_type);
  const canCancel = (b.status === 'waiting' || b.status === 'confirmed') && Date.parse(b.starts_at) > Date.now();
  const changed = error instanceof ApiError && error.code === 'not_allowed_now';
  // Its payment and refunds (Part 6); none for bookings made before payments.
  const payments = b.payments ?? [];
  const paid = paidCharge(payments);
  const refunds = doneRefunds(payments);
  const failed = payments.filter((p) => p.kind === 'charge' && p.status === 'failed');
  // Only the sandbox for now (Q102): every payment is pretend.
  const sandbox = payments.some((p) => p.sandbox) || b.status === 'paying';
  // A transport trip's price is for the whole vehicle, or for each hour (Stage F7); a ride's for the whole car (Stage
  // H2); a stay's lines say each night's price (Stage F9).
  const priceFor = b.stay
    ? null
    : b.trip?.ride
      ? t(b.trip.ride.kind === 'seat' ? 'bookingsAdmin.ride.pricePerSeat' : 'bookingsAdmin.ride.price', {
          price: jod(b.price_fils),
        })
      : b.trip
        ? t(b.price_unit === 'hour' ? 'bookingsAdmin.trip.perHour' : 'bookingsAdmin.trip.perVehicle', {
            price: jod(b.price_fils),
          })
        : b.price_unit
          ? t('bookingsAdmin.pricePer', { price: jod(b.price_fils), unit: unitWords(t, lists, b.price_unit) })
          : jod(b.price_fils);

  return (
    <>
      {back}
      {sandbox && (
        <div className="notice sandbox" role="note">
          <TriangleAlertIcon aria-hidden="true" size={20} />
          <p>
            <strong>{t('bookingsAdmin.sandboxTitle')}</strong> {t('bookingsAdmin.sandboxText')}
          </p>
        </div>
      )}
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('bookingsAdmin.booking')}</p>
          <h1 className="booking-title">{b.code}</h1>
          <p>
            <BookingBadge booking={b} />
            {(b.paid === 'paid' || b.paid === 'refunded') && (
              <span className="badge">
                {t(`bookingsAdmin.paid.${b.paid}`)}
                {sandbox ? ` · ${t('bookingsAdmin.test')}` : ''}
              </span>
            )}
          </p>
        </div>
      </div>
      {done && <Notice kind="success">{done}</Notice>}
      {/* C4.2 (Q265): cancelled by the provider after contact details were shared; or "Provider didn't show". */}
      {b.shared_cancel && (
        <div className="notice warning flag-notice" role="note">
          <p>
            <strong>{t('bookingsAdmin.shared.flagTitle')}</strong>
          </p>
          <p>
            {t('bookingsAdmin.shared.flagText', {
              shared: petraMoment(b.shared_cancel.shared_at),
              cancelled: petraMoment(b.shared_cancel.cancelled_at),
            })}{' '}
            {t('bookingsAdmin.shared.flagCount', {
              name: b.provider_name ?? t('bookingsAdmin.thisProvider'),
              count: b.provider_shared_cancels ?? 1,
            })}
          </p>
        </div>
      )}
      {b.no_show && (
        <div className="notice warning flag-notice" role="note">
          <p>
            <strong>{t('bookingsAdmin.noShowTitle')}</strong>
          </p>
          <p>
            {b.no_show.by
              ? t('bookingsAdmin.noShowBy', { name: b.no_show.by, when: petraMoment(b.no_show.at) })
              : t('bookingsAdmin.noShowAt', { when: petraMoment(b.no_show.at) })}
          </p>
        </div>
      )}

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
            {b.stay ? (
              <>
                {stayDays(t, b.day, b.stay.check_out)} · {t('bookingsAdmin.stay.nights', { count: b.stay.nights })}
              </>
            ) : (
              <>
                {formatDay(b.day)} · {b.start_time}
              </>
            )}
          </dd>
          {/* A transport trip's vehicle and passengers are in The trip (Stage F7). */}
          {b.version_name && !b.trip && (
            <>
              <dt>{t('bookingsAdmin.version')}</dt>
              <dd>{b.version_name}</dd>
            </>
          )}
          {!b.trip && !b.stay && (
            <>
              <dt>{t('bookingsAdmin.howMany')}</dt>
              <dd>{partyWords(t, b) ?? count(b)}</dd>
            </>
          )}
          {b.meeting_point && (
            <>
              <dt>{t('bookingsAdmin.meetingPoint')}</dt>
              <dd>{b.meeting_point}</dd>
            </>
          )}
          <dt>{t('bookingsAdmin.confirms')}</dt>
          <dd>{b.instant ? t('bookingsAdmin.instant') : t('bookingsAdmin.providerConfirms')}</dd>
          {/* Its own rule, as booked (Stage F5, Q156). */}
          <dt>{t('bookingsAdmin.cancellation')}</dt>
          <dd>
            {b.cancellation === 'non_refundable'
              ? t('bookingsAdmin.nonRefundable')
              : b.free_until
                ? t('bookingsAdmin.freeUntil', { date: petraMoment(b.free_until) })
                : t('bookingsAdmin.free24h')}
            {/* A stay's rule as booked (Stage F9, Q156): 1, 3, 7 or 14 days before check-in. */}
            {b.stay && b.cancellation !== 'non_refundable' && (
              <div className="muted small">
                {t('bookingsAdmin.stay.rule', { count: (FREE_CANCELLATION_HOURS[b.cancellation] ?? 24) / 24 })}
              </div>
            )}
          </dd>
        </dl>
      </section>

      <TripCard b={b} />
      <StayCard b={b} />

      <section className="card">
        <h2>{t('bookingsAdmin.money')}</h2>
        <dl className="facts money">
          {priceFor && (
            <>
              <dt>{t('bookingsAdmin.price')}</dt>
              <dd>{priceFor}</dd>
            </>
          )}
          {b.lines && b.lines.length > 0 ? (
            <>
              {/* Its price lines as booked (Stage F5): adults, children, free infants, or one price for the group. */}
              {b.lines.map((line, i) => (
                <Fragment key={`${line.kind}-${i}`}>
                  <dt>{lineWords(t, line, b.version_name, Boolean(b.trip?.ride))}</dt>
                  <dd>{line.amount_fils === 0 ? t('bookingsAdmin.free') : jod(line.amount_fils)}</dd>
                </Fragment>
              ))}
              <dt>{t('bookingsAdmin.total')}</dt>
            </>
          ) : (
            <>
              {/* The price times how many; per hour, the price for the listing's length (Q147 A). */}
              <dt>
                {b.price_unit && b.price_unit !== 'hour'
                  ? t('bookingsAdmin.times', { count: b.guests, price: jod(b.price_fils) })
                  : t('bookingsAdmin.total')}
              </dt>
            </>
          )}
          <dd>{jod(b.total_fils)}</dd>
          <dt>{t('bookingsAdmin.ours')}</dt>
          <dd>{refundedAll ? '—' : jod(b.commission_fils)}</dd>
          <dt>{t('bookingsAdmin.theirs')}</dt>
          <dd>{refundedAll ? '—' : jod(b.provider_fils)}</dd>
        </dl>
        <p className="muted small">
          {refundedAll ? t('bookingsAdmin.moneyNoteRefunded') : t('bookingsAdmin.moneyNote')}
        </p>
        {paidCharge(b.payments ?? []) && (
          <p>
            <a className="card-link" href={`#/money/${b.id}`}>
              {t('bookingsAdmin.openMoney')}
            </a>
          </p>
        )}
      </section>

      <section className="card">
        <h2>{t('bookingsAdmin.payment.title')}</h2>
        {paid ? (
          <dl className="facts">
            <dt>{t('bookingsAdmin.payment.paid')}</dt>
            <dd>
              {formatDate(paid.done_at ?? paid.created_at)} · {jod(paid.amount_fils)}
            </dd>
            {paid.method && (
              <>
                <dt>{t('bookingsAdmin.payment.how')}</dt>
                <dd>{paid.method}</dd>
              </>
            )}
            <dt>{t('bookingsAdmin.payment.receipt')}</dt>
            <dd>{paid.receipt ?? '—'}</dd>
            <dt>{t('bookingsAdmin.payment.refunds')}</dt>
            <dd>
              {refunds.length === 0
                ? t('bookingsAdmin.payment.noRefunds')
                : refunds.map((r) => (
                    <span key={r.id} className="payment-line">
                      {t('bookingsAdmin.payment.refundLine', {
                        amount: jod(r.amount_fils),
                        date: formatDate(r.done_at ?? r.created_at),
                        receipt: r.receipt ?? '—',
                      })}
                    </span>
                  ))}
            </dd>
          </dl>
        ) : (
          <p>
            {b.status === 'paying'
              ? t('bookingsAdmin.payment.waiting', { time: b.pay_by ? formatDate(b.pay_by) : '' })
              : b.status === 'unpaid'
                ? t('bookingsAdmin.payment.unpaid')
                : t('bookingsAdmin.payment.none')}
          </p>
        )}
        <p className="muted small">{t('bookingsAdmin.payment.rule')}</p>
      </section>

      <section className="card">
        <h2>{t('bookingsAdmin.history')}</h2>
        <dl className="facts">
          <dt>{t('bookingsAdmin.bookedOn')}</dt>
          <dd>{formatDate(b.created_at)}</dd>
          {b.status === 'paying' && b.pay_by && (
            <>
              <dt>{t('bookingsAdmin.payBy')}</dt>
              <dd>{formatDate(b.pay_by)}</dd>
            </>
          )}
          {failed.map((p) => (
            <Fragment key={p.id}>
              <dt>{t('bookingsAdmin.payFailed')}</dt>
              <dd>{formatDate(p.created_at)}</dd>
            </Fragment>
          ))}
          {paid && (
            <>
              <dt>{t('bookingsAdmin.paidOn')}</dt>
              <dd>
                {formatDate(paid.done_at ?? paid.created_at)}
                {paid.receipt ? ` · ${paid.receipt}` : ''}
              </dd>
            </>
          )}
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
          {refunds.map((r) => (
            <Fragment key={r.id}>
              <dt>{t('bookingsAdmin.refundedOn')}</dt>
              <dd>
                {formatDate(r.done_at ?? r.created_at)}
                {r.receipt ? ` · ${r.receipt}` : ''}
              </dd>
            </Fragment>
          ))}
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
