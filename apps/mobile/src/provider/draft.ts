// The provider's listing form as typed (B1, 2026-11-09), shared by Add a listing (5 steps) and Change a listing: the
// boxes' values, filled from a saved listing, and the listing as the API takes it. A bookable listing's booking rules
// (C1, 2026-11-10) are asked with its price, in step 4. A tour guide's tour also answers the tour's own questions in a
// step of its own, The tour (Stage F3), and a Things To Do listing its own in The experience (Stage F4): 6 steps. A
// bookable listing has up to 3 versions, its children's ages and its cancellation rule (Stage F5): the first version is
// the listing's own boxes, the others are written on their own screen. A transport listing answers The trip (Stage F7):
// its service, its two ends and drive time or its area and hours; booked in the app, its vehicles (each written on its
// own screen) and how visitors book it, in Price and booking. A place to stay answers The stay (Stage F8): check-in and
// check-out, what it offers and its house rules; then Rooms and prices, its room types (each written on its own
// screen). The new Driver (Stage H, design approved 2026-12-24) answers its own 8 steps (rides.ts): its rides, routes,
// vehicle and photos, features, capacity, languages, description and working hours, then Check and send. Pure, so it
// is tested without a phone.
import {
  LISTING_RULES,
  NO_EXPERIENCE_INPUT,
  NO_TOUR_INPUT,
  activityBooking,
  formatJod,
  newVersionId,
  parseJod,
  routesListing,
  sortTimes,
  tripBooking,
} from '@petra-city/shared';
import type {
  AlcoholChoice,
  BookingTiming,
  BreakfastChoice,
  BookingCancellation,
  ChildrenRule,
  ExperienceInput,
  ListingInput,
  MenuTaxChoice,
  PartiesRule,
  PetsRule,
  Position,
  PriceLevel,
  ProviderCategory,
  ReservationChoice,
  RestaurantInput,
  RoomInput,
  SmokingRule,
  StayInput,
  TourInput,
  TransportInput,
  TransportService,
  VehicleInput,
  VersionInput,
} from '@petra-city/shared';
import { emptyWeek, hoursFromWeek, weekFromHours } from '../content/week';
import type { WeekDraft } from '../content/week';
import { NO_RIDES_DRAFT, RIDES_STEPS, driverWeek, newRoute, ridesDraftOf, routesInput, wholeJodFils } from './rides';
import type { RidesDraft, RidesStep } from './rides';
import { hoursAndMinutes, minutesOf } from './versions';

/** Who can join: yes, no, or not said (stored as null). */
export type YesNo = 'yes' | 'no' | 'unsaid';

/**
 * A version as typed (Stage F5, Q194): its name, length, price and how it counts, child price (per person) or group size
 * (one price for the party), start times, places, and most in one booking. The first is the listing's own boxes (id '').
 */
export interface VersionDraft {
  readonly id: string;
  readonly name: string;
  readonly duration: string;
  readonly unit: string | null;
  readonly price: string;
  readonly childPrice: string;
  readonly groupSize: string;
  readonly startTimes: readonly string[];
  readonly places: string;
  readonly maxGuests: string;
}

/**
 * A vehicle as typed (Stage F7, Q212, Q218; canvas board 3): the name visitors see, passengers (babies too), bags, free
 * child seats, air conditioning, wheelchair access, how many of it the driver has, and its price for the whole vehicle.
 */
export interface VehicleDraft {
  readonly id: string;
  readonly name: string;
  readonly seats: string;
  readonly bags: string;
  readonly childSeats: string;
  readonly airCon: boolean;
  readonly wheelchair: boolean;
  readonly count: string;
  readonly price: string;
}

/**
 * A transport listing's trip as typed (Stage F7, Q212–Q216; canvas board 1): the service, a transfer's two ends (and
 * both ways for a one-way) with its drive time in hours and minutes, an area with the fewest hours (by the hour) or
 * the day's hours (full day), and its vehicles. Everything typed is kept while the service changes; only what the
 * service uses is sent (transportFromDraft) and kept (transportColumns).
 */
export interface TripDraft {
  readonly service: TransportService | null;
  readonly from: string;
  readonly to: string;
  readonly bothWays: boolean;
  readonly area: string;
  readonly driveHours: string;
  readonly driveMinutes: string;
  readonly minHours: string;
  readonly dayHours: string;
  readonly vehicles: readonly VehicleDraft[];
}

/** A room type's price for chosen dates as typed (Stage F9, Q233): its first and last night, and its price per night. */
export interface SeasonDraft {
  readonly from: string;
  readonly to: string;
  readonly price: string;
}

/** One bed type of a room type as typed, and how many. */
export interface RoomBedDraft {
  readonly type: string;
  readonly count: string;
}

/**
 * A room type as typed (Stage F8, Q220–Q226; canvas board 3): the name guests see, how many rooms of it, a whole place
 * with its bedrooms (Q168), its beds, who fits ("sleeps" and "at most adults": children fill the rest, Q221), its size,
 * what is in the room, breakfast (Q223), extra beds with their price per night and free cribs (Q222), up to 3 of the
 * listing's own photos (Q226), and its price per night for the whole room (Q225).
 */
export interface RoomDraft {
  readonly id: string;
  readonly name: string;
  readonly count: string;
  readonly wholePlace: boolean;
  readonly bedrooms: string;
  readonly beds: readonly RoomBedDraft[];
  readonly sleeps: string;
  readonly maxAdults: string;
  readonly size: string;
  readonly features: readonly string[];
  readonly breakfast: BreakfastChoice | null;
  readonly extraBeds: string;
  readonly extraBedPrice: string;
  readonly cribs: boolean;
  readonly photos: readonly string[];
  readonly price: string;
  /** Booking (Stage F9): the fewest nights a stay takes (Q235), and prices for chosen dates (Q233). */
  readonly minNights: string;
  readonly seasons: readonly SeasonDraft[];
}

