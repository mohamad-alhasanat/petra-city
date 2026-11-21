// A transport trip's answers as the live preview reads them (Stage F7; canvas board 4, approved 2026-11-21): the form as
// typed, read the way the app shows a published listing. A number not typed as one yet is left out, and a vehicle
// shows once it has a name or a price, so the preview follows the typing without ever showing raw words.
import type { LocalizedText, TransportService } from '@petra-city/shared';
import { TRANSPORT_SERVICES, isBookedService } from '@petra-city/shared';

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

export interface PreviewTrip {
  readonly service: TransportService | null;
  readonly booked: boolean;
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
  return {
    service,
    booked: isBookedService(service),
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
