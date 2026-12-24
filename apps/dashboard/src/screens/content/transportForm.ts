// A transport trip's answers in the dashboard's form (Stage F7; Mohamad, 2026-11-21, Q212–Q218): kept as the JSON text
// of the listing's `details` (`transport`), the way the driver's step in the app keeps them. The boxes keep what is
// typed: a whole number becomes a number, a price in JOD becomes fils, and anything else is sent as typed so the API
// names the problem under its box. The API keeps only what the chosen service uses (transportColumns). The new
// Driver's answers (Stage H) too: the rides offered, the routes with their points, the car and its features.
import type { TransportService } from '@petra-city/shared';
import { ROUTES_SERVICE, TRANSPORT_SERVICES, isBookedService, newVersionId } from '@petra-city/shared';

type Words = { en: string } | null;
/** A number box: its number, the words typed when they are not one, or nothing. */
export type Typed = number | string | null;

export interface VehicleEdit {
  id: string;
  name: Words;
  seats: Typed;
  bags: Typed;
  child_seats: Typed;
  air_con: boolean;
  wheelchair: boolean;
  count: Typed;
  price_fils: Typed;
}

/** A route's meeting or drop-off point (Stage H, Q327): its words, and its pin as numbers or as typed. */
export interface PointEdit {
  words: Words;
  lng: number | string | null;
  lat: number | string | null;
}

/** One of the new Driver's routes (Stage H, Q319): its two places, its prices in fils, its minutes and its points. */
export interface RouteEdit {
  id: string;
  from: Words;
  to: Words;
  car_fils: Typed;
  seat_fils: Typed;
  minutes: Typed;
  meeting: PointEdit | null;
  dropoff: PointEdit | null;
}

export interface TripEdit {
  service: TransportService | null;
  from: Words;
  to: Words;
  both_ways: boolean | null;
  area: Words;
  drive_min: Typed;
  min_hours: Typed;
  day_hours: Typed;
  vehicles: VehicleEdit[] | null;
  private_rides: boolean | null;
  shared_rides: boolean | null;
  routes: RouteEdit[] | null;
  passengers: Typed;
  large_bags: Typed;
  small_bags: Typed;
  features: string[] | null;
}

export const NO_TRIP: TripEdit = {
  service: null,
  from: null,
  to: null,
  both_ways: null,
  area: null,
  drive_min: null,
  min_hours: null,
  day_hours: null,
  vehicles: null,
  private_rides: null,
  shared_rides: null,
  routes: null,
  passengers: null,
  large_bags: null,
  small_bags: null,
  features: null,
};

const isService = (value: unknown): value is TransportService =>
  typeof value === 'string' && (TRANSPORT_SERVICES as readonly string[]).includes(value);

/** The trip in the form's text; anything that cannot be read is "nothing said". */
export function tripEditOf(value: string): TripEdit {
  try {
    const details = JSON.parse(value || 'null') as { transport?: Partial<TripEdit> | null } | null;
    const trip = details?.transport;
    if (!trip || typeof trip !== 'object') return NO_TRIP;
    return { ...NO_TRIP, ...trip, service: isService(trip.service) ? trip.service : null };
  } catch {
    return NO_TRIP;
  }
}

/** A point with nothing in it is no point; one partly set is sent as it is, for the API to name what is missing. */
const pointKept = (point: PointEdit | null): PointEdit | null =>
  point && (point.words?.en.trim() || point.lng !== null || point.lat !== null) ? point : null;

/** The form's text: empty when nothing at all is said, else the details with the trip. */
export function tripText(trip: TripEdit): string {
  const routes = trip.routes?.map((r) => ({ ...r, meeting: pointKept(r.meeting), dropoff: pointKept(r.dropoff) }));
  const kept: TripEdit = {
    ...trip,
    vehicles: trip.vehicles && trip.vehicles.length > 0 ? trip.vehicles : null,
    routes: routes && routes.length > 0 ? routes : null,
    features: trip.features && trip.features.length > 0 ? trip.features : null,
  };
  return Object.values(kept).some((v) => v !== null) ? JSON.stringify({ transport: kept }) : '';
}

/** Whether the trip is a service visitors book in the app (Q213). */
export const tripBooked = (trip: TripEdit): boolean => isBookedService(trip.service);

/** Whether the listing is the new Driver's, rides on its own routes (Stage H). */
export const tripRoutes = (trip: TripEdit): boolean => trip.service === ROUTES_SERVICE;

/** A coordinate as typed: a number, the words typed when they are not one, or nothing. */
export function typedCoordinate(text: string): number | string | null {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  return /^-?\d{1,3}(\.\d{1,10})?$/.test(trimmed) ? Number(trimmed) : text;
}

/** A new route: 2 hours, its other boxes empty for the driver or Petra City to fill in (as the app's, design board 2). */
export const newRoute = (): RouteEdit => ({
  id: newVersionId(),
  from: null,
  to: null,
  car_fils: null,
  seat_fils: null,
  minutes: 120,
  meeting: null,
  dropoff: null,
});

/** "Queen Alia Airport → Petra", or the words typed so far. */
export const routeName = (route: RouteEdit): string =>
  [route.from?.en.trim(), route.to?.en.trim()].filter(Boolean).join(' → ');

/** A point set: its words and its pin as two numbers. */
export const pointSet = (point: PointEdit | null): boolean =>
  point !== null &&
  (point.words?.en.trim() ?? '') !== '' &&
  typeof point.lng === 'number' &&
  typeof point.lat === 'number';

/** A whole number box as typed. */
export function typedNumber(text: string): Typed {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  return /^\d{1,6}$/.test(trimmed) ? Number(trimmed) : text;
}

/** A price in JOD as typed (12.5, or 12,5), kept in fils (Q83). */
export function typedPrice(text: string): Typed {
  const trimmed = text.trim().replace(',', '.');
  if (trimmed === '') return null;
  return /^\d{1,6}(\.\d{1,3})?$/.test(trimmed) ? Math.round(Number(trimmed) * 1000) : text;
}

/** What a number box shows. */
export const numberText = (value: Typed): string => (value === null ? '' : String(value));

/** What a price box shows: the JOD of the fils kept, or the words typed. */
export const priceText = (value: Typed): string => (typeof value === 'number' ? String(value / 1000) : (value ?? ''));

/** A new vehicle: one of it, every other box empty for the driver to fill in. */
export const newVehicle = (): VehicleEdit => ({
  id: newVersionId(),
  name: null,
  seats: null,
  bags: null,
  child_seats: null,
  air_con: false,
  wheelchair: false,
  count: 1,
  price_fils: null,
});