/**
 * A place to stay's answers as typed (Stage F8, Q227; canvas boards 1 and 2): check-in from and until and check-out
 * until, in place of opening hours; what the place offers; its house rules; and its room types.
 */
export interface StayDraft {
  readonly checkInFrom: string;
  readonly checkInUntil: string;
  readonly checkOutUntil: string;
  readonly facilities: readonly string[];
  readonly children: ChildrenRule | null;
  readonly childrenFromAge: string;
  readonly pets: PetsRule | null;
  readonly smoking: SmokingRule | null;
  readonly parties: PartiesRule | null;
  readonly quietFrom: string;
  readonly quietUntil: string;
  readonly rooms: readonly RoomDraft[];
}

export const NO_STAY_DRAFT: StayDraft = {
  checkInFrom: '',
  checkInUntil: '',
  checkOutUntil: '',
  facilities: [],
  children: null,
  childrenFromAge: '',
  pets: null,
  smoking: null,
  parties: null,
  quietFrom: '',
  quietUntil: '',
  rooms: [],
};

/** A dish as typed (Stage F10, canvas board 6): its price as typed, checked before the dish is kept. */
export interface DishDraft {
  readonly name: string;
  readonly description: string;
  readonly price: string;
  readonly dietary: readonly string[];
}

/** A menu section as typed: its name and its dishes, in the owner's order. */
export interface SectionDraft {
  readonly name: string;
  readonly dishes: readonly DishDraft[];
}

/**
 * A restaurant's answers as typed (Stage F10; Q238–Q245; canvas boards 4–6): the meals it serves, its price level, its
 * seating and features, its dietary options, alcohol, reservations, its menu and the menu's tax line.
 */
export interface RestaurantDraft {
  readonly meals: readonly string[];
  readonly priceLevel: PriceLevel | null;
  readonly features: readonly string[];
  readonly dietary: readonly string[];
  readonly alcohol: AlcoholChoice | null;
  readonly reservations: ReservationChoice | null;
  readonly menuTax: MenuTaxChoice | null;
  readonly menu: readonly SectionDraft[];
}

export const NO_RESTAURANT_DRAFT: RestaurantDraft = {
  meals: [],
  priceLevel: null,
  features: [],
  dietary: [],
  alcohol: null,
  reservations: null,
  menuTax: null,
  menu: [],
};

export const NO_TRIP_DRAFT: TripDraft = {
  service: null,
  from: '',
  to: '',
  bothWays: false,
  area: '',
  driveHours: '',
  driveMinutes: '',
  minHours: '',
  dayHours: '',
  vehicles: [],
};

export interface ListingDraft {
  readonly name: string;
  readonly kind: string | null;
  /** A restaurant's, a place to stay's or a transport's types (Part 5, up to 3); the first is also its kind. */
  readonly kinds: readonly string[];
  readonly description: string;
  readonly included: readonly string[];
  readonly notIncluded: readonly string[];
  readonly languages: readonly string[];
  readonly wheelchair: YesNo;
  readonly stroller: YesNo;
  readonly duration: string;
  readonly pin: Position | null;
  readonly price: string;
  readonly unit: string | null;
  readonly priceInfo: string;
  readonly hoursOn: boolean;
  readonly week: WeekDraft;
  readonly hoursNote: string;
  readonly phone: string;
  readonly whatsapp: string;
  readonly website: string;
  /** How visitors book it (C1): set start times or any time in the opening hours, and the rules. */
  readonly timing: BookingTiming | null;
  readonly startTimes: readonly string[];
  readonly bookUntil: string;
  readonly maxGuests: string;
  readonly instantConfirm: boolean;
  readonly meetingPoint: string;
  /** Places at each start time (or per day, for any time in opening hours), C2.1. */
  readonly places: string;
  /** A tour guide's answers to the tour's questions (Stage F3, Q182: every one optional). */
  readonly tour: TourInput;
  /** A Things To Do listing's answers: its own questions and the tour's (Stage F4, Q185–Q191: every one optional). */
  readonly experience: ExperienceInput;
  /** The first version's name, child price and group size (Stage F5); its other boxes are the listing's above. */
  readonly versionName: string;
  readonly childPrice: string;
  readonly groupSize: string;
  /** The second and third versions. */
  readonly versions: readonly VersionDraft[];
  /** The children's ages a child price is for (Q157), set once for the listing. */
  readonly childAgeFrom: string;
  readonly childAgeTo: string;
  /**
   * Free cancellation until 24 hours before, or non-refundable (Q156); a place to stay's until 1, 3, 7 or 14 days before
   * check-in (Stage F9).
   */
  readonly cancellation: BookingCancellation;
  /** A transport listing's trip and vehicles (Stage F7). */
  readonly trip: TripDraft;
  /** The new Driver's rides, routes and car (Stage H); its vehicle's type and model is the listing's name. */
  readonly rides: RidesDraft;
  /** A place to stay's answers and room types (Stage F8). */
  readonly stay: StayDraft;
  /** A restaurant's answers and menu (Stage F10). */
  readonly restaurant: RestaurantDraft;
}

/**
 * Which experience answers a category's listings keep: a tour's, a Things To Do listing's, or none (a transport trip's
 * answers have boxes of their own, Stage F7).
 */
