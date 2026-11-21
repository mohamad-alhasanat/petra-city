// A transport listing's vehicles in Provider Mode (Stage F7; canvas boards 2 and 3): each vehicle is written on its own
// screen and handed back to Price and booking, as a version is (versions.ts). Pure helpers, tested without a phone.
import type { TransportService } from '@petra-city/shared';
import type { VehicleDraft } from './draft';
import { wholeNumber } from './draft';

/** A vehicle screen's result: the vehicle at `index` written (added at the end when new), or removed (null). */
interface VehicleResult {
  readonly index: number;
  readonly vehicle: VehicleDraft | null;
}

let vehicleResult: VehicleResult | null = null;

export function saveVehicle(index: number, vehicle: VehicleDraft | null) {
  vehicleResult = { index, vehicle };
}

/** The vehicle written or removed since the last call, once. */
export function takeVehicleResult(): VehicleResult | null {
  const result = vehicleResult;
  vehicleResult = null;
  return result;
}

/** The boxes of a vehicle screen, by the field the API names inside `transport.vehicles.N`. */
export const VEHICLE_FIELDS = {
  name: 'name',
  seats: 'seats',
  bags: 'bags',
  childSeats: 'child_seats',
  airCon: 'air_con',
  wheelchair: 'wheelchair',
  count: 'count',
  price: 'price_fils',
} as const satisfies Record<Exclude<keyof VehicleDraft, 'id'>, string>;
export type VehicleBox = keyof typeof VEHICLE_FIELDS;

/** The API's field for a box of the vehicle at `index`. */
export const vehicleField = (index: number, box: VehicleBox): string =>
  `transport.vehicles.${index}.${VEHICLE_FIELDS[box]}`;

/** What the price is for, by service (canvas board 3): per trip, for there and back, per hour, or for the day. */
export type PriceFor = 'trip' | 'return' | 'hour' | 'day';
export const priceForOf = (service: TransportService | null): PriceFor =>
  service === 'return' ? 'return' : service === 'by_hour' ? 'hour' : service === 'full_day' ? 'day' : 'trip';

/** The numbers a vehicle's card shows (canvas board 2): passengers, bags and child seats, as typed. */
export function vehicleNumbers(v: VehicleDraft): {
  seats: number | null;
  bags: number | null;
  childSeats: number | null;
  count: number | null;
} {
  return {
    seats: wholeNumber(v.seats),
    bags: wholeNumber(v.bags),
    childSeats: wholeNumber(v.childSeats),
    count: wholeNumber(v.count),
  };
}
