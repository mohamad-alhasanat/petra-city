// The review panel beside MARKETPLACE → Listings to review (A4, Mohamad 2026-11-08): who sent it, what changed against
// the version in the app (the record's published copy, Q55) and the photos before and now, what stops publishing, the
// listing's quality (Q94, the rules the provider sees), and Publish or Send back with a reason the provider sees on
// Today and by email. The full record page stays one link away, for corrections before publishing. A transport
// listing also shows its trip, its vehicles and its cancellation rule, and its price as "From" its cheapest vehicle
// (Stage F7). The new Driver's (Stage H) shows its rides, each route with its prices, time and points, its car and
// features, and its meeting and drop-off points on the map of Jordan.
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TOUR_GUIDE_KIND,
  formatJod,
  isBookedService,
  isListingType,
  isRoutesService,
  kindListOf,
  listingFromRecord,
  listingQuality,
  offerFromRecord,
  transportColumns,
  transportPrice,
  stayColumns,
  stayPrice,
} from '@petra-city/shared';
import type { TFunction } from 'i18next';
import type {
  ContentAction,
  ContentDetail,
  ListingInput,
  ListingToReview,
  OptionList,
  OptionLists,
  PlaceMediaView,
  ProviderOfferInput,
  QualityTip,
  TransportInput,
  StayInput,
  RestaurantInput,
} from '@petra-city/shared';
import { api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { useOptions } from '../options.ts';
import { providerPath, recordPath, sectionByType } from '../router.ts';
import {
  ErrorNotice,
  TextAreaField,
  fieldError,
  fieldLabel,
  fieldMessage,
  formatDate,
  useCurrentTheme,
} from '../ui.tsx';
import { MapFallback } from '../map/MapFallback.tsx';
import type { RoutePointMark } from '../map/PointsMap.tsx';

/** The map code (MapLibre) loads only when a map is shown, so the rest of the dashboard stays light. */
const PointsMap = lazy(() => import('../map/PointsMap.tsx').then((m) => ({ default: m.PointsMap })));

type Values = Record<string, unknown>;

/** One field, as it is in the app and as it was sent now. */
interface Line {
  readonly key: string;
  readonly before: string;
  readonly now: string;
}

/** "Bedouin dinner" for the value bedouin_dinner (the provider chose it from the choice list). */
const words = (value: string) => value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * An option's words from its choice list (Q88), or the value made readable when the list has no such option. A
 * provider's own option waiting for review is marked (Part 4): it is decided in Choice lists.
 */
function optionWords(t: TFunction, lists: OptionLists | null, list: OptionList, value: string): string {
  const option = lists?.[list]?.find((o) => o.value === value);
  if (!option) return words(value);
  return option.waiting ? t('listingsReview.panel.suggested', { label: option.label }) : option.label;
}

/** The choice list of a listing's type: an experience's, or a place's or service's sub-type list (Q88). */
function kindListFor(type: string, record: Values): OptionList | null {
  if (type === 'activities') return 'activity_kind';
  if (type === 'places') return kindListOf('places', record.category as string | null);
  if (type === 'amenities') return kindListOf('amenities', record.type as string | null);
  return null;
}

/** A listing's type in words: its name in the choice lists, or the Tour Guides mark (Q149). */
function kindWords(t: TFunction, lists: OptionLists | null, list: OptionList | null, kind: string): string {
  if (kind === TOUR_GUIDE_KIND) return t('edit.tourGuideKind');
  return list ? optionWords(t, lists, list, kind) : words(kind);
}

/** "3 h", "2 h 30 min", "45 min" (the versions' words). */
function minutesWords(t: TFunction, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? t('versions.minutes', { m }) : m === 0 ? t('versions.hours', { h }) : t('versions.hm', { h, m });
}

/**
 * A transport listing's trip, vehicles and cancellation (Stage F7): "One-way transfer · Test Airport ⇄ Test Town ·
 * 3 h one way"; each vehicle with its room, how many and its price; the rule. Nothing for any other listing.
 */
function tripLines(
  t: TFunction,
  lists: OptionLists | null,
  trip: TransportInput | null,
  cancellation: string | null,
): Line[] {
  if (!trip) return [];
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  if (isRoutesService(trip.service)) return routesLines(t, lists, trip, cancellation);
  const service = trip.service ? t(`transport.services.${trip.service}`) : '';
  const way =
    trip.service === 'one_way' || trip.service === 'return'
      ? trip.from && trip.to
        ? t(trip.both_ways ? 'listingsReview.panel.wayBoth' : 'bookingsAdmin.trip.way', {
            from: trip.from,
            to: trip.to,
          })
        : ''
      : (trip.area ?? '');
  const length =
    (trip.service === 'one_way' || trip.service === 'return') && trip.drive_min
      ? t('listingsReview.panel.drive', { time: minutesWords(t, trip.drive_min) })
      : trip.service === 'by_hour' && trip.min_hours
        ? t('listingsReview.panel.fewestHours', { count: trip.min_hours })
        : trip.service === 'full_day' && trip.day_hours
          ? t('listingsReview.panel.dayHours', { count: trip.day_hours })
          : '';
  const booked = isBookedService(trip.service);
  const vehicles = booked
    ? trip.vehicles
        .map((v) =>
          [
            v.name || '—',
            [
              v.seats !== null ? t('transport.seats') + ' ' + v.seats : null,
              v.bags !== null ? t('transport.bags') + ' ' + v.bags : null,
              v.child_seats !== null ? t('transport.childSeats') + ' ' + v.child_seats : null,
              v.air_con ? t('transport.airCon') : null,
              v.wheelchair ? t('transport.wheelchair') : null,
              v.count !== null ? '×' + v.count : null,
            ]
              .filter(Boolean)
              .join(', '),
            v.price_fils !== null ? `${formatJod(v.price_fils)} JOD` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        )
        .join('\n')
    : '';
  return [
    value('trip', [service, way, length].filter(Boolean).join(' · ')),
    value('vehicles', vehicles),
    value('cancellation', booked && cancellation ? t(`versions.rule.${cancellation}`) : ''),
  ];
}

/** "31.72000, 35.99000" for a pin. */
const pinWords = (p: { readonly lng: number; readonly lat: number }) => `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;

/**
 * The new Driver's answers (Stage H): its rides; each route with its prices, time and both points in words and as a
 * pin; its car with its bags; its features; its cancellation rule.
 */
function routesLines(
  t: TFunction,
  lists: OptionLists | null,
  trip: TransportInput,
  cancellation: string | null,
): Line[] {
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  const offered = (on: boolean | null | undefined) => on === true;
  const rides = [
    offered(trip.private_rides) ? t('transport.privateRides') : null,
    offered(trip.shared_rides) ? t('transport.sharedRides') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const point = (end: 'meeting' | 'dropoff', p: TransportInput['routes'][number]['meeting']) =>
    `  ${end === 'meeting' ? 'A' : 'B'} · ${t(`transport.${end}`)}: ${p ? `${p.words || '—'} (${pinWords(p)})` : '—'}`;
  const routes = (trip.routes ?? [])
    .map((r, i) =>
      [
        [
          `${i + 1}. ${r.from || '—'} → ${r.to || '—'}`,
          offered(trip.private_rides) && r.car_fils !== null
            ? t('transport.carPrice', { price: formatJod(r.car_fils) })
            : null,
          offered(trip.shared_rides) && r.seat_fils !== null
            ? t('transport.seatPrice', { price: formatJod(r.seat_fils) })
            : null,
          r.minutes !== null ? minutesWords(t, r.minutes) : null,
        ]
          .filter(Boolean)
          .join(' · '),
        point('meeting', r.meeting),
        point('dropoff', r.dropoff),
      ].join('\n'),
    )
    .join('\n');
  const car = [
    trip.passengers !== null && trip.passengers !== undefined
      ? t('listingsReview.panel.passengers', { count: trip.passengers })
      : null,
    trip.large_bags !== null && trip.large_bags !== undefined ? `${t('transport.largeBags')} ${trip.large_bags}` : null,
    trip.small_bags !== null && trip.small_bags !== undefined ? `${t('transport.smallBags')} ${trip.small_bags}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return [
    value('rides', rides),
    value('routes', routes),
    value('car', car),
    value('vehicle_features', (trip.features ?? []).map((f) => optionWords(t, lists, 'vehicle_feature', f)).join(', ')),
    value('cancellation', cancellation ? t(`versions.rule.${cancellation}`) : ''),
  ];
}

/** "20 Dec 2026" for a day (YYYY-MM-DD). */
const dayWords = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * A place to stay's answers (Stage F8): check-in and check-out, what it offers and its house rules on one line each;
 * each room type with who fits, its beds, breakfast, extra beds, how many and its price per night, with its fewest
 * nights and prices for chosen dates (Stage F9); then how guests book it (Stage F9). Nothing for any other listing.
 */
function stayLines(t: TFunction, lists: OptionLists | null, stay: StayInput | null, listing: ListingInput): Line[] {
  if (!stay) return [];
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  const times = [
    stay.check_in_from
      ? t('listingsReview.panel.checkIn', {
          from: stay.check_in_from,
          until: stay.check_in_until ?? '—',
        })
      : null,
    stay.check_out_until ? t('listingsReview.panel.checkOut', { until: stay.check_out_until }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const rules = [
    stay.children ? t(`listingPreview.children.${stay.children}`, { age: stay.children_from_age ?? '—' }) : null,
    stay.pets ? t(`listingPreview.pets.${stay.pets}`) : null,
    stay.smoking ? t(`listingPreview.smoking.${stay.smoking}`) : null,
    stay.parties ? t(`listingPreview.parties.${stay.parties}`) : null,
    stay.quiet_from && stay.quiet_until
      ? t('listingsReview.panel.quiet', { from: stay.quiet_from, until: stay.quiet_until })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const rooms = stay.rooms
    .map((r) =>
      [
        r.name || '—',
        [
          r.whole_place ? t('listingPreview.wholePlace', { count: r.bedrooms ?? 0 }) : null,
          r.sleeps !== null ? t('listingPreview.sleeps', { count: r.sleeps }) : null,
          r.max_adults !== null ? t('listingPreview.maxAdults', { count: r.max_adults }) : null,
          ...r.beds.map((b) =>
            t('listingPreview.bed', { count: b.count, bed: optionWords(t, lists, 'bed_type', b.type) }),
          ),
          r.breakfast ? t(`listingPreview.breakfast.${r.breakfast}`) : null,
          r.extra_beds && r.extra_bed_fils !== null
            ? t('listingsReview.panel.extraBeds', { count: r.extra_beds, amount: formatJod(r.extra_bed_fils) })
            : null,
          r.count !== null ? t('listingsReview.panel.roomsCount', { count: r.count }) : null,
        ]
          .filter(Boolean)
          .join(', '),
        r.price_fils !== null ? t('listingPreview.perNightAmount', { amount: formatJod(r.price_fils) }) : null,
        r.min_nights !== null && r.min_nights > 1 ? t('listingPreview.minNights', { count: r.min_nights }) : null,
        ...r.seasons.map((s) =>
          t('listingsReview.panel.season', {
            from: dayWords(s.from),
            to: dayWords(s.to),
            amount: formatJod(s.price_fils),
          }),
        ),
      ]
        .filter(Boolean)
        .join(' · '),
    )
    .join('\n');
  // How guests book it (Stage F9; Q230, Q156): who confirms, the last booking for a night, the cancellation rule.
  const hours = listing.book_until_hours ?? 0;
  const booking = [
    listing.instant_confirm ? t('listingsReview.panel.instant') : t('listingsReview.panel.placeConfirms'),
    t(`stayBooking.untilValues.${hours}`, { defaultValue: '' }),
    listing.cancellation ? t(`stayBooking.rule.${listing.cancellation}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return [
    value('stay_times', times),
    value('facilities', stay.facilities.map((f) => optionWords(t, lists, 'facility', f)).join(', ')),
    value('house_rules', rules),
    value('rooms', rooms),
    value('stay_booking', booking),
  ];
}

/**
 * A restaurant's answers (Stage F10): its meals, price level, seating and features, dietary options, alcohol and
 * reservations on one line; its menu with each section and its dishes (price and dietary tags), and the menu's tax line.
 * Nothing for any other listing.
 */
function restaurantLines(t: TFunction, lists: OptionLists | null, restaurant: RestaurantInput | null): Line[] {
  if (!restaurant) return [];
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  const several = (list: OptionList, values: readonly string[]) =>
    values.map((v) => optionWords(t, lists, list, v)).join(', ');
  const facts = [
    restaurant.price_level ? t(`restaurant.levels.${restaurant.price_level}`) : null,
    restaurant.alcohol ? t(`restaurant.alcoholValues.${restaurant.alcohol}`) : null,
    restaurant.reservations ? t(`restaurant.reservationsValues.${restaurant.reservations}`) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const menu = [
    restaurant.menu_tax ? t(`restaurant.taxValues.${restaurant.menu_tax}`) : null,
    ...restaurant.menu.map((s) =>
      [
        `${s.name || '—'}:`,
        s.dishes
          .map((d) =>
            [
              d.name || '—',
              d.price_fils !== null ? `${formatJod(d.price_fils)} JOD` : null,
              d.description || null,
              d.dietary.length > 0 ? several('dietary', d.dietary) : null,
            ]
              .filter(Boolean)
              .join(' · '),
          )
          .join('; '),
      ].join(' '),
    ),
  ]
    .filter(Boolean)
    .join('\n');
  return [
    value('restaurant', facts),
    value('meals', several('meal', restaurant.meals)),
    value('features', several('restaurant_feature', restaurant.features)),
    value('dietary', several('dietary', restaurant.dietary)),
    value('menu', menu),
  ];
}

function listingLines(
  t: TFunction,
  lists: OptionLists | null,
  listing: ListingInput,
  kindList: OptionList | null,
): Line[] {
  // A transport trip booked in the app: "From" its cheapest vehicle, per vehicle or per hour (Stage F7).
  const trip = listing.transport ? transportPrice(transportColumns(listing.transport)) : null;
  // A place to stay with its room types: "From" its cheapest per night (Stage F8).
  const rooms = listing.stay ? stayPrice(stayColumns(listing.stay)) : null;
  const routes = isRoutesService(listing.transport?.service);
  const price = rooms
    ? t('listingsReview.panel.fromPerNight', { amount: formatJod(rooms.price_fils) })
    : trip && routes
      ? // The new Driver (Stage H): "From" its cheapest whole car, else its cheapest seat.
        t(trip.price_unit === 'person' ? 'listingsReview.panel.fromPerSeat' : 'listingsReview.panel.fromPerCar', {
          amount: formatJod(trip.price_fils),
        })
      : trip
        ? t(trip.price_unit === 'hour' ? 'listingsReview.panel.fromPerHour' : 'listingsReview.panel.fromPerVehicle', {
            amount: formatJod(trip.price_fils),
          })
        : listing.price_fils !== null
          ? `${formatJod(listing.price_fils)} JOD${listing.price_unit ? ` · ${t(`options.price_unit.${listing.price_unit}`, { defaultValue: words(listing.price_unit) })}` : ''}`
          : (listing.price_info ?? '');
  const contact = [listing.phone, listing.whatsapp && `WhatsApp ${listing.whatsapp}`, listing.website]
    .filter(Boolean)
    .join(' · ');
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  const several = (list: OptionList, values: readonly string[]) =>
    values.map((v) => optionWords(t, lists, list, v)).join(', ');
  const yesNo = (key: 'wheelchair' | 'stroller') =>
    listing[key] === null
      ? ''
      : `${t(`listingsReview.panel.fields.${key}`)}: ${t(listing[key] ? 'edit.yes' : 'edit.no')}`;
  const whoCanJoin = [yesNo('wheelchair'), yesNo('stroller')].filter(Boolean).join(' · ');
  // How it is booked (C1): when, until when, how many, and who confirms.
  const booking =
    listing.booking_timing === null
      ? ''
      : [
          listing.booking_timing === 'start_times'
            ? `${t('options.booking_timing.start_times')}: ${listing.start_times.join(', ')}`
            : t('options.booking_timing.opening_hours'),
          listing.book_until_hours !== null
            ? t('listingsReview.panel.bookUntil', { count: listing.book_until_hours })
            : null,
          listing.max_guests !== null ? t('listingsReview.panel.maxGuests', { count: listing.max_guests }) : null,
          listing.places !== null ? t('listingsReview.panel.places', { count: listing.places }) : null,
          listing.instant_confirm ? t('listingsReview.panel.instant') : t('listingsReview.panel.providerConfirms'),
        ]
          .filter(Boolean)
          .join(' · ');
  return [
    value('name', listing.name),
    value('description', listing.description),
    // A restaurant's, a place to stay's or a transport's types (Part 5); an experience's one kind.
    listing.kinds !== null
      ? value('kinds', listing.kinds.map((k) => kindWords(t, lists, kindList, k)).join(', '))
      : value('kind', listing.kind ? kindWords(t, lists, kindList, listing.kind) : ''),
    value('price', price),
    value(
      'duration',
      listing.duration_min !== null ? t('listingsReview.panel.minutes', { count: listing.duration_min }) : '',
    ),
    value('hours', listing.hours ? JSON.stringify(listing.hours) : ''),
    value(
      'location',
      listing.lng !== null && listing.lat !== null ? `${listing.lng.toFixed(5)}, ${listing.lat.toFixed(5)}` : '',
    ),
    value('included', several('included_item', listing.included)),
    value('not_included', several('included_item', listing.not_included)),
    value('languages', several('language', listing.languages)),
    value('who_can_join', whoCanJoin),
    value('booking', booking),
    value('meeting_point', listing.meeting_point ?? ''),
    ...tripLines(t, lists, listing.transport ?? null, listing.cancellation ?? null),
    ...stayLines(t, lists, listing.stay ?? null, listing),
    ...restaurantLines(t, lists, listing.restaurant ?? null),
    value('contact', contact),
  ];
}

function offerLines(offer: ProviderOfferInput): Line[] {
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  return [
    value('title', offer.title),
    value('details', offer.details ?? ''),
    value('starts_on', offer.starts_on ?? ''),
    value('ends_on', offer.ends_on),
  ];
}

/** The fields of the version sent now, next to the version in the app when there is one. */
function linesOf(t: TFunction, lists: OptionLists | null, type: string, record: Values): Line[] {
  const published = (record.published_data ?? null) as Values | null;
  const read = (r: Values) =>
    isListingType(type)
      ? listingLines(t, lists, listingFromRecord(type, r), kindListFor(type, r))
      : offerLines(offerFromRecord(r));
  const now = read(record);
  if (!published) return now;
  // By the field's key: a trip changed into routes (Stage H) has other lines than it had.
  const before = new Map(read(published).map((line) => [line.key, line.now]));
  return now.map((line) => ({ ...line, before: before.get(line.key) ?? '' }));
}

/** How a field shows in the table: hours and a pin as "set", empty as a dash. A driver's hours are its working hours. */
function shown(t: TFunction, key: string, value: string, driver = false): string {
  if (value === '') return '—';
  if (key === 'hours') return t(driver ? 'listingsReview.panel.workHoursSet' : 'listingsReview.panel.hoursSet');
  return value;
}

function tipText(t: TFunction, tip: QualityTip): string {
  return tip.kind === 'photos' || tip.kind === 'characters'
    ? t(`quality.tips.${tip.kind}`, { count: tip.count })
    : t(`quality.tips.${tip.kind}`);
}

export function ReviewPanel({ item, onDone }: { item: ListingToReview; onDone: (message: string) => void }) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<ContentDetail | null>(null);
  const [photos, setPhotos] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const listing = isListingType(item.type);

  useEffect(() => {
    let active = true;
    setDetail(null);
    setPhotos(null);
    setLoadError(null);
    setError(null);
    setAsking(false);
    setNote('');
    api<ContentDetail>(`/content/${item.type}/${item.id}`).then(
      (res) => active && setDetail(res),
      (e: unknown) => active && setLoadError(e),
    );
    if (listing) {
      api<PlaceMediaView>(`/${item.type}/${item.id}/media`).then(
        (res) => active && setPhotos(res.gallery.length),
        () => active && setPhotos(null),
      );
    }
    return () => {
      active = false;
    };
  }, [item.type, item.id, listing]);

  async function act(action: ContentAction, event?: FormEvent) {
    event?.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/content/${item.type}/${item.id}/${action}`, {
        revision: detail.record.revision,
        ...(action === 'send_back' ? { note: note.trim() } : {}),
      });
      marketplaceChanged();
      onDone(t(`listingsReview.panel.done.${action}`, { title: item.title || t('list.untitled') }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const section = sectionByType(item.type);
  const what = `${listing ? 'listing' : 'offer'}${item.live ? 'Change' : 'New'}`;

  return (
    <section className="card review-panel" aria-labelledby="review-panel-title" aria-live="polite">
      <p className="eyebrow">{t(`listingsReview.panel.kind.${what}`)}</p>
      <h2 id="review-panel-title">{item.title || t('list.untitled')}</h2>
      <p className="muted">
        {t('listingsReview.panel.sentBy', {
          name: item.provider_name,
          category: t(`options.provider_category.${item.provider_category}`),
          date: formatDate(item.sent_at),
        })}
      </p>

      {loadError !== null && <ErrorNotice error={loadError} />}
      {!detail && loadError === null && <p className="muted">{t('app.loading')}</p>}

      {detail && (
        <>
          <Changes item={item} record={detail.record as unknown as Values} photos={photos} />
          {listing && <RoutePoints type={item.type} record={detail.record as unknown as Values} />}

          <h3>{t('listingsReview.panel.checks')}</h3>
          {detail.problems.length === 0 ? (
            <p className="ok-line">{t('listingsReview.panel.checksOk')}</p>
          ) : (
            <ul className="problems">
              {detail.problems.map((p) => {
                const label = fieldLabel(p.field);
                // Licence documents (Stage F6): checked on the provider's page, which only the owner opens.
                const owner = p.field === 'provider_id' && detail.provider?.contact ? detail.provider : null;
                return (
                  <li key={`${p.field}:${p.message}`}>
                    {label && <strong>{label}: </strong>}
                    {fieldMessage(p.message)}
                    {owner && (
                      <>
                        {' '}
                        <a className="text-button" href={`#${providerPath(owner.id)}`}>
                          {t('documents.openFor', { name: owner.business_name })}
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {listing && photos !== null && (
            <Quality item={item} record={detail.record as unknown as Values} photos={photos} />
          )}

          {error !== null && <ErrorNotice error={error} />}
          {asking ? (
            <form className="send-back" onSubmit={(e) => void act('send_back', e)}>
              <TextAreaField
                id="review-note"
                label={t('edit.noteLabelProvider')}
                hint={t('edit.noteHintProvider')}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                error={fieldError(error, 'note')}
              />
              <div className="actions">
                <button type="submit" className="primary" disabled={busy || note.trim() === ''}>
                  {t('edit.action.send_back')}
                </button>
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>
                  {t('edit.cancel')}
                </button>
              </div>
            </form>
          ) : (
            <div className="actions wrap review-actions">
              {detail.actions.includes('publish') && (
                <button type="button" className="primary" disabled={busy} onClick={() => void act('publish')}>
                  {t('edit.action.publish')}
                </button>
              )}
              {detail.actions.includes('send_back') && (
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(true)}>
                  {t('listingsReview.panel.sendBack')}
                </button>
              )}
              {section && (
                <a className="text-link" href={`#${recordPath(section, item.id)}`}>
                  {t('listingsReview.panel.open')}
                </a>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** What changed (a change to a live listing), or what was sent (a new one); the photos before and now. */
function Changes({ item, record, photos }: { item: ListingToReview; record: Values; photos: number | null }) {
  const { t } = useTranslation();
  const lists = useOptions();
  const lines = linesOf(t, lists, item.type, record);
  const published = (record.published_data ?? null) as Values | null;
  const photosBefore = ((published?.media as { gallery?: unknown[] } | undefined)?.gallery ?? []).length;
  const changed = item.live ? lines.filter((l) => l.before !== l.now) : lines.filter((l) => l.now !== '');
  const unchanged = item.live ? lines.length - changed.length : 0;
  // The new Driver's hours (Stage H) are its working hours, as its step says.
  const driver = isListingType(item.type) && isRoutesService(listingFromRecord(item.type, record).transport?.service);
  const label = (key: string) => t(`listingsReview.panel.fields.${driver && key === 'hours' ? 'workHours' : key}`);
  // On a phone the table stacks, and each value says which version it is.
  const nowLabel = item.live ? t('listingsReview.panel.now') : t('listingsReview.panel.sent');
  return (
    <>
      <h3>{item.live ? t('listingsReview.panel.whatChanged') : t('listingsReview.panel.whatSent')}</h3>
      {changed.length === 0 ? (
        <p className="muted">{t('listingsReview.panel.nothingChanged')}</p>
      ) : (
        <div className="diff-wrap">
          <table className="diff">
            <thead>
              <tr>
                <th scope="col">{t('listingsReview.panel.field')}</th>
                {item.live && <th scope="col">{t('listingsReview.panel.inApp')}</th>}
                <th scope="col">{item.live ? t('listingsReview.panel.now') : t('listingsReview.panel.sent')}</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((line) => (
                <tr key={line.key}>
                  <th scope="row">{label(line.key)}</th>
                  {item.live && (
                    <td className="before pre-line" data-label={t('listingsReview.panel.inApp')}>
                      {shown(t, line.key, line.before, driver)}
                    </td>
                  )}
                  <td className="pre-line" data-label={nowLabel}>
                    {line.key === 'hours' && item.live && line.before !== '' && line.now !== ''
                      ? t('listingsReview.panel.hoursChanged')
                      : shown(t, line.key, line.now, driver)}
                  </td>
                </tr>
              ))}
              {isListingType(item.type) && photos !== null && (!item.live || photos !== photosBefore) && (
                <tr>
                  <th scope="row">{t('listingsReview.panel.photos')}</th>
                  {item.live && (
                    <td className="before" data-label={t('listingsReview.panel.inApp')}>
                      {photosBefore}
                    </td>
                  )}
                  <td data-label={nowLabel}>{photos}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {unchanged > 0 && <p className="hint">{t('listingsReview.panel.unchanged', { count: unchanged })}</p>}
    </>
  );
}

/**
 * A driver's meeting and drop-off points (Stage H), as sent now, on the map of Jordan: route 2's are 2A and 2B. Nothing
 * for any other listing.
 */
function RoutePoints({ type, record }: { type: string; record: Values }) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();
  const routes = useMemo(() => {
    const transport = isListingType(type) ? (listingFromRecord(type, record).transport ?? null) : null;
    return transport && isRoutesService(transport.service) ? (transport.routes ?? []) : null;
  }, [type, record]);
  const marks = useMemo<RoutePointMark[]>(
    () =>
      (routes ?? []).flatMap((r, i) =>
        (['meeting', 'dropoff'] as const).flatMap((end) => {
          const p = r[end];
          return p
            ? [
                {
                  lng: p.lng,
                  lat: p.lat,
                  label: `${i + 1}${end === 'meeting' ? 'A' : 'B'}`,
                  end,
                  name: t('transport.pointName', { n: i + 1, point: t(`transport.${end}`), words: p.words || '—' }),
                },
              ]
            : [];
        }),
      ),
    [routes, t],
  );
  if (!routes) return null;
  return (
    <>
      <h3>{t('transport.pointsMap')}</h3>
      <p className="hint">{t('listingsReview.panel.pointsHint')}</p>
      <MapFallback>
        <Suspense fallback={<div className="district-map" aria-busy="true" />}>
          <PointsMap theme={theme} points={marks} label={t('transport.pointsMap')} />
        </Suspense>
      </MapFallback>
    </>
  );
}

/** The listing's quality and what it still needs, with the rules the provider sees in the app. */
function Quality({ item, record, photos }: { item: ListingToReview; record: Values; photos: number }) {
  const { t } = useTranslation();
  if (!isListingType(item.type)) return null;
  const quality = listingQuality(item.provider_category, listingFromRecord(item.type, record), photos);
  return (
    <>
      <h3>{t('listingsReview.panel.quality')}</h3>
      <p>
        <span className={`badge quality-${quality.level}`}>{t(`quality.${quality.level}`)}</span>
        {quality.next && quality.tips.length > 0 && (
          <span className="muted">{t('quality.toNext', { level: t(`quality.${quality.next}`) })}</span>
        )}
      </p>
      {quality.tips.length > 0 && (
        <ul className="tips">
          {quality.tips.map((tip) => (
            <li key={tip.kind}>{tipText(t, tip)}</li>
          ))}
        </ul>
      )}
    </>
  );
}