export const answersOf = (category?: ProviderCategory): 'tour' | 'experience' | null => {
  const questions = category ? LISTING_RULES[category].questions : null;
  return questions === 'tour' || questions === 'experience' ? questions : null;
};

/** Sets one box of the form. */
export type SetDraft = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => void;

const yesNo = (value: boolean | null): YesNo => (value === null ? 'unsaid' : value ? 'yes' : 'no');
const fromYesNo = (value: YesNo): boolean | null => (value === 'unsaid' ? null : value === 'yes');

/** A new listing's form: empty, with the phone numbers the provider gave when applying. */
export function emptyDraft(contact: { phone?: string | null; whatsapp?: string | null } | null): ListingDraft {
  return {
    name: '',
    kind: null,
    kinds: [],
    description: '',
    included: [],
    notIncluded: [],
    languages: [],
    wheelchair: 'unsaid',
    stroller: 'unsaid',
    duration: '',
    pin: null,
    price: '',
    unit: null,
    priceInfo: '',
    hoursOn: false,
    week: emptyWeek(),
    hoursNote: '',
    phone: contact?.phone ?? '',
    whatsapp: contact?.whatsapp ?? '',
    website: '',
    timing: null,
    startTimes: [],
    bookUntil: '',
    maxGuests: '',
    instantConfirm: false,
    meetingPoint: '',
    places: '',
    tour: NO_TOUR_INPUT,
    experience: NO_EXPERIENCE_INPUT,
    versionName: '',
    childPrice: '',
    groupSize: '',
    versions: [],
    childAgeFrom: '',
    childAgeTo: '',
    cancellation: 'free_24h',
    trip: NO_TRIP_DRAFT,
    rides: NO_RIDES_DRAFT,
    stay: NO_STAY_DRAFT,
    restaurant: NO_RESTAURANT_DRAFT,
  };
}

const numberText = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
const priceText = (n: number | null | undefined) => (n === null || n === undefined ? '' : formatJod(n));

/** The form filled from a saved listing. */
export function draftFromListing(l: ListingInput): ListingDraft {
  const hours = weekFromHours(l.hours);
  return {
    name: l.name,
    kind: l.kind,
    kinds: l.kinds ?? (l.kind ? [l.kind] : []),
    description: l.description,
    included: l.included,
    notIncluded: l.not_included,
    languages: l.languages,
    wheelchair: yesNo(l.wheelchair),
    stroller: yesNo(l.stroller),
    duration: l.duration_min !== null ? String(l.duration_min) : '',
    pin: l.lng !== null && l.lat !== null ? [l.lng, l.lat] : null,
    price: l.price_fils !== null ? formatJod(l.price_fils) : '',
    unit: l.price_unit,
    priceInfo: l.price_info ?? '',
    hoursOn: hours.on,
    week: hours.week,
    hoursNote: hours.note,
    phone: l.phone,
    whatsapp: l.whatsapp ?? '',
    website: l.website ?? '',
    timing: l.booking_timing,
    startTimes: l.start_times,
    bookUntil: l.book_until_hours !== null ? String(l.book_until_hours) : '',
    maxGuests: l.max_guests !== null ? String(l.max_guests) : '',
    instantConfirm: l.instant_confirm,
    meetingPoint: l.meeting_point ?? '',
    places: l.places !== null ? String(l.places) : '',
    tour: l.tour ?? NO_TOUR_INPUT,
    experience: l.experience ?? NO_EXPERIENCE_INPUT,
    versionName: l.version_name ?? '',
    childPrice: priceText(l.child_price_fils),
    groupSize: numberText(l.group_size),
    versions: (l.versions ?? []).map((v) => ({
      id: v.id,
      name: v.name,
      duration: numberText(v.duration_min),
      unit: v.price_unit,
      price: priceText(v.price_fils),
      childPrice: priceText(v.child_price_fils),
      groupSize: numberText(v.group_size),
      startTimes: v.start_times,
      places: numberText(v.places),
      maxGuests: numberText(v.max_guests),
    })),
    childAgeFrom: numberText(l.child_age_from),
    childAgeTo: numberText(l.child_age_to),
    cancellation: l.cancellation ?? 'free_24h',
    trip: tripDraftOf(l.transport),
    rides: ridesDraftOf(l.transport),
    stay: stayDraftOf(l.stay),
    restaurant: restaurantDraftOf(l.restaurant),
  };
}

/** A transport listing's saved trip as its boxes (Stage F7). */
export function tripDraftOf(input: TransportInput | null | undefined): TripDraft {
  if (!input) return NO_TRIP_DRAFT;
  const drive = hoursAndMinutes(numberText(input.drive_min));
  return {
    service: input.service,
    from: input.from ?? '',
    to: input.to ?? '',
    bothWays: input.both_ways === true,
    area: input.area ?? '',
    driveHours: drive.hours,
    driveMinutes: drive.minutes,
    minHours: numberText(input.min_hours),
    dayHours: numberText(input.day_hours),
    vehicles: input.vehicles.map((v) => ({
      id: v.id,
      name: v.name,
      seats: numberText(v.seats),
      bags: numberText(v.bags),
      childSeats: numberText(v.child_seats),
      airCon: v.air_con,
      wheelchair: v.wheelchair,
      count: numberText(v.count),
      price: priceText(v.price_fils),
    })),
  };
}

/** The drive time one way in minutes; null when none is typed or it is not whole hours and minutes. */
export function driveOf(trip: TripDraft): number | null {
  const minutes = minutesOf(trip.driveHours, trip.driveMinutes);
  return minutes === null || minutes === '' || Number(minutes) <= 0 ? null : Number(minutes);
}

