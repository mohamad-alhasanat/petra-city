// A transport trip's answers in the dashboard's form (Stage F7; Mohamad, 2026-11-21, Q212–Q218): kept as the JSON text
// of the listing's `details` (`transport`), the way the driver's step in the app keeps them. The boxes keep what is
// typed: a whole number becomes a number, a price in JOD becomes fils, and anything else is sent as typed so the API
// names the problem under its box. The API keeps only what the chosen service uses (transportColumns).
import type { TransportService } from '@petra-city/shared';
import { TRANSPORT_SERVICES, isBookedService, newVersionId } from '@petra-city/shared';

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

/** The form's text: empty when nothing at all is said, else the details with the trip. */
export function tripText(trip: TripEdit): string {
  const kept: TripEdit = { ...trip, vehicles: trip.vehicles && trip.vehicles.length > 0 ? trip.vehicles : null };
  return Object.values(kept).some((v) => v !== null) ? JSON.stringify({ transport: kept }) : '';
}

/** Whether the trip is a service visitors book in the app (Q213). */
export const tripBooked = (trip: TripEdit): boolean => isBookedService(trip.service);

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
