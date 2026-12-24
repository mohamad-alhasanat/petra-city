// A transport trip's answers as the live preview reads them (Stage F7; canvas board 4, approved 2026-11-21): the form as
// typed, read the way the app shows a published listing. A number not typed as one yet is left out, and a vehicle
// shows once it has a name or a price, so the preview follows the typing without ever showing raw words. The new
// Driver's (Stage H, design board 16): its rides, its routes with their prices and time, its car and its features.
import type { LocalizedText, TransportService } from '@petra-city/shared';
import { ROUTES_SERVICE, TRANSPORT_SERVICES, isBookedService } from '@petra-city/shared';

export interface PreviewVehicle {
  readonly id: string;
  readonly name: string;
  readonly seats: number | null;
  readonly bags: number | null;
  readonly childSeats: number | null;
  readonly airCon: boolean;
  readonly wheelchair: boolean;
  readonly price: number | null;
}

/** One of the new Driver's routes, as typed: shown once it names both its places. */
export interface PreviewRoute {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly car: number | null;
  readonly seat: number | null;
  readonly minutes: number | null;
}

export interface PreviewTrip {
  readonly service: TransportService | null;
  readonly booked: boolean;
  /** The new Driver's rides on its own routes (Stage H). */
  readonly routes: boolean;
  readonly privateRides: boolean;
  readonly sharedRides: boolean;
  readonly routeList: readonly PreviewRoute[];
  readonly passengers: number | null;
  readonly largeBags: number | null;
  readonly smallBags: number | null;
  readonly features: readonly string[];
  readonly from: string;
  readonly to: string;
  readonly bothWays: boolean;
  readonly area: string;
  readonly driveMin: number | null;
  readonly minHours: number | null;
  readonly dayHours: number | null;
  readonly vehicles: readonly PreviewVehicle[];
}

type Values = Readonly<Record<string, unknown>>;

const words = (value: unknown): string => ((value as LocalizedText | null | undefined)?.en ?? '').trim();
const whole = (value: unknown, min: number): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min ? value : null;

/** The trip in a listing's details (as typed), or null when it says nothing. */
export function previewTripOf(record: Values): PreviewTrip | null {
  const details = record.details as { transport?: Values | null } | null | undefined;
  const trip = details?.transport;
  if (!trip || typeof trip !== 'object') return null;
  const service = (TRANSPORT_SERVICES as readonly unknown[]).includes(trip.service)
    ? (trip.service as TransportService)
    : null;
  const vehicles = (Array.isArray(trip.vehicles) ? (trip.vehicles as Values[]) : [])
    .map((v, i) => ({
      id: typeof v.id === 'string' ? v.id : String(i),
      name: words(v.name),
      seats: whole(v.seats, 1),
      bags: whole(v.bags, 0),
      childSeats: whole(v.child_seats, 0),
      airCon: v.air_con === true,
      wheelchair: v.wheelchair === true,
      price: whole(v.price_fils, 0),
    }))
    .filter((v) => v.name !== '' || v.price !== null);
  const routeList = (Array.isArray(trip.routes) ? (trip.routes as Values[]) : [])
    .map((r, i) => ({
      id: typeof r.id === 'string' ? r.id : String(i),
      from: words(r.from),
      to: words(r.to),
      car: whole(r.car_fils, 0),
      seat: whole(r.seat_fils, 0),
      minutes: whole(r.minutes, 1),
    }))
    .filter((r) => r.from !== '' && r.to !== '');
  return {
    service,
    booked: isBookedService(service),
    routes: service === ROUTES_SERVICE,
    privateRides: trip.private_rides === true,
    sharedRides: trip.shared_rides === true,
    routeList,
    passengers: whole(trip.passengers, 1),
    largeBags: whole(trip.large_bags, 0),
    smallBags: whole(trip.small_bags, 0),
    features: Array.isArray(trip.features) ? trip.features.filter((f): f is string => typeof f === 'string') : [],
    from: words(trip.from),
    to: words(trip.to),
    bothWays: trip.both_ways === true,
    area: words(trip.area),
    driveMin: whole(trip.drive_min, 1),
    minHours: whole(trip.min_hours, 1),
    dayHours: whole(trip.day_hours, 1),
    vehicles,
  };
}

/** The cheapest vehicle's price: the "From" price of a trip booked in the app (as the card's, Q201). */
export const lowestVehiclePrice = (trip: PreviewTrip): number | null => {
  const prices = trip.vehicles.map((v) => v.price).filter((p): p is number => p !== null);
  return prices.length > 0 ? Math.min(...prices) : null;
};

/**
 * The new Driver's "From" price (Stage H, as the card's): its cheapest whole car when it offers private rides, else its
 * cheapest seat.
 */
export function lowestRoutePrice(trip: PreviewTrip): { readonly fils: number; readonly seat: boolean } | null {
  const lowest = (prices: (number | null)[]) => {
    const set = prices.filter((p): p is number => p !== null);
    return set.length > 0 ? Math.min(...set) : null;
  };
  const car = trip.privateRides ? lowest(trip.routeList.map((r) => r.car)) : null;
  if (car !== null) return { fils: car, seat: false };
  const seat = trip.sharedRides ? lowest(trip.routeList.map((r) => r.seat)) : null;
  return seat !== null ? { fils: seat, seat: true } : null;
}