/**
 * The trip as the API takes it: words trimmed, numbers as typed (Stage F7). The new Driver (Stage H) sends its rides,
 * routes and car instead of a trip's ends and vehicles.
 */
export function transportFromDraft(trip: TripDraft, rides: RidesDraft = NO_RIDES_DRAFT): TransportInput {
  const routes = trip.service === 'routes';
  return {
    service: trip.service,
    from: routes ? null : words(trip.from),
    to: routes ? null : words(trip.to),
    both_ways: trip.service === 'one_way' ? trip.bothWays : null,
    area: routes ? null : words(trip.area),
    drive_min: routes ? null : driveOf(trip),
    min_hours: routes ? null : wholeNumber(trip.minHours),
    day_hours: routes ? null : wholeNumber(trip.dayHours),
    vehicles: routes ? [] : trip.vehicles.map(vehicleInput),
    private_rides: routes ? rides.privateRides : null,
    shared_rides: routes ? rides.sharedRides : null,
    routes: routes ? routesInput(rides) : [],
    passengers: routes ? rides.passengers : null,
    large_bags: routes ? rides.largeBags : null,
    small_bags: routes ? rides.smallBags : null,
    features: routes ? [...rides.features] : [],
  };
}

/**
 * A transport listing turned into the new Driver's (Q336 A; Q317 A: today's booked trips are replaced), keeping what
 * its driver wrote: its first vehicle's name (else the listing's) as the vehicle, its seats as passengers, air
 * conditioning as a feature, a transfer's two ends as a route (both ways as two) with its drive time and, in whole
 * JOD, its first vehicle's price for the whole car; and its hours, or the new Driver's week. Points, bags and anything
 * else are for the driver to set.
 */
export function intoRoutes(d: ListingDraft): ListingDraft {
  const trip = d.trip;
  const first = trip.vehicles[0];
  const ends = (trip.service === 'one_way' || trip.service === 'return') && trip.from.trim() && trip.to.trim();
  const drive = driveOf(trip);
  const minutes = drive ? Math.min(720, Math.max(30, Math.ceil(drive / 30) * 30)) : 120;
  const car = first && wholeJodFils(first.price.trim()) !== null ? first.price.trim() : '';
  const route = (from: string, to: string) => ({ ...newRoute(), from: from.trim(), to: to.trim(), car, minutes });
  const routes = ends ? [route(trip.from, trip.to), ...(trip.bothWays ? [route(trip.to, trip.from)] : [])] : [];
  const seats = first ? wholeNumber(first.seats) : null;
  return {
    ...d,
    name: first?.name.trim() || d.name,
    trip: { ...trip, service: 'routes' },
    rides: {
      ...d.rides,
      privateRides: d.rides.privateRides || d.rides.sharedRides ? d.rides.privateRides : true,
      routes: d.rides.routes.length > 0 ? d.rides.routes : routes,
      passengers: d.rides.passengers ?? (seats !== null && seats >= 1 ? Math.min(50, seats) : null),
      features:
        d.rides.features.length > 0
          ? d.rides.features
          : trip.vehicles.some((v) => v.airCon)
            ? ['air_conditioning']
            : [],
    },
    hoursOn: true,
    week: d.hoursOn ? d.week : driverWeek(),
  };
}

/** A vehicle as the API takes it. */
function vehicleInput(v: VehicleDraft): VehicleInput {
  return {
    id: v.id,
    name: v.name.trim(),
    seats: wholeNumber(v.seats),
    bags: wholeNumber(v.bags),
    child_seats: wholeNumber(v.childSeats),
    air_con: v.airCon,
    wheelchair: v.wheelchair,
    count: wholeNumber(v.count),
    price_fils: parseJod(v.price),
  };
}

/** A new vehicle: one of it, every other box empty for the driver to fill in. */
export const newVehicle = (): VehicleDraft => ({
  id: newVersionId(),
  name: '',
  seats: '',
  bags: '',
  childSeats: '',
  airCon: false,
  wheelchair: false,
  count: '1',
  price: '',
});

/** The trip with the vehicle at `index` written (added at the end when new), or removed (`vehicle` null). */
export function withVehicle(d: ListingDraft, index: number, vehicle: VehicleDraft | null): ListingDraft {
  const vehicles = [...d.trip.vehicles];
  if (!vehicle) vehicles.splice(index, 1);
  else if (index >= vehicles.length) vehicles.push(vehicle);
  else vehicles[index] = vehicle;
  return { ...d, trip: { ...d.trip, vehicles } };
}

/** A trip's numbers are typed as whole numbers, or not at all (Stage F7). */
export const tripTyped = (trip: TripDraft): boolean =>
  [trip.driveHours, trip.driveMinutes, trip.minHours, trip.dayHours].every(
    (text) => text.trim() === '' || wholeNumber(text) !== null,
  );

/** Whether a transport listing is booked in the app as typed: one of the four booked services (Q213). */
export const tripBooked = (category: ProviderCategory, d: ListingDraft): boolean =>
  tripBooking(category, { service: d.trip.service });

/** A restaurant's saved answers as its boxes (Stage F10). */
export function restaurantDraftOf(input: RestaurantInput | null | undefined): RestaurantDraft {
  if (!input) return NO_RESTAURANT_DRAFT;
  return {
    meals: [...input.meals],
    priceLevel: input.price_level,
    features: [...input.features],
    dietary: [...input.dietary],
    alcohol: input.alcohol,
    reservations: input.reservations,
    menuTax: input.menu_tax,
    menu: input.menu.map((s) => ({
      name: s.name,
      dishes: s.dishes.map((d) => ({
        name: d.name,
        description: d.description,
        price: priceText(d.price_fils),
        dietary: [...d.dietary],
      })),
    })),
  };
}

