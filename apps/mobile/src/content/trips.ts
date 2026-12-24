// A transport listing's trip in plain words and numbers (Stage F7; canvas boards 4 and 8, approved 2026-11-21): its way
// on a card, its card facts, the drive time rounded, and the prices its vehicles have (the price filter and the "From"
// price: a listing matches when one of its vehicles fits). The new Driver (Stage H2, design board 16): its rides in a
// word, its routes on a card, and its prices: each route's whole car, else each route's seat. Plain data, so it is
// tested without a phone.
import {
  ROUTES_SERVICE,
  aboutDriveMinutes,
  isBookedService,
  isTransfer,
  mostSeats,
  transportOf,
} from '@petra-city/shared';
import type { TransportAnswers } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { en } from './text';

type Values = Readonly<Record<string, unknown>>;

/** A trip visitors book in the app: one of the four booked services (Q213). */
export const bookedTripOf = (record: Values): TransportAnswers | null => {
  const trip = transportOf(record);
  return trip && isBookedService(trip.service) ? trip : null;
};

/** The new Driver's listing (Stage H): rides on its own routes. */
export const ridesTripOf = (record: Values): TransportAnswers | null => {
  const trip = transportOf(record);
  return trip && trip.service === ROUTES_SERVICE ? trip : null;
};

/** The rides a driver offers, as a key of `pages.ride.rides`: both, private, shared, or none yet. */
export const ridesKey = (trip: Pick<TransportAnswers, 'private_rides' | 'shared_rides'>) =>
  trip.private_rides && trip.shared_rides
    ? 'both'
    : trip.private_rides
      ? 'private'
      : trip.shared_rides
        ? 'shared'
        : 'none';

/**
 * A driver's routes on a card (design board 16): the first one, "Wadi Musa → Queen Alia Airport", with how many more
 * there are.
 */
export function ridesWay(trip: TransportAnswers | null, t: TFunction): string | null {
  const routes = (trip?.routes ?? []).filter((r) => en(r.from) !== '' && en(r.to) !== '');
  const first = routes[0];
  if (!first) return null;
  const way = t('pages.trip.way', { from: en(first.from), to: en(first.to) });
  return routes.length > 1 ? t('pages.ride.wayMore', { way, count: routes.length - 1 }) : way;
}

/** A card's facts for a driver (design board 16): "Private rides · Up to 7". */
export function ridesCardFacts(trip: TransportAnswers | null, t: TFunction): string[] {
  if (!trip || trip.service !== ROUTES_SERVICE) return [];
  const key = ridesKey(trip);
  return [
    ...(key === 'none' ? [] : [t(`pages.ride.rides.${key}`)]),
    ...(trip.passengers ? [t('pages.trip.upToShort', { count: trip.passengers })] : []),
  ];
}

/**
 * A driver's prices (Stage H2): each route's whole car when private rides are offered ("trip"), else each route's seat
 * ("person"), as the listing's own price is worked out (questions/transport.ts).
 */
export function ridePrices(trip: TransportAnswers): { readonly unit: string; readonly fils: number }[] {
  const routes = trip.routes ?? [];
  if (trip.private_rides) {
    return routes.flatMap((r) => (r.car_fils === null ? [] : [{ unit: 'trip', fils: r.car_fils }]));
  }
  if (trip.shared_rides) {
    return routes.flatMap((r) => (r.seat_fils === null ? [] : [{ unit: 'person', fils: r.seat_fils }]));
  }
  return [];
}

/** "3 h", "1 h 30 min", "45 min". */
const minutesWords = (minutes: number, t: TFunction): string => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return t('pages.minutes', { m });
  return m === 0 ? t('pages.hours', { h }) : t('pages.hoursMinutes', { h, m });
};

/**
 * "About 3 h" (canvas: the drive time rounded; Q216 keeps the driver's own minutes); "about 3 h" inside a line (a
 * booking's when).
 */
export const aboutWords = (minutes: number, t: TFunction, inLine = false): string =>
  t(inLine ? 'pages.trip.aboutInLine' : 'pages.trip.about', { time: minutesWords(aboutDriveMinutes(minutes), t) });

/** The way in a line, for a card or a booking (canvas board 8): "A ⇄ B", "A → B and back", "A → B", or the area. */
export function tripWay(trip: TransportAnswers | null, t: TFunction): string | null {
  if (!trip) return null;
  const from = en(trip.from);
  const to = en(trip.to);
  if (isTransfer(trip.service) && from && to) {
    if (trip.service === 'return') return t('pages.trip.wayReturn', { from, to });
    return t(trip.both_ways ? 'pages.trip.wayBoth' : 'pages.trip.way', { from, to });
  }
  return en(trip.area) || null;
}

/** A card's facts for a trip booked in the app (canvas board 8): "One-way · both ways", "Up to 7". */
export function tripCardFacts(trip: TransportAnswers | null, t: TFunction): string[] {
  if (!trip || !isBookedService(trip.service)) return [];
  const service =
    trip.service === 'one_way' && trip.both_ways
      ? t('pages.trip.oneWayBoth')
      : t(`pages.trip.services.${trip.service}`);
  const seats = mostSeats(trip);
  return seats > 0 ? [service, t('pages.trip.upToShort', { count: seats })] : [service];
}

/**
 * The prices a trip booked in the app has, one per priced vehicle, in fils with its unit: per hour for a driver by the
 * hour, per vehicle ("trip") otherwise (Q159, Q217). Null for every other listing, which keeps its own prices.
 */
export function tripPrices(record: Values): { readonly unit: string; readonly fils: number }[] | null {
  const rides = ridesTripOf(record);
  if (rides) return ridePrices(rides);
  const trip = bookedTripOf(record);
  if (!trip) return null;
  const unit = trip.service === 'by_hour' ? 'hour' : 'trip';
  return (trip.vehicles ?? []).flatMap((v) => (v.price_fils === null ? [] : [{ unit, fils: v.price_fils }]));
}