/** The restaurant as the API takes it (Stage F10): words trimmed, each dish's price in fils (checked when kept). */
export function restaurantFromDraft(r: RestaurantDraft): RestaurantInput {
  return {
    meals: [...r.meals],
    price_level: r.priceLevel,
    features: [...r.features],
    dietary: [...r.dietary],
    alcohol: r.alcohol,
    reservations: r.reservations,
    menu_tax: r.menuTax,
    menu: r.menu.map((s) => ({
      name: s.name.trim(),
      dishes: s.dishes.map((d) => ({
        name: d.name.trim(),
        description: d.description.trim(),
        price_fils: d.price.trim() === '' ? null : parseJod(d.price),
        dietary: [...d.dietary],
      })),
    })),
  };
}

/** A new menu section: no name and no dish yet. */
export const newSection = (): SectionDraft => ({ name: '', dishes: [] });

/** The menu with the section at `index` written (added at the end when new), or removed (`section` null). */
export function withSection(d: ListingDraft, index: number, section: SectionDraft | null): ListingDraft {
  const menu = [...d.restaurant.menu];
  if (section === null) menu.splice(index, 1);
  else if (index >= menu.length) menu.push(section);
  else menu[index] = section;
  return { ...d, restaurant: { ...d.restaurant, menu } };
}

/** How many dishes the menu has in all. */
export const dishesOf = (menu: readonly SectionDraft[]): number => menu.reduce((n, s) => n + s.dishes.length, 0);

/** One of the menu's dishes has a price: the tax line is asked (Q239). */
export const menuHasPrices = (menu: readonly SectionDraft[]): boolean =>
  menu.some((s) => s.dishes.some((d) => d.price.trim() !== ''));

/** A place to stay's saved answers as its boxes (Stage F8). */
export function stayDraftOf(input: StayInput | null | undefined): StayDraft {
  if (!input) return NO_STAY_DRAFT;
  return {
    checkInFrom: input.check_in_from ?? '',
    checkInUntil: input.check_in_until ?? '',
    checkOutUntil: input.check_out_until ?? '',
    facilities: input.facilities,
    children: input.children,
    childrenFromAge: numberText(input.children_from_age),
    pets: input.pets,
    smoking: input.smoking,
    parties: input.parties,
    quietFrom: input.quiet_from ?? '',
    quietUntil: input.quiet_until ?? '',
    rooms: input.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      count: numberText(r.count),
      wholePlace: r.whole_place,
      bedrooms: numberText(r.bedrooms),
      beds: r.beds.map((b) => ({ type: b.type, count: String(b.count) })),
      sleeps: numberText(r.sleeps),
      maxAdults: numberText(r.max_adults),
      size: numberText(r.size_m2),
      features: r.features,
      breakfast: r.breakfast,
      extraBeds: numberText(r.extra_beds),
      extraBedPrice: priceText(r.extra_bed_fils),
      cribs: r.cribs,
      photos: r.photos,
      price: priceText(r.price_fils),
      minNights: numberText(r.min_nights ?? 1),
      seasons: (r.seasons ?? []).map((s) => ({ from: s.from, to: s.to, price: priceText(s.price_fils) })),
    })),
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** A time as typed (14:00, 9:30 or 14.00) as kept, "09:30"; null when none is typed; the words when it is not a time. */
export function timeTyped(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(trimmed);
  return match ? `${match[1]!.padStart(2, '0')}:${match[2]}` : trimmed;
}

/** A time box is empty, or holds a time of the day. */
export const timeOk = (text: string): boolean => text.trim() === '' || TIME.test(timeTyped(text) ?? '');

/** The stay as the API takes it: times as 14:00, numbers and prices as typed (Stage F8). */
export function stayFromDraft(stay: StayDraft): StayInput {
  return {
    check_in_from: timeTyped(stay.checkInFrom),
    check_in_until: timeTyped(stay.checkInUntil),
    check_out_until: timeTyped(stay.checkOutUntil),
    facilities: [...stay.facilities],
    children: stay.children,
    children_from_age: stay.children === 'from_age' ? wholeNumber(stay.childrenFromAge) : null,
    pets: stay.pets,
    smoking: stay.smoking,
    parties: stay.parties,
    quiet_from: timeTyped(stay.quietFrom),
    quiet_until: timeTyped(stay.quietUntil),
    rooms: stay.rooms.map(roomInput),
  };
}

/** A room type as the API takes it: a whole place's bedrooms, beds with a count, an extra bed's price with extra beds. */
function roomInput(r: RoomDraft): RoomInput {
  const extra = wholeNumber(r.extraBeds);
  return {
    id: r.id,
    name: r.name.trim(),
    count: wholeNumber(r.count),
    whole_place: r.wholePlace,
    bedrooms: r.wholePlace ? wholeNumber(r.bedrooms) : null,
    beds: r.beds.flatMap((b) => {
      const count = wholeNumber(b.count);
      return count === null || count < 1 ? [] : [{ type: b.type, count }];
    }),
    sleeps: wholeNumber(r.sleeps),
    max_adults: wholeNumber(r.maxAdults),
    size_m2: wholeNumber(r.size),
    features: [...r.features],
    breakfast: r.breakfast,
    extra_beds: extra,
    extra_bed_fils: extra !== null && extra > 0 ? parseJod(r.extraBedPrice) : null,
    cribs: r.cribs,
    photos: [...r.photos],
    price_fils: parseJod(r.price),
    min_nights: wholeNumber(r.minNights),
    // A price that is not one is sent as -1, so the API names the problem under its box.
    seasons: r.seasons.map((s) => ({ from: s.from, to: s.to, price_fils: parseJod(s.price) ?? -1 })),
  };
}

/** A new room type: one room of it, no extra beds, every other box empty for the provider to fill in. */
export const newRoom = (): RoomDraft => ({
  id: newVersionId(),
  name: '',
  count: '1',
  wholePlace: false,
  bedrooms: '',
  beds: [],
  sleeps: '',
  maxAdults: '',
  size: '',
  features: [],
  breakfast: null,
  extraBeds: '0',
  extraBedPrice: '',
  cribs: false,
  photos: [],
  price: '',
  minNights: '1',
  seasons: [],
});

/** The stay with the room type at `index` written (added at the end when new), or removed (`room` null). */
export function withRoom(d: ListingDraft, index: number, room: RoomDraft | null): ListingDraft {
  const rooms = [...d.stay.rooms];
  if (!room) rooms.splice(index, 1);
  else if (index >= rooms.length) rooms.push(room);
  else rooms[index] = room;
  return { ...d, stay: { ...d.stay, rooms } };
}

/** A stay's times are typed as times of the day, and its age as a whole number, or not at all (Stage F8). */
export const stayTyped = (stay: StayDraft): boolean =>
  [stay.checkInFrom, stay.checkInUntil, stay.checkOutUntil, stay.quietFrom, stay.quietUntil].every(timeOk) &&
  (stay.childrenFromAge.trim() === '' || wholeNumber(stay.childrenFromAge) !== null);

/** The version at `index` as typed: the first from the listing's own boxes. */
export function versionAt(d: ListingDraft, index: number): VersionDraft | null {
  if (index === 0) {
    return {
      id: '',
      name: d.versionName,
      duration: d.duration,
      unit: d.unit,
      price: d.price,
      childPrice: d.childPrice,
      groupSize: d.groupSize,
      startTimes: d.startTimes,
      places: d.places,
      maxGuests: d.maxGuests,
    };
  }
  return d.versions[index - 1] ?? null;
}

/** Every version as typed, the first first. */
export const versionsAt = (d: ListingDraft): VersionDraft[] => [versionAt(d, 0) as VersionDraft, ...d.versions];

/** The form with the version at `index` written (added at the end when new), or removed (`version` null). */
export function withVersion(d: ListingDraft, index: number, version: VersionDraft | null): ListingDraft {
  if (index === 0) {
    if (!version) return d;
    return {
      ...d,
      versionName: version.name,
      duration: version.duration,
      unit: version.unit,
      price: version.price,
      childPrice: version.childPrice,
      groupSize: version.groupSize,
      startTimes: version.startTimes,
      places: version.places,
      maxGuests: version.maxGuests,
    };
  }
  const versions = [...d.versions];
  if (!version) versions.splice(index - 1, 1);
  else if (index - 1 >= versions.length) versions.push(version);
  else versions[index - 1] = version;
  return { ...d, versions };
}

/** A new version: it starts with the first one's length and how its price counts. */
export const newVersion = (d: ListingDraft): VersionDraft => ({
  id: newVersionId(),
  name: '',
  duration: d.duration,
  unit: d.unit,
  price: '',
  childPrice: '',
  groupSize: '',
  startTimes: [],
  places: '',
  maxGuests: '',
});

/** A whole number typed in a box, or null when none or not a whole number. */
export function wholeNumber(text: string): number | null {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) ? value : null;
}

/** The minutes typed, or null when none or not a whole number. */
export const durationOf = (d: ListingDraft): number | null => wholeNumber(d.duration);

/** The booking rules' and the versions' numbers are typed as whole numbers, or not at all. */
export const bookingTyped = (d: ListingDraft): boolean =>
  [
    d.bookUntil,
    d.childAgeFrom,
    d.childAgeTo,
    ...versionsAt(d).flatMap((v) => [v.duration, v.places, v.maxGuests, v.groupSize]),
  ].every((text) => text.trim() === '' || wholeNumber(text) !== null);

/** A start time added to the list (typed as 18:30; 9:30 becomes 09:30), in the order of the day. */
export function withTime(times: readonly string[], typed: string): string[] | null {
  const match = /^(\d{1,2})[:.](\d{2})$/.exec(typed.trim());
  if (!match) return null;
  const time = `${match[1]!.padStart(2, '0')}:${match[2]}`;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? sortTimes([...times, time]) : null;
}

/**
 * The listing as the API takes it; boxes that do not apply to the category are left empty. A Things To Do listing or a
 * tour sends its booking rules, meeting point, places and versions (activityBooking); a transport trip booked in the
 * app its pickup times and rules, its cancellation rule and its trip, and no price of its own: its cheapest vehicle's
 * is its price (Stage F7).
 */
export function inputFromDraft(category: ProviderCategory, d: ListingDraft): ListingInput {
  const rule = LISTING_RULES[category];
  const activity = activityBooking(rule);
  const trips = tripBooked(category, d);
  const booked = activity || trips;
  // The new Driver (Stage H): priced by its routes; booked in its working hours, confirmed at once (the API sets them).
  const routes = routesListing(category, { service: d.trip.service });
  // A place to stay is priced by its room types, and shows check-in and check-out instead of hours (Stage F8).
  const stays = rule.questions === 'stay';
  return {
    name: d.name.trim(),
    description: d.description.trim(),
    // Several types (Part 5): the first is sent as the kind too, as an app made before did.
    kind: rule.kindList ? (rule.manyKinds ? (d.kinds[0] ?? null) : d.kind) : null,
    kinds: rule.kindList && rule.manyKinds ? [...d.kinds] : null,
    lng: d.pin ? d.pin[0] : null,
    lat: d.pin ? d.pin[1] : null,
    phone: d.phone.trim(),
    whatsapp: d.whatsapp.trim() || null,
    website: d.website.trim() || null,
    hours: stays ? null : hoursFromWeek(d.hoursOn, d.week, d.hoursNote),
    price_fils: rule.priceInWords || trips || routes || stays ? null : parseJod(d.price),
    price_unit: rule.priceInWords || trips || routes || stays ? null : d.unit,
    price_info: rule.priceInWords ? d.priceInfo.trim() || null : null,
    duration_min: rule.duration ? durationOf(d) : null,
    included: [...d.included],
    not_included: [...d.notIncluded],
    languages: [...d.languages],
    wheelchair: fromYesNo(d.wheelchair),
    stroller: fromYesNo(d.stroller),
    booking_timing: booked ? d.timing : null,
    start_times: booked && d.timing === 'start_times' ? sortTimes(d.startTimes) : [],
    // A place to stay's last booking for a night (Stage F9): 0 (until check-in closes), 6, 24 or 48 hours.
    book_until_hours: booked ? wholeNumber(d.bookUntil) : stays ? (wholeNumber(d.bookUntil) ?? 0) : null,
    max_guests: activity ? wholeNumber(d.maxGuests) : null,
    instant_confirm: (booked || stays) && d.instantConfirm,
    meeting_point: activity ? d.meetingPoint.trim() || null : null,
    places: activity ? wholeNumber(d.places) : null,
    tour: rule.questions === 'tour' ? answersFromDraft(d.tour) : null,
    experience:
      rule.questions === 'experience'
        ? { ...answersFromDraft(d.experience), venue_info: words(d.experience.venue_info) }
        : null,
    transport: rule.questions === 'transport' ? transportFromDraft(d.trip, d.rides) : null,
    stay: stays ? stayFromDraft(d.stay) : null,
    // A restaurant's answers and menu (Stage F10).
    restaurant: rule.questions === 'restaurant' ? restaurantFromDraft(d.restaurant) : null,
    // A transport trip booked in the app (Stage F7), the new Driver (Stage H, Q337 A) or a place to stay (Stage F9):
    // its cancellation rule (Q156).
    ...(trips || routes || stays ? { cancellation: d.cancellation } : {}),
    // Versions, children and cancellation (Stage F5): a Things To Do listing or a tour only.
    ...(activity
      ? {
          version_name: d.versionName.trim() || null,
          child_price_fils: parseJod(d.childPrice),
          group_size: wholeNumber(d.groupSize),
          child_age_from: wholeNumber(d.childAgeFrom),
          child_age_to: wholeNumber(d.childAgeTo),
          versions: d.versions.length > 0 ? d.versions.map(versionInput) : null,
          cancellation: d.cancellation,
        }
      : {}),
  };
}

/** A further version as the API takes it. */
function versionInput(v: VersionDraft): VersionInput {
  return {
    id: v.id,
    name: v.name.trim(),
    duration_min: wholeNumber(v.duration),
    price_fils: parseJod(v.price),
    price_unit: v.unit,
    child_price_fils: parseJod(v.childPrice),
    group_size: wholeNumber(v.groupSize),
    start_times: sortTimes(v.startTimes),
    places: wholeNumber(v.places),
    max_guests: wholeNumber(v.maxGuests),
  };
}

const words = (value: string | null) => value?.trim() || null;

/** A tour's or a Things To Do listing's answers as sent: words trimmed, empty words not said. */
function answersFromDraft<T extends TourInput>(answers: T): T {
  return {
    ...answers,
    pickup_info: words(answers.pickup_info),
    end_info: words(answers.end_info),
    menu: words(answers.menu),
    stops: answers.stops.map((stop) => ({ ...stop, name: stop.name.trim() })),
  };
}

/** A price (and each version's and child price, Stage F5) is typed as a number, or not at all. */
export const priceTyped = (d: ListingDraft): boolean =>
  [d.price, ...versionsAt(d).flatMap((v) => [v.price, v.childPrice])].every(
    (text) => text.trim() === '' || parseJod(text) !== null,
  );

/** The steps of Add a listing (Q94: photos second, as on Viator), and the boxes each one asks. */
export const ADD_STEPS = ['basics', 'photos', 'details', 'price', 'check'] as const;
/** A tour guide's tour (Stage F3, canvas screen 1): The tour after Details, 6 steps. */
export const TOUR_ADD_STEPS = ['basics', 'photos', 'details', 'tour', 'price', 'check'] as const;
/** A Things To Do listing (Stage F4, canvas screen 1): The experience after Details, 6 steps. */
export const EXPERIENCE_ADD_STEPS = ['basics', 'photos', 'details', 'experience', 'price', 'check'] as const;
/** A transport listing (Stage F7, canvas board 1): The trip after Details, 6 steps. */
export const TRIP_ADD_STEPS = ['basics', 'photos', 'details', 'trip', 'price', 'check'] as const;
/** A place to stay (Stage F8, canvas boards 1 and 2): The stay after Details, then Rooms and prices, 6 steps. */
export const STAY_ADD_STEPS = ['basics', 'photos', 'details', 'stay', 'rooms', 'check'] as const;
/** A restaurant (Stage F10, canvas boards 4 and 5): The restaurant after Details, then Menu and hours, 6 steps. */
export const RESTAURANT_ADD_STEPS = ['basics', 'photos', 'details', 'restaurant', 'menu', 'check'] as const;
/** The new Driver (Stage H, design boards 1 to 9): its 8 steps, then Check and send (rides.ts). */
export const RIDES_ADD_STEPS = RIDES_STEPS;
export type AddStep =
  | RidesStep
  | (typeof RESTAURANT_ADD_STEPS)[number]
  | (typeof TOUR_ADD_STEPS)[number]
  | (typeof EXPERIENCE_ADD_STEPS)[number]
  | (typeof TRIP_ADD_STEPS)[number]
  | (typeof STAY_ADD_STEPS)[number];

/**
 * The steps of Add a listing for the provider's category. A transport listing's follow what it offers (Q336 A): the new
 * Driver's own steps, or a listing not booked in the app as most others (its price and hours, no trip to answer). A
 * trip booked the old way (Stage F7) keeps its steps until it is changed into routes.
 */
export function addStepsOf(category?: ProviderCategory, service?: TransportService | null): readonly AddStep[] {
  if (category && LISTING_RULES[category].questions === 'transport') {
    if (service === 'routes') return RIDES_ADD_STEPS;
    if (service === 'not_booked') return ADD_STEPS;
    return TRIP_ADD_STEPS;
  }
  if (category && LISTING_RULES[category].questions === 'stay') return STAY_ADD_STEPS;
  if (category && LISTING_RULES[category].questions === 'restaurant') return RESTAURANT_ADD_STEPS;
  const answers = answersOf(category);
  return answers === 'tour' ? TOUR_ADD_STEPS : answers === 'experience' ? EXPERIENCE_ADD_STEPS : ADD_STEPS;
}

const STEP_OF_FIELD: Readonly<Record<string, AddStep>> = {
  name: 'basics',
  kind: 'basics',
  kinds: 'basics',
  photos: 'photos',
  description: 'details',
  included: 'details',
  not_included: 'details',
  languages: 'details',
  wheelchair: 'details',
  stroller: 'details',
  // A bookable listing's length is its first version's (Stage F5), asked in Price and booking.
  duration_min: 'price',
  lng: 'details',
  lat: 'details',
  price_fils: 'price',
  price_unit: 'price',
  price_info: 'price',
  hours: 'price',
  phone: 'price',
  whatsapp: 'price',
  website: 'price',
  booking_timing: 'price',
  start_times: 'price',
  book_until_hours: 'price',
  max_guests: 'price',
  instant_confirm: 'price',
  meeting_point: 'price',
  places: 'price',
  version_name: 'price',
  child_price_fils: 'price',
  group_size: 'price',
  versions: 'price',
  child_age_from: 'price',
  child_age_to: 'price',
  cancellation: 'price',
  tour: 'tour',
  experience: 'experience',
  transport: 'trip',
  stay: 'stay',
  restaurant: 'restaurant',
};

/** The new Driver's step that asks a field (Stage H): its contact boxes show with the description when needed. */
const RIDES_STEP_OF_FIELD: Readonly<Record<string, RidesStep>> = {
  'transport.private_rides': 'rides',
  'transport.shared_rides': 'rides',
  'transport.routes': 'routes',
  name: 'vehicle',
  photos: 'vehicle',
  'transport.features': 'features',
  included: 'features',
  not_included: 'features',
  'transport.passengers': 'capacity',
  'transport.large_bags': 'capacity',
  'transport.small_bags': 'capacity',
  languages: 'languages',
  description: 'about',
  phone: 'about',
  whatsapp: 'about',
  website: 'about',
  hours: 'workhours',
  cancellation: 'workhours',
};

/**
 * The step (from 1) that asks a field; a nested field (`hours.periods.0…`, `tour.stops.2.location`) goes by its first
 * part. A Things To Do listing's or a tour's pin is its meeting point, asked with the booking rules in Price and booking
 * (C1); a transport listing's vehicles are asked there too (Stage F7). A transport listing's steps follow its service.
 */
export function stepOfField(
  field: string,
  category?: ProviderCategory,
  service?: TransportService | null,
): number | null {
  const steps = addStepsOf(category, service);
  const first = field.split('.')[0] ?? '';
  if (steps === RIDES_ADD_STEPS) {
    const parts = field.split('.');
    const key = first === 'transport' ? parts.slice(0, 2).join('.') : first;
    const step = RIDES_STEP_OF_FIELD[key];
    return step ? steps.indexOf(step) + 1 : null;
  }
  if (category && activityBooking(LISTING_RULES[category]) && (first === 'lng' || first === 'lat')) {
    return steps.indexOf('price') + 1;
  }
  if (field.startsWith('transport.vehicles') && steps.includes('trip')) return steps.indexOf('price') + 1;
  // A place to stay's room types, and its contact boxes, are on Rooms and prices (Stage F8).
  if (field.startsWith('stay.rooms') && steps.includes('rooms')) return steps.indexOf('rooms') + 1;
  const found = STEP_OF_FIELD[field] ?? STEP_OF_FIELD[first];
  // A restaurant (Stage F10): its menu, hours and contact boxes on Menu and hours; its price in words on The restaurant.
  if (steps.includes('menu')) {
    if (field.startsWith('restaurant.menu') || (found === 'price' && first !== 'price_info')) {
      return steps.indexOf('menu') + 1;
    }
    if (first === 'price_info') return steps.indexOf('restaurant') + 1;
  }
  const step = found === 'price' && !steps.includes('price') && steps.includes('rooms') ? 'rooms' : found;
  const at = step ? steps.indexOf(step) : -1;
  return at >= 0 ? at + 1 : null;
}
