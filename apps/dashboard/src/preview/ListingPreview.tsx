// The live preview beside a listing's steps (Stage F2; Mohamad, 2026-11-18, Q180): the app's listing page (Stage F1)
// in a phone frame, from what is typed, with the saved photos, in the app's dark or light theme. It copies the app's
// three listing pages (experiences, restaurants and places to stay, transport) in the app's own words: when a later
// part changes one of them, it changes this copy too. It opens at the part the current step changes. A tour's answers
// (Stage F3) add chips, The tour and lines in Know before you go, as the app's tour page does; a Things To Do
// listing's (Stage F4) add The experience, and both add Food. Several versions (Stage F5) show a "From" price, the
// lengths from shortest to longest and a Versions part; the cancellation part follows the listing's rule. A transport
// trip (Stage F7, canvas board 4) adds its chips, The trip and its Vehicles, "From" its cheapest vehicle and Book; one
// not booked in the app says so where Book would be. A place to stay (Stage F8, canvas boards 5 and 7) adds its official
// rating, check-in and check-out chips in place of opening hours, "From" its cheapest room per night, its Rooms, what it
// offers and its house rules. The new Driver (Stage H, design board 16) adds its rides, its car's passengers and bags,
// Routes and prices, Features and services and its Working hours, "From" its cheapest whole car (else seat) and Book.
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Accessibility,
  Armchair,
  ArrowLeftRight,
  Baby,
  Backpack,
  BadgeCheck,
  Ban,
  BedDouble,
  CalendarCheck,
  Car,
  Check,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  Gauge,
  Hand,
  Hourglass,
  Languages,
  Leaf,
  LogIn,
  LogOut,
  Luggage,
  MapPin,
  Moon,
  Mountain,
  Navigation,
  PersonStanding,
  Route,
  ShieldCheck,
  Star,
  Ticket,
  UserRound,
  Users,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { HoursInput, LocalizedText, OptionList, OptionLists, RankedCategory, ThemeName } from '@petra-city/shared';
import {
  FULL_REFUND_HOURS,
  TOUR_GUIDE_KIND,
  MAX_TRIP_HOURS,
  WEEK_DAYS,
  aboutDriveMinutes,
  bookingRulesOf,
  cancellationOf,
  childAgesOf,
  formatJod,
  kindListOf,
  leaderWords,
  periodCovers,
  petraDay,
  priceCountOf,
  starsOf,
  ratingShown,
  lowestPrice,
  FREE_CANCELLATION_HOURS,
  stayCancellationOf,
  versionLengths,
  versionsOf,
} from '@petra-city/shared';
import type { Version } from '@petra-city/shared';
import type { StepId, StepType } from '../screens/content/steps.ts';
import type { PreviewTour } from './tour.ts';
import { previewTourOf, sketchPositions } from './tour.ts';
import type { PreviewRoute, PreviewTrip, PreviewVehicle } from './trip.ts';
import { lowestRoutePrice, lowestVehiclePrice, previewTripOf } from './trip.ts';
import type { PreviewRoom, PreviewStay } from './stay.ts';
import { lowestRoomPrice, previewStayOf } from './stay.ts';
import { previewMenu, previewRestaurantOf } from './restaurant.ts';

type Values = Record<string, unknown>;
const en = (value: unknown): string => (value as LocalizedText | null | undefined)?.en ?? '';

/** The parts of the app's page a step changes; the preview opens there. */
type Part =
  'top' | 'title' | 'facts' | 'tour' | 'price' | 'vehicles' | 'rooms' | 'menu' | 'meeting' | 'know' | 'cancel';
const PART_OF_STEP: Readonly<Record<StepId, Part>> = {
  basics: 'title',
  details: 'facts',
  tour: 'tour',
  // A Things To Do listing's answers (Stage F4): its The experience part, where a tour has The tour.
  experience: 'tour',
  // A transport trip's answers (Stage F7): its The trip part; its vehicles open on Price and times.
  trip: 'tour',
  // A place to stay's answers and room types (Stage F8): its house rules and what it offers; its Rooms.
  stay: 'tour',
  rooms: 'rooms',
  // A restaurant's answers (Stage F10): At the restaurant; its menu; its opening hours in Know before you go.
  restaurant: 'tour',
  menu: 'menu',
  hours: 'know',
  price: 'price',
  booking: 'know',
  location: 'meeting',
  photos: 'top',
  publish: 'top',
};

/** A saved photo, with an address only signed-in editors can open. */
export interface PreviewPhoto {
  readonly id: string;
  readonly url: string;
  readonly alt: LocalizedText | null;
}

/** A value of a choice list in Mohamad's words (Q88), else the built-in words, else the value made readable. */
function labelOf(lists: OptionLists | null, list: string, value: unknown, fallback?: string): string {
  const text = String(value ?? '');
  const found = lists?.[list as OptionList]?.find((o) => o.value === text);
  return found?.label ?? fallback ?? text.replaceAll('_', ' ');
}

const wordsOf = (lists: OptionLists | null, list: string, values: unknown): string[] =>
  Array.isArray(values) ? values.map((v) => labelOf(lists, list, v)) : [];

/** "10:00", "10:00 or 18:30", "10:00, 14:00 or 18:30" (as the app says it). */
function timesInWords(times: readonly string[], or: string): string {
  if (times.length <= 1) return times.join('');
  return `${times.slice(0, -1).join(', ')} ${or} ${times[times.length - 1]}`;
}

interface Line {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly hint?: string;
}

function Lines({ lines }: { lines: readonly Line[] }) {
  return (
    <ul className="app-lines">
      {lines.map(({ icon: Icon, title, hint }) => (
        <li key={title}>
          <span className="app-line-icon" aria-hidden="true">
            <Icon size={16} strokeWidth={2} />
          </span>
          <span>
            <span className="app-line-title">{title}</span>
            {hint && <span className="app-line-hint">{hint}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** This week's opening hours, as the app's hours table shows them. */
function HoursTable({ hours }: { hours: HoursInput }) {
  const { t } = useTranslation();
  const today = petraDay(new Date()).monthDay;
  const period = hours.periods.find((p) => periodCovers(p, today)) ?? hours.periods[0];
  if (!period) return null;
  return (
    <table className="app-hours">
      <tbody>
        {WEEK_DAYS.map((day) => {
          const v = period.days[day];
          return (
            <tr key={day}>
              <th scope="row">{t(`structured.day.${day}`)}</th>
              <td>
                {v === null ? t('preview.notKnown') : v === 'closed' ? t('structured.closed') : `${v.open}–${v.close}`}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Whether the tour's own part has anything to show, as the app decides it (Q182: only what is answered). */
const tourShown = (tour: PreviewTour): boolean =>
  tour.stops.length > 0 ||
  tour.end !== null ||
  tour.trailId !== null ||
  (tour.pickup === true && tour.pickupInfo !== '') ||
  tour.pickup === false ||
  tour.transport.length > 0;

/** Whether a Things To Do listing's The experience has anything to show (Stage F4): its own answers or a tour's. */
const experienceShown = (tour: PreviewTour): boolean => tour.ledBy !== null || tour.venue !== null || tourShown(tour);

/** Whether Food has anything to show: food served (its menu and dietary options with it), or none served. */
const foodShown = (tour: PreviewTour): boolean => tour.food !== null;

/** A spot of the tour's sketch, placed by its shares of the sketch's width and height. */
const placed = (p: { x: number; y: number }) => ({ insetInlineStart: `${p.x}%`, top: `${p.y}%` });

/**
 * A tour's own part (Stage F3, canvas screen 4): a sketch of its numbered stops (the app shows them on the district
 * map), the stops in order from the meeting point to the end, Go to where it ends, the trail it follows, its pickup
 * and how visitors get around.
 */
function TourBlock({
  tour,
  meeting,
  trailName,
  lists,
  endAsLine = false,
}: {
  tour: PreviewTour;
  /** The listing has a meeting point (its words or its spot): the stops start there. */
  meeting: { readonly spot: readonly [number, number] | null } | null;
  trailName: string | null;
  lists: OptionLists | null;
  /** Without stops, where it ends is one line rather than a list (a Things To Do listing, Stage F4). */
  endAsLine?: boolean;
}) {
  const { t } = useTranslation();
  const end = tour.end === 'elsewhere' ? tour.endLocation : null;
  const spots = [...(meeting?.spot ? [meeting.spot] : []), ...tour.stops.map((s) => s.location), ...(end ? [end] : [])];
  const at = sketchPositions(spots);
  const first = meeting?.spot ? 1 : 0;
  const endAt = end ? at[at.length - 1] : undefined;
  const transport = wordsOf(lists, 'tour_transport', tour.transport);
  const listed = tour.stops.length > 0 || (tour.end !== null && !endAsLine);
  const endWords =
    tour.end === 'meeting_point'
      ? t('listingPreview.endsMeeting')
      : tour.endInfo
        ? t('listingPreview.endsAt', { words: tour.endInfo })
        : t('listingPreview.endsElsewhere');
  const lines: Line[] = [
    tour.pickup === true && tour.pickupInfo
      ? { icon: Car, title: t('listingPreview.pickupAt', { words: tour.pickupInfo }) }
      : null,
    tour.pickup === false ? { icon: Car, title: t('listingPreview.noPickup') } : null,
    tour.end !== null && !listed ? { icon: Flag, title: endWords } : null,
    transport.length > 0
      ? { icon: PersonStanding, title: t('listingPreview.gettingAround', { list: transport.join(', ') }) }
      : null,
  ].filter((l): l is Line => l !== null);
  return (
    <>
      {spots.length > 0 && (
        <div
          className="app-map app-tour-sketch"
          role="img"
          aria-label={t('listingPreview.tourMap', { count: tour.stops.length })}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polyline points={at.map((p) => `${p.x},${p.y}`).join(' ')} />
          </svg>
          {/* The end first, so a stop close to it stays visible above it. */}
          {endAt && (
            <span className="app-sketch-mark app-sketch-end" style={placed(endAt)}>
              <Flag size={12} strokeWidth={2} />
            </span>
          )}
          {meeting?.spot && at[0] && <span className="app-sketch-mark app-sketch-meeting" style={placed(at[0])} />}
          {tour.stops.map((_, i) => {
            const p = at[first + i];
            return p ? (
              <span key={i} className="app-sketch-mark" style={placed(p)}>
                {i + 1}
              </span>
            ) : null;
          })}
        </div>
      )}
      {listed && (
        <ol className="app-tour-stops">
          {meeting && (
            <li>
              <span className="app-stop-mark app-stop-meeting" aria-hidden="true" />
              <span className="app-strong">{t('listingPreview.meetingPoint')}</span>
            </li>
          )}
          {tour.stops.map((stop, i) => (
            <li key={i}>
              <span className="app-stop-mark" aria-hidden="true">
                {i + 1}
              </span>
              <span className="app-strong">{stop.name}</span>
              {stop.minutes !== null && (
                <span className="app-muted">{t('listingPreview.stopMinutes', { count: stop.minutes })}</span>
              )}
            </li>
          ))}
          {tour.end && (
            <li>
              <span className="app-stop-mark app-stop-end" aria-hidden="true">
                <Flag size={12} strokeWidth={2} />
              </span>
              <span className="app-strong">{endWords}</span>
            </li>
          )}
        </ol>
      )}
      {end && (
        <span className="app-outline">
          <Navigation size={18} strokeWidth={2} aria-hidden="true" />
          {t('listingPreview.goEnd')}
        </span>
      )}
      {tour.trailId && (
        <div className="app-card app-trail">
          <Route size={22} strokeWidth={2} aria-hidden="true" className="app-yes" />
          <span>
            <span className="app-line-hint">{t('listingPreview.followsTrail')}</span>
            <span className="app-line-title">{trailName ?? t('listingPreview.aTrail')}</span>
            <span className="app-line-hint">{t('listingPreview.trailFacts')}</span>
          </span>
          <ChevronRight size={20} strokeWidth={2} aria-hidden="true" className="app-muted" />
        </div>
      )}
      {lines.length > 0 && <Lines lines={lines} />}
    </>
  );
}

/**
 * A Things To Do listing's own part of The experience (Stage F4, canvas screen 4): who leads it, and where it takes
 * place, with Go when it is somewhere else with its pin.
 */
function ExperienceOwn({ tour, lists }: { tour: PreviewTour; lists: OptionLists | null }) {
  const { t } = useTranslation();
  const lines: Line[] = [
    tour.ledBy
      ? {
          icon: UserRound,
          title: t('listingPreview.ledBy', { who: leaderWords(labelOf(lists, 'led_by', tour.ledBy)) }),
        }
      : null,
    tour.venue === 'meeting_point' ? { icon: MapPin, title: t('listingPreview.atMeeting') } : null,
    tour.venue === 'elsewhere' && !tour.venueLocation
      ? { icon: MapPin, title: tour.venueInfo || t('listingPreview.venueElsewhere') }
      : null,
  ].filter((l): l is Line => l !== null);
  return (
    <>
      {lines.length > 0 && <Lines lines={lines} />}
      {tour.venue === 'elsewhere' && tour.venueLocation && (
        <div className="app-venue">
          <p className="app-card-title">{t('listingPreview.venue')}</p>
          <div className="app-map" role="img" aria-label={t('listingPreview.venueMap')}>
            <MapPin size={28} strokeWidth={2} aria-hidden="true" />
          </div>
          {tour.venueInfo && <p className="app-strong">{tour.venueInfo}</p>}
          <span className="app-outline">
            <Navigation size={18} strokeWidth={2} aria-hidden="true" />
            {t('listingPreview.goVenue')}
          </span>
        </div>
      )}
    </>
  );
}

/** Food (Stage F4, canvas screen 4): the sample menu in the provider's words and the dietary options, or none served. */
function FoodBlock({ tour, lists }: { tour: PreviewTour; lists: OptionLists | null }) {
  const { t } = useTranslation();
  const dietary = wordsOf(lists, 'dietary', tour.dietary);
  return (
    <>
      <h4 className="app-section-title">{t('listingPreview.food')}</h4>
      {tour.food === false && <Lines lines={[{ icon: Utensils, title: t('listingPreview.noFood') }]} />}
      {tour.food === true && !tour.menu && dietary.length === 0 && (
        <Lines lines={[{ icon: Utensils, title: t('listingPreview.foodServed') }]} />
      )}
      {tour.menu && (
        <div className="app-card">
          <p className="app-card-title">{t('listingPreview.sampleMenu')}</p>
          <p className="app-menu">{tour.menu}</p>
        </div>
      )}
      {dietary.length > 0 && (
        <Lines lines={[{ icon: Leaf, title: t('listingPreview.dietary', { list: dietary.join(', ') }) }]} />
      )}
    </>
  );
}

export function ListingPreview({
  type,
  page,
  record,
  photos,
  host,
  rating,
  lists,
  theme,
  step,
  trailName = null,
}: {
  type: StepType;
  page: RankedCategory;
  record: Values;
  photos: readonly PreviewPhoto[];
  /** The provider's name, for "Hosted by"; null for Petra City's own listings. */
  host: string | null;
  rating: { readonly count: number; readonly average: number | null } | null;
  lists: OptionLists | null;
  theme: ThemeName;
  step: StepId;
  /** The name of the trail a tour follows (Stage F3), once known. */
  trailName?: string | null;
}) {
  const { t } = useTranslation();
  const screen = useRef<HTMLDivElement>(null);
  // A transport trip (Stage F7): its answers as typed.
  const trip = type === 'amenities' ? previewTripOf(record) : null;
  const tripBooked = trip?.booked ?? false;
  // The new Driver (Stage H): booked in the app on its own routes.
  const routesTrip = trip?.routes ?? false;
  // A place to stay (Stage F8): its answers as typed.
  const stay = page === 'accommodation' ? previewStayOf(record) : null;
  // A restaurant (Stage F10): its answers and menu as typed.
  const food = page === 'restaurants' ? previewRestaurantOf(record) : null;
  // A place to stay's Booking step (Stage F9): its cancellation rule.
  const part: Part =
    step === 'price' && tripBooked
      ? 'vehicles'
      : step === 'price' && routesTrip
        ? 'know'
        : step === 'booking' && (stay || routesTrip)
          ? 'cancel'
          : PART_OF_STEP[step];

  // Open at the part this step changes (the top when the page has no such part).
  useEffect(() => {
    const box = screen.current;
    if (!box) return;
    // A tour's part shows once something in it is answered; until then the preview opens at the chips.
    const target =
      box.querySelector<HTMLElement>(`[data-part="${part}"]`) ??
      (part === 'tour' || part === 'vehicles' || part === 'rooms' || part === 'menu'
        ? box.querySelector<HTMLElement>('[data-part="facts"]')
        : null);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = (behavior: ScrollBehavior) =>
      box.scrollTo({ top: target ? Math.max(0, target.offsetTop - 12) : 0, behavior });
    go(still ? 'auto' : 'smooth');
    // A page opened at this step (a link or a reload): its photos load after this and push the part down.
    const again = () => go('auto');
    box.addEventListener('load', again, true);
    const stop = window.setTimeout(() => box.removeEventListener('load', again, true), 2000);
    return () => {
      window.clearTimeout(stop);
      box.removeEventListener('load', again, true);
    };
  }, [part]);

  const experience = type === 'activities';
  const restaurant = page === 'restaurants';
  const lengthOf = (minutes: number) => {
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    if (h === 0) return t('listingPreview.minutes', { m });
    return m === 0 ? t('listingPreview.hours', { h }) : t('listingPreview.hoursMinutes', { h, m });
  };
  const current = (name: Part) => (name === part && part !== 'top' ? { 'data-current': 'true' } : {});

  // The kind (eyebrow): an experience's kind; a place's category and types; a service's type and types.
  const kindList =
    type === 'places' ? kindListOf('places', String(record.category)) : kindListOf('amenities', 'transport');
  const types = Array.isArray(record.kinds) ? (record.kinds as string[]) : [];
  const eyebrow = experience
    ? record.kind === TOUR_GUIDE_KIND
      ? t('listingPreview.guidedTour')
      : labelOf(lists, 'activity_kind', record.kind, t('listingPreview.experience'))
    : `${
        type === 'places'
          ? labelOf(lists, 'place_category', record.category, t(`options.place_category.${String(record.category)}`))
          : labelOf(lists, 'amenity_type', record.type, t(`options.amenity_type.${String(record.type)}`))
      }${kindList ? types.map((k) => ` · ${labelOf(lists, kindList, k)}`).join('') : ''}${
        // The new Driver (design board 16): "Transportation · Private and shared rides".
        trip && routesTrip && (trip.privateRides || trip.sharedRides)
          ? ` · ${t(`listingPreview.rides.${trip.privateRides && trip.sharedRides ? 'both' : trip.privateRides ? 'private' : 'shared'}`)}`
          : ''
      }`;
  const title = en(experience ? record.title : record.name);

  // A tour's answers on a tour guide's tour (Stage F3), a Things To Do listing's on every other experience (Stage F4).
  const own = experience && record.kind !== TOUR_GUIDE_KIND;
  const tour = experience ? previewTourOf(record, own ? 'experience' : 'tour') : null;
  const tourChips: Line[] = tour
    ? [
        tour.private !== null
          ? { icon: Users, title: tour.private ? t('listingPreview.private') : t('listingPreview.shared') }
          : null,
        // How visitors take part (Q190): "Hands-on" when they do it themselves, at least in part.
        tour.participation === 'hands_on' || tour.participation === 'both'
          ? { icon: Hand, title: t('listingPreview.handsOn') }
          : null,
        tour.participation === 'watch' ? { icon: Eye, title: t('listingPreview.demonstration') } : null,
        tour.pickup === true ? { icon: Car, title: t('listingPreview.pickup') } : null,
        tour.ticket === true ? { icon: Ticket, title: t('listingPreview.ticket') } : null,
      ].filter((c): c is Line => c !== null)
    : [];
  const tourKnow: Line[] = tour
    ? [
        tour.fitness
          ? {
              icon: Gauge,
              title: t('listingPreview.fitness', {
                level: labelOf(lists, 'fitness', tour.fitness, t(`listingPreview.level.${tour.fitness}`)),
              }),
            }
          : null,
        tour.uneven === true ? { icon: Mountain, title: t('listingPreview.uneven') } : null,
        tour.uneven === false ? { icon: Mountain, title: t('listingPreview.even') } : null,
        tour.afterDark === true ? { icon: Moon, title: t('listingPreview.afterDark') } : null,
        tour.ticket === false ? { icon: Ticket, title: t('listingPreview.noTicket') } : null,
        tour.bring.length > 0
          ? {
              icon: Backpack,
              title: t('listingPreview.bring', { list: wordsOf(lists, 'bring_item', tour.bring).join(', ') }),
            }
          : null,
        tour.notSuitable.length > 0
          ? {
              icon: Ban,
              title: t('listingPreview.notSuitable', {
                list: wordsOf(lists, 'not_suitable', tour.notSuitable).join(', '),
              }),
            }
          : null,
      ].filter((l): l is Line => l !== null)
    : [];

  // A trip's chips (canvas board 4): its service, both ways, how long it drives or how many hours.
  const about = (minutes: number) => t('listingPreview.about', { time: lengthOf(aboutDriveMinutes(minutes)) });
  // The new Driver's chips (design board 16): passengers, bags, and a shared seat's bags.
  const bags = trip && trip.largeBags !== null && trip.smallBags !== null ? trip.largeBags + trip.smallBags : null;
  const routeChips: Line[] =
    trip && routesTrip
      ? [
          trip.passengers !== null
            ? { icon: Users, title: t('listingPreview.passengers', { count: trip.passengers }) }
            : null,
          bags !== null && trip.largeBags !== null && trip.smallBags !== null
            ? {
                icon: Luggage,
                title: t('listingPreview.bags', { count: bags, large: trip.largeBags, small: trip.smallBags }),
              }
            : null,
          trip.sharedRides &&
          trip.passengers !== null &&
          bags !== null &&
          trip.largeBags !== null &&
          trip.smallBags !== null
            ? {
                icon: Luggage,
                title: t('listingPreview.seatBags', {
                  large: Math.ceil(trip.largeBags / trip.passengers),
                  small: Math.ceil(trip.smallBags / trip.passengers),
                }),
              }
            : null,
        ].filter((c): c is Line => c !== null)
      : [];
  const tripChips: Line[] =
    trip && !routesTrip
      ? [
          trip.service ? { icon: Car, title: t(`listingPreview.service.${trip.service}`) } : null,
          trip.service === 'one_way' && trip.bothWays
            ? { icon: ArrowLeftRight, title: t('listingPreview.bothWays') }
            : null,
          (trip.service === 'one_way' || trip.service === 'return') && trip.driveMin !== null
            ? { icon: Clock, title: about(trip.driveMin) }
            : null,
          trip.service === 'by_hour'
            ? {
                icon: Clock,
                title: t('listingPreview.hoursRange', {
                  from: Math.min(trip.minHours ?? 1, MAX_TRIP_HOURS),
                  to: MAX_TRIP_HOURS,
                }),
              }
            : null,
          trip.service === 'full_day' && trip.dayHours !== null
            ? { icon: Clock, title: t('listingPreview.dayOf', { count: trip.dayHours }) }
            : null,
        ].filter((c): c is Line => c !== null)
      : [];

  const languages = wordsOf(lists, 'language', record.languages);
  // Its versions (Stage F5): one looks as before; several show "From", a length range and their own part.
  const versions = experience ? versionsOf(record) : [];
  const several = versions.length > 1;
  const lengths = versionLengths(versions);
  const lengthWords = lengthOf;
  const shortest = lengths.length > 0 ? Math.min(...lengths) : null;
  const longest = lengths.length > 0 ? Math.max(...lengths) : null;
  const unitWords = (u: string) => labelOf(lists, 'price_unit', u, t(`options.price_unit.${u}`, { defaultValue: u }));
  const cancellation = cancellationOf(record);
  // A place to stay booked in the app (Stage F9): once it has check-in and check-out and a priced room type; its own
  // rule, up to 14 days before check-in (Q156).
  const stayBooked =
    stay !== null &&
    stay.checkInFrom !== null &&
    stay.checkOutUntil !== null &&
    stay.rooms.some((r) => r.price !== null);
  const stayRule = stayBooked ? stayCancellationOf(record) : null;
  const stayFreeHours = stayRule ? FREE_CANCELLATION_HOURS[stayRule] : null;
  // A restaurant's chips (Stage F10, canvas board 2): its price level, meals, first dietary option and first feature.
  const foodChips: Line[] = food
    ? [
        food.priceLevel ? { icon: Wallet, title: t(`restaurant.levels.${food.priceLevel}`) } : null,
        food.meals.length > 0 ? { icon: Utensils, title: wordsOf(lists, 'meal', food.meals).join(' · ') } : null,
        food.dietary.length > 0 ? { icon: Leaf, title: wordsOf(lists, 'dietary', food.dietary)[0] ?? '' } : null,
        food.features.length > 0
          ? { icon: Armchair, title: wordsOf(lists, 'restaurant_feature', food.features)[0] ?? '' }
          : null,
      ].filter((c): c is Line => c !== null)
    : [];
  // At the restaurant (canvas board 2): what it serves and what visitors find there, each line once answered.
  const foodFacts: [string, string][] = food
    ? (
        [
          food.meals.length > 0 ? ['meals', wordsOf(lists, 'meal', food.meals).join(', ')] : null,
          food.dietary.length > 0 ? ['dietary', wordsOf(lists, 'dietary', food.dietary).join(', ')] : null,
          food.features.length > 0
            ? ['features', wordsOf(lists, 'restaurant_feature', food.features).join(', ')]
            : null,
          food.alcohol ? ['alcohol', t(`restaurant.alcoholValues.${food.alcohol}`)] : null,
          food.reservations ? ['reservations', t(`restaurant.reservationsValues.${food.reservations}`)] : null,
        ] as ([string, string] | null)[]
      ).filter((f): f is [string, string] => f !== null)
    : [];
  const menuShown = food ? previewMenu(food) : null;
  const menuPriced = menuShown?.sections.some((s) => s.dishes.some((d) => d.price !== null)) ?? false;
  const chips: Line[] = [
    experience && shortest !== null && longest !== null
      ? {
          icon: Clock,
          title:
            shortest === longest
              ? lengthWords(shortest)
              : t('listingPreview.lengthRange', { from: lengthWords(shortest), to: lengthWords(longest) }),
        }
      : null,
    ...tourChips,
    ...tripChips,
    ...routeChips,
    ...foodChips,
    stay?.checkInFrom
      ? {
          icon: LogIn,
          title: stay.checkInUntil
            ? t('listingPreview.checkInRange', { from: stay.checkInFrom, until: stay.checkInUntil })
            : t('listingPreview.checkInFrom', { from: stay.checkInFrom }),
        }
      : null,
    stay?.checkOutUntil ? { icon: LogOut, title: t('listingPreview.checkOut', { until: stay.checkOutUntil }) } : null,
    record.instant_confirm === true && (!trip || tripBooked) && !routesTrip
      ? { icon: ShieldCheck, title: t('listingPreview.instant') }
      : null,
    (((experience && bookingRulesOf(record)?.places != null) || tripBooked) && cancellation === 'free_24h') ||
    stayFreeHours != null
      ? { icon: CalendarCheck, title: t('listingPreview.freeCancel') }
      : null,
    languages.length > 0 ? { icon: Languages, title: languages.join(', ') } : null,
    record.wheelchair === true ? { icon: Accessibility, title: t('listingPreview.wheelchair') } : null,
    record.stroller === true ? { icon: Baby, title: t('listingPreview.stroller') } : null,
  ].filter((c): c is Line => c !== null);

  // The price: a restaurant's range in words (Q83), else the amount and what it is for; with several versions, the
  // lowest (Q201).
  const lowest = several ? lowestPrice(versions) : null;
  const fils = lowest ? lowest.fils : typeof record.price_fils === 'number' ? record.price_fils : null;
  const unit = lowest
    ? lowest.unit
    : typeof record.price_unit === 'string' && record.price_unit !== ''
      ? record.price_unit
      : null;
  // A trip booked in the app: "From" its cheapest vehicle, per vehicle or per hour (Q201).
  const tripFils = trip && tripBooked ? lowestVehiclePrice(trip) : null;
  // The new Driver: "From" its cheapest whole car, else its cheapest seat.
  const routeFils = trip && routesTrip ? lowestRoutePrice(trip) : null;
  // A place to stay with its room types: "From" the cheapest per night (Q225); without them, its old price.
  const roomFils = stay ? lowestRoomPrice(stay) : null;
  const price =
    roomFils !== null
      ? { amount: t('listingPreview.fromAmount', { amount: formatJod(roomFils) }), unit: t('listingPreview.perNight') }
      : routesTrip
        ? routeFils
          ? {
              amount: t('listingPreview.fromAmount', { amount: formatJod(routeFils.fils) }),
              unit: routeFils.seat ? t('listingPreview.perSeat') : t('listingPreview.perCar'),
            }
          : null
        : tripBooked
          ? tripFils !== null
            ? {
                amount: t('listingPreview.fromAmount', { amount: formatJod(tripFils) }),
                unit: trip?.service === 'by_hour' ? t('listingPreview.perHour') : t('listingPreview.perVehicle'),
              }
            : null
          : restaurant
            ? en(record.price_info)
              ? { amount: t('listingPreview.priceRange', { range: en(record.price_info) }), unit: null }
              : null
            : fils !== null && unit
              ? {
                  amount: t(lowest ? 'listingPreview.fromAmount' : 'listingPreview.amount', {
                    amount: formatJod(fils),
                  }),
                  unit: unitWords(unit),
                }
              : null;
  const ages = childAgesOf(record);
  const anyTime = record.booking_timing === 'opening_hours';

  const lead = type === 'places' ? en(record.summary) : '';
  const text = en(experience || type === 'places' ? record.description : record.notes);
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());
  const long = text.length > 320;
  // A place to stay doesn't show what is included (Q229): its facilities, room features and breakfast say it.
  // Nor does a restaurant (Stage F10): its features and menu say it.
  const included = page === 'accommodation' || restaurant ? [] : wordsOf(lists, 'included_item', record.included);
  const notIncluded =
    page === 'accommodation' || restaurant ? [] : wordsOf(lists, 'included_item', record.not_included);
  const location = Array.isArray(record.location) ? record.location : null;
  // A place to stay shows check-in and check-out instead of its opening hours (Q227).
  const hours = page === 'accommodation' ? null : ((record.hours as HoursInput | null | undefined) ?? null);
  const rules = experience ? bookingRulesOf(record) : null;
  const cannotJoin: Line[] = [
    record.wheelchair === false ? { icon: Accessibility, title: t('listingPreview.noWheelchair') } : null,
    record.stroller === false ? { icon: Baby, title: t('listingPreview.noStroller') } : null,
  ].filter((l): l is Line => l !== null);
  const know: Line[] = rules
    ? [
        ...tourKnow,
        rules.timing === 'start_times' && rules.start_times.length > 0
          ? {
              icon: Clock,
              title: t('listingPreview.startsAt', { times: timesInWords(rules.start_times, t('listingPreview.or')) }),
              hint: t('listingPreview.startsHint'),
            }
          : { icon: Clock, title: t('listingPreview.openingHours') },
        ...(rules.book_until_hours !== null
          ? [{ icon: Hourglass, title: t('listingPreview.until', { count: rules.book_until_hours }) }]
          : []),
        ...(rules.max_guests !== null
          ? [{ icon: Users, title: t('listingPreview.guests', { count: rules.max_guests }) }]
          : []),
        rules.instant_confirm
          ? { icon: ShieldCheck, title: t('listingPreview.instant') }
          : { icon: ShieldCheck, title: t('listingPreview.provider'), hint: t('listingPreview.providerHint') },
        ...cannotJoin,
      ]
    : // A tour without booking rules still shows its answers there (Stage F3), as the app does.
      tourKnow.length > 0
      ? [...tourKnow, ...cannotJoin]
      : [];
  const bookable = rules !== null && rules.places !== null;
  const photo = ((record.gallery as string[] | undefined) ?? [])
    .map((id) => photos.find((p) => p.id === id))
    .find((p) => p !== undefined);

  return (
    <div className="phone-bezel listing-phone">
      <div className="phone-screen" data-theme={theme} ref={screen}>
        <div className="app-hero" data-part="top">
          {photo ? (
            <img src={photo.url} alt={en(photo.alt)} />
          ) : (
            <div className="app-hero-empty">{t('listingPreview.noPhoto')}</div>
          )}
        </div>
        <div className="app-body">
          <div className="app-block" data-part="title" {...current('title')}>
            <p className="app-eyebrow">{eyebrow}</p>
            <h3 className="app-title">{title || t('list.untitled')}</h3>
            {page === 'accommodation' && typeof record.official_rating === 'string' && (
              <p className="app-rating">
                {t('listingPreview.officialRating')}{' '}
                {starsOf(record.official_rating) !== null ? (
                  <span
                    className="app-stars"
                    role="img"
                    aria-label={t('listingPreview.stars', { count: starsOf(record.official_rating) ?? 0 })}
                  >
                    {'★'.repeat(starsOf(record.official_rating) ?? 0)}
                  </span>
                ) : (
                  <span className="app-strong">{labelOf(lists, 'official_rating', record.official_rating)}</span>
                )}
              </p>
            )}
            {rating && rating.average !== null && ratingShown(rating.count) && (
              <p className="app-rating">
                <Star size={16} strokeWidth={2} aria-hidden="true" />
                {t('listingPreview.rating', { average: rating.average.toFixed(1), count: rating.count })}
              </p>
            )}
            {record.recommended === true && (
              <p className="app-pick">
                <BadgeCheck size={16} strokeWidth={2} aria-hidden="true" />
                {t('listingPreview.recommended')}
              </p>
            )}
            {experience && !host && typeof record.provider === 'string' && record.provider !== '' && (
              <p className="app-strong">{record.provider}</p>
            )}
          </div>

          <div className="app-block" data-part="facts" {...current('facts')}>
            {chips.length > 0 && (
              <ul className="app-chips">
                {chips.map(({ icon: Icon, title: label }) => (
                  <li key={label}>
                    <Icon size={16} strokeWidth={2} aria-hidden="true" />
                    {label}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="app-block" data-part="price" {...current('price')}>
            {price && (
              <p className="app-price">
                <span className="app-price-amount">{price.amount}</span>
                {price.unit && <span className="app-muted">{price.unit}</span>}
              </p>
            )}
          </div>

          {host && (
            <div className="app-card app-host">
              <span className="app-muted">{t('listingPreview.hostedBy')}</span>
              <strong>{host}</strong>
            </div>
          )}

          {several && (
            <section className="app-section" data-part="versions">
              <h4 className="app-section-title">{t('listingPreview.versions')}</h4>
              <p className="app-muted">{t('listingPreview.versionsHint')}</p>
              {versions.map((v, i) => (
                <VersionCard
                  key={v.id ?? 'first'}
                  version={v}
                  index={i}
                  length={v.duration_min ? lengthWords(v.duration_min) : null}
                  unit={v.price_unit ? unitWords(v.price_unit) : null}
                  ages={ages}
                  anyTime={anyTime}
                />
              ))}
            </section>
          )}

          {trip && trip.service !== null && trip.service !== 'not_booked' && !routesTrip && (
            <section className="app-section" data-part="tour" {...current('tour')}>
              <h4 className="app-section-title">{t('listingPreview.theTrip')}</h4>
              <TripBlock trip={trip} about={about} />
            </section>
          )}

          {trip && routesTrip && (
            <section className="app-section" data-part="tour" {...current('tour')}>
              <h4 className="app-section-title">{t('listingPreview.routes')}</h4>
              <p className="app-muted">{t('listingPreview.routesHint')}</p>
              {trip.routeList.length === 0 ? (
                <p className="app-muted">{t('listingPreview.noRoutes')}</p>
              ) : (
                trip.routeList.map((r) => <RouteCard key={r.id} route={r} trip={trip} length={lengthOf} />)
              )}
            </section>
          )}

          {trip && tripBooked && trip.vehicles.length > 0 && (
            <section className="app-section" data-part="vehicles" {...current('vehicles')}>
              <h4 className="app-section-title">{t('listingPreview.vehicles')}</h4>
              {trip.vehicles.map((v, i) => (
                <VehicleCard key={v.id} vehicle={v} index={i} trip={trip} />
              ))}
            </section>
          )}

          {stay && stay.rooms.length > 0 && (
            <section className="app-section" data-part="rooms" {...current('rooms')}>
              <h4 className="app-section-title">{t('listingPreview.rooms')}</h4>
              <p className="app-muted">{t('listingPreview.roomsHint')}</p>
              {stay.rooms.map((r, i) => (
                <RoomCard key={r.id} room={r} index={i} lists={lists} />
              ))}
            </section>
          )}

          {food && menuShown && menuShown.sections.length > 0 && (
            <section className="app-section" data-part="menu" {...current('menu')}>
              <h4 className="app-section-title">{t('listingPreview.menu')}</h4>
              {food.tax && menuPriced && <p className="app-muted">{t(`listingPreview.menuTax.${food.tax}`)}</p>}
              <div className="app-card app-menu">
                {menuShown.sections.map((s, i) => (
                  <div key={i} className="app-menu-section">
                    <p className="app-menu-title">{s.name}</p>
                    {s.dishes.map((d, j) => (
                      <div key={j} className="app-menu-dish">
                        <p className="app-menu-line">
                          <span className="app-strong">{d.name}</span>
                          {d.price !== null && <span>{formatJod(d.price)}</span>}
                        </p>
                        {d.description && <p className="app-muted">{d.description}</p>}
                        {d.dietary.length > 0 && (
                          <p className="app-menu-tags">{wordsOf(lists, 'dietary', d.dietary).join(' · ')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              {menuShown.more && (
                <span className="app-outline">{t('listingPreview.fullMenu', { count: menuShown.total })}</span>
              )}
            </section>
          )}

          {(lead || paragraphs.length > 0) && (
            <section className="app-section">
              <h4 className="app-section-title">{t('listingPreview.overview')}</h4>
              {lead && <p className="app-strong">{lead}</p>}
              {(long ? paragraphs.slice(0, 1) : paragraphs).map((p, i) => (
                <p key={i} className={long ? 'app-clamp' : undefined}>
                  {p}
                </p>
              ))}
              {long && <span className="app-link">{t('listingPreview.readMore')}</span>}
            </section>
          )}

          {tour && (own ? experienceShown(tour) : tourShown(tour)) && (
            <section className="app-section" data-part="tour" {...current('tour')}>
              <h4 className="app-section-title">
                {own ? t('listingPreview.theExperience') : t('listingPreview.tour')}
              </h4>
              {own && <ExperienceOwn tour={tour} lists={lists} />}
              {tourShown(tour) && (
                <TourBlock
                  tour={tour}
                  meeting={
                    location || en(record.meeting_point)
                      ? { spot: location ? [Number(location[0]), Number(location[1])] : null }
                      : null
                  }
                  trailName={trailName}
                  lists={lists}
                  endAsLine={own}
                />
              )}
            </section>
          )}

          {stay && (stay.facilities.length > 0 || stayRules(stay).length > 0) && (
            <section className="app-section" data-part="tour" {...current('tour')}>
              {stay.facilities.length > 0 && (
                <>
                  <h4 className="app-section-title">{t('listingPreview.offers')}</h4>
                  <ul className="app-included">
                    {wordsOf(lists, 'facility', stay.facilities).map((item) => (
                      <li key={item}>
                        <Check size={18} strokeWidth={2} aria-hidden="true" className="app-yes" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {stayRules(stay).length > 0 && (
                <div className="app-card">
                  <p className="app-card-title">{t('listingPreview.houseRules')}</p>
                  <dl className="app-rules">
                    {stayRules(stay).map(([key, value]) => (
                      <div key={key}>
                        <dt className="app-muted">{t(`listingPreview.rule.${key}`)}</dt>
                        <dd>{value(t)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>
          )}

          {food && foodFacts.length > 0 && (
            <section className="app-section" data-part="tour" {...current('tour')}>
              <h4 className="app-section-title">{t('listingPreview.atRestaurant')}</h4>
              <div className="app-card">
                <dl className="app-rules">
                  {foodFacts.map(([key, value]) => (
                    <div key={key}>
                      <dt className="app-muted">{t(`listingPreview.restaurantFacts.${key}`)}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </section>
          )}

          {tour && foodShown(tour) && (
            <section className="app-section">
              <FoodBlock tour={tour} lists={lists} />
            </section>
          )}

          {trip && routesTrip && trip.features.length > 0 && (
            <section className="app-section">
              <h4 className="app-section-title">{t('listingPreview.vehicleFeatures')}</h4>
              <ul className="app-included">
                {wordsOf(lists, 'vehicle_feature', trip.features).map((item) => (
                  <li key={item}>
                    <Check size={18} strokeWidth={2} aria-hidden="true" className="app-yes" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {included.length + notIncluded.length > 0 && (
            <section className="app-section">
              <h4 className="app-section-title">{t('listingPreview.included')}</h4>
              <ul className="app-included">
                {included.map((item) => (
                  <li key={`in:${item}`}>
                    <Check size={18} strokeWidth={2} aria-hidden="true" className="app-yes" />
                    {item}
                  </li>
                ))}
                {notIncluded.map((item) => (
                  <li key={`out:${item}`} className="app-muted">
                    <X size={18} strokeWidth={2} aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {experience && location && (
            <section className="app-section" data-part="meeting" {...current('meeting')}>
              <h4 className="app-section-title">{t('listingPreview.meetingPoint')}</h4>
              <div className="app-map" role="img" aria-label={t('listingPreview.map')}>
                <MapPin size={28} strokeWidth={2} aria-hidden="true" />
              </div>
              {en(record.meeting_point) && <p className="app-strong">{en(record.meeting_point)}</p>}
              <span className="app-outline">{t('listingPreview.goMeeting')}</span>
            </section>
          )}

          {experience && know.length > 0 && (
            <div className="app-card" data-part="know" {...current('know')}>
              <p className="app-card-title">{t('listingPreview.knowBefore')}</p>
              <Lines lines={know} />
            </div>
          )}

          {experience && hours && (
            <div className="app-card">
              <HoursTable hours={hours} />
            </div>
          )}

          {!experience && (hours || cannotJoin.length > 0 || typeof record.official_url === 'string') && (
            <section className="app-section" data-part="know" {...(routesTrip ? current('know') : {})}>
              <h4 className="app-section-title">
                {routesTrip ? t('listingPreview.workingHours') : t('listingPreview.knowBefore')}
              </h4>
              {hours && (
                <div className="app-card">
                  <HoursTable hours={hours} />
                </div>
              )}
              {cannotJoin.length > 0 && (
                <div className="app-card">
                  <p className="app-card-title">{t('listingPreview.whoCanJoin')}</p>
                  <Lines lines={cannotJoin} />
                </div>
              )}
              {typeof record.official_url === 'string' && (
                <span className="app-link">{t('listingPreview.officialSite')}</span>
              )}
            </section>
          )}

          {(rules || tripBooked || routesTrip || stayBooked) && (
            <section className="app-section" data-part="cancel" {...current('cancel')}>
              <h4 className="app-section-title">{t('listingPreview.cancellation')}</h4>
              <div className="app-card">
                <Lines
                  lines={[
                    stayRule && stayFreeHours != null
                      ? {
                          icon: CalendarCheck,
                          title: t('listingPreview.stayFreeCancellation', { count: stayFreeHours / 24 }),
                          hint: t('listingPreview.stayCancellationHint'),
                        }
                      : (stayRule ? stayRule : cancellation) === 'non_refundable'
                        ? {
                            icon: Ban,
                            title: t('listingPreview.nonRefundable'),
                            hint: t('listingPreview.nonRefundableHint'),
                          }
                        : {
                            icon: CalendarCheck,
                            title: t('listingPreview.freeCancellation', { count: FULL_REFUND_HOURS }),
                            hint: t('listingPreview.cancellationHint'),
                          },
                  ]}
                />
              </div>
            </section>
          )}
        </div>

        {trip ? (
          // A transport listing (canvas board 4): its price and Book; not booked in the app, its price, those words and
          // Go when it has a pin, as its page has today. A trip's places are words: no Go.
          <div className="app-action-bar app-book-bar">
            {price && (
              <span className="app-book-price">
                <span className="app-strong">{price.amount}</span>
                {price.unit && <span className="app-muted">{price.unit}</span>}
              </span>
            )}
            {tripBooked || routesTrip ? (
              <span className="app-go">{t('listingPreview.book')}</span>
            ) : (
              <>
                <span className="app-muted app-not-booked">{t('listingPreview.notBooked')}</span>
                {location !== null && <span className="app-go">{t('listingPreview.go')}</span>}
              </>
            )}
          </div>
        ) : (
          (experience ? bookable || typeof record.booking_url === 'string' : stayBooked || location !== null) && (
            <div className="app-action-bar app-book-bar">
              {((experience && bookable) || stayBooked) && price && (
                <span className="app-book-price">
                  <span className="app-strong">{price.amount}</span>
                  {price.unit && <span className="app-muted">{price.unit}</span>}
                </span>
              )}
              {/* A place to stay booked in the app (Stage F9, canvas board 9): its dates first. */}
              <span className="app-go">
                {experience
                  ? t('listingPreview.book')
                  : stayBooked
                    ? t('listingPreview.chooseDates')
                    : t('listingPreview.go')}
              </span>
            </div>
          )
        )}
      </div>
    </div>
  );
}

/** One of the new Driver's routes (design board 16): "A → B", its prices and the time it takes. */
function RouteCard({
  route,
  trip,
  length,
}: {
  route: PreviewRoute;
  trip: PreviewTrip;
  length: (minutes: number) => string;
}) {
  const { t } = useTranslation();
  return (
    <div className="app-card app-route">
      <p className="app-card-title">{t('listingPreview.routeName', { from: route.from, to: route.to })}</p>
      <ul className="app-chips">
        {trip.privateRides && route.car !== null && (
          <li>
            <Car size={16} strokeWidth={2} aria-hidden="true" />
            {t('listingPreview.wholeCar', { amount: formatJod(route.car) })}
          </li>
        )}
        {trip.sharedRides && route.seat !== null && (
          <li>
            <Users size={16} strokeWidth={2} aria-hidden="true" />
            {t('listingPreview.oneSeat', { amount: formatJod(route.seat) })}
          </li>
        )}
        {route.minutes !== null && (
          <li>
            <Clock size={16} strokeWidth={2} aria-hidden="true" />
            {length(route.minutes)}
          </li>
        )}
      </ul>
    </div>
  );
}

/**
 * A trip's own part (Stage F7, canvas board 4): its two ends or its area, then how it goes in words (both ways, the way
 * back, the hours) with the drive time rounded ("about 3 h").
 */
function TripBlock({ trip, about }: { trip: PreviewTrip; about: (minutes: number) => string }) {
  const { t } = useTranslation();
  const transfer = trip.service === 'one_way' || trip.service === 'return';
  const drive = trip.driveMin !== null ? about(trip.driveMin) : null;
  // How it goes, then the drive time rounded: "About 3 h each way." (both ways and a return), "About 3 h." (one way).
  const how =
    trip.service === 'one_way'
      ? t(trip.bothWays ? 'listingPreview.tripBothWays' : 'listingPreview.tripOneWay')
      : trip.service === 'return'
        ? t('listingPreview.tripReturn')
        : trip.service === 'by_hour'
          ? t('listingPreview.tripByHour', { from: Math.min(trip.minHours ?? 1, MAX_TRIP_HOURS), to: MAX_TRIP_HOURS })
          : trip.dayHours !== null
            ? t('listingPreview.tripFullDay', { count: trip.dayHours })
            : t('listingPreview.tripFullDayOnly');
  const eachWay = trip.service === 'return' || (trip.service === 'one_way' && trip.bothWays);
  const line = [
    how,
    transfer && drive ? t(eachWay ? 'listingPreview.eachWay' : 'listingPreview.driveIs', { time: drive }) : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <>
      {transfer && (trip.from || trip.to) && (
        <div className="app-card app-trip">
          {trip.from && (
            <p>
              <span className="app-muted">{t('listingPreview.from')}</span>
              <span className="app-strong">{trip.from}</span>
            </p>
          )}
          {trip.to && (
            <p>
              <span className="app-muted">{t('listingPreview.to')}</span>
              <span className="app-strong">{trip.to}</span>
            </p>
          )}
        </div>
      )}
      {!transfer && trip.area && (
        <div className="app-card app-trip">
          <p>
            <span className="app-muted">{t('listingPreview.pickupArea')}</span>
            <span className="app-strong">{trip.area}</span>
          </p>
        </div>
      )}
      <p className="app-muted">{line}</p>
    </>
  );
}

/** One vehicle (Stage F7, canvas board 4): its name and price, then its passengers and bags, child seats and comfort. */
type T = ReturnType<typeof useTranslation>['t'];

/** A place to stay's house rules as the app lists them (canvas board 5), each with its words. */
function stayRules(stay: PreviewStay): [string, (t: T) => string][] {
  const rules: [string, (t: T) => string][] = [];
  const checkIn = stay.checkInFrom;
  if (checkIn) {
    rules.push([
      'checkIn',
      (t) => (stay.checkInUntil ? `${checkIn}–${stay.checkInUntil}` : t('listingPreview.fromTime', { time: checkIn })),
    ]);
  }
  if (stay.checkOutUntil) rules.push(['checkOut', (t) => t('listingPreview.untilTime', { time: stay.checkOutUntil })]);
  if (stay.children) {
    rules.push([
      'children',
      (t) => t(`listingPreview.children.${stay.children}`, { age: stay.childrenFromAge ?? '—' }),
    ]);
  }
  if (stay.pets) rules.push(['pets', (t) => t(`listingPreview.pets.${stay.pets}`)]);
  if (stay.smoking) rules.push(['smoking', (t) => t(`listingPreview.smoking.${stay.smoking}`)]);
  if (stay.parties) rules.push(['parties', (t) => t(`listingPreview.parties.${stay.parties}`)]);
  if (stay.quietFrom && stay.quietUntil) rules.push(['quiet', () => `${stay.quietFrom}–${stay.quietUntil}`]);
  return rules;
}

/** One room type on the page (Stage F8, canvas board 5): its name, who fits, beds, breakfast and price per night. */
function RoomCard({ room, index, lists }: { room: PreviewRoom; index: number; lists: OptionLists | null }) {
  const { t } = useTranslation();
  const fits = [
    room.wholePlace ? t('listingPreview.wholePlace', { count: room.bedrooms ?? 0 }) : null,
    room.sleeps !== null ? t('listingPreview.sleeps', { count: room.sleeps }) : null,
    room.maxAdults !== null ? t('listingPreview.maxAdults', { count: room.maxAdults }) : null,
  ].filter(Boolean);
  const beds = room.beds.map((b) =>
    t('listingPreview.bed', { count: b.count, bed: labelOf(lists, 'bed_type', b.type) }),
  );
  const more = [
    room.size !== null ? t('listingPreview.size', { size: room.size }) : null,
    ...wordsOf(lists, 'room_feature', room.features).slice(0, 2),
    room.extraBeds > 0 && room.extraBedPrice !== null
      ? t('listingPreview.extraBed', { amount: formatJod(room.extraBedPrice) })
      : null,
    room.cribs ? t('listingPreview.cribs') : null,
  ].filter(Boolean);
  return (
    <div className="app-card app-version">
      <p className="app-version-head">
        <span className="app-strong">{room.name || t('listingPreview.roomNumber', { n: index + 1 })}</span>
        {room.price !== null && (
          <span className="app-strong app-nowrap">
            {t('listingPreview.perNightAmount', { amount: formatJod(room.price) })}
          </span>
        )}
      </p>
      {fits.length + beds.length > 0 && (
        <p className="app-muted">
          <BedDouble size={14} strokeWidth={2} aria-hidden="true" /> {[...fits, ...beds].join(' · ')}
        </p>
      )}
      {more.length > 0 && <p className="app-muted">{more.join(' · ')}</p>}
      {room.breakfast && <p className="app-muted">{t(`listingPreview.breakfast.${room.breakfast}`)}</p>}
      {/* Booking (Stage F9, canvas board 9): its prices for chosen dates and its fewest nights. */}
      {room.seasons.map((s) => (
        <p key={`${s.from}-${s.to}`} className="app-muted">
          {t('listingPreview.seasonLine', {
            from: shortDay(s.from),
            to: shortDay(s.to),
            amount: formatJod(s.price),
          })}
        </p>
      ))}
      {room.minNights !== null && (
        <p className="app-muted">{t('listingPreview.minNights', { count: room.minNights })}</p>
      )}
    </div>
  );
}

/** "20 Dec" for a day (YYYY-MM-DD). */
const shortDay = (value: string): string =>
  new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function VehicleCard({ vehicle, index, trip }: { vehicle: PreviewVehicle; index: number; trip: PreviewTrip }) {
  const { t } = useTranslation();
  const room = [
    vehicle.seats !== null ? t('listingPreview.upTo', { count: vehicle.seats }) : null,
    vehicle.bags !== null ? t('listingPreview.vehicleBags', { count: vehicle.bags }) : null,
  ].filter(Boolean);
  const more = [
    vehicle.childSeats !== null ? t('listingPreview.childSeats', { count: vehicle.childSeats }) : null,
    vehicle.airCon ? t('listingPreview.airCon') : null,
    vehicle.wheelchair ? t('listingPreview.wheelchairVehicle') : null,
    trip.service ? t(`listingPreview.vehicleUnit.${trip.service}`) : null,
  ].filter(Boolean);
  return (
    <div className="app-card app-version">
      <p className="app-version-head">
        <span className="app-strong">{vehicle.name || t('listingPreview.vehicleNumber', { n: index + 1 })}</span>
        {vehicle.price !== null && (
          <span className="app-strong">{t('listingPreview.amount', { amount: formatJod(vehicle.price) })}</span>
        )}
      </p>
      {room.length > 0 && <p className="app-muted">{room.join(' · ')}</p>}
      {more.length > 0 && <p className="app-muted">{more.join(' · ')}</p>}
    </div>
  );
}

/** One version on the page (Stage F5): its name and length, its price, children or the group, its start times. */
function VersionCard({
  version,
  index,
  length,
  unit,
  ages,
  anyTime,
}: {
  version: Version;
  index: number;
  length: string | null;
  unit: string | null;
  ages: { from: number; to: number } | null;
  anyTime: boolean;
}) {
  const { t } = useTranslation();
  const count = priceCountOf(version.price_unit);
  const extra =
    count === 'person' && version.child_price_fils !== null && ages
      ? t('listingPreview.versionChildren', {
          from: ages.from,
          to: ages.to,
          price: formatJod(version.child_price_fils),
        })
      : count === 'group' && version.group_size !== null
        ? t('listingPreview.versionGroup', { count: version.group_size })
        : null;
  const times = version.start_times;
  return (
    <div className="app-card app-version">
      <p className="app-version-head">
        <span className="app-strong">{version.name ?? t('listingPreview.versionNumber', { n: index + 1 })}</span>
        {length && <span className="app-muted">{length}</span>}
      </p>
      {version.price_fils !== null && (
        <p className="app-version-price">
          {unit
            ? t('listingPreview.versionPrice', { amount: formatJod(version.price_fils), unit: unit.toLowerCase() })
            : t('listingPreview.amount', { amount: formatJod(version.price_fils) })}
        </p>
      )}
      {extra && <p className="app-muted">{extra}</p>}
      {!anyTime && times.length > 0 && (
        <p className="app-muted">
          {t('listingPreview.startsAt', {
            times:
              times.length === 1
                ? times[0]
                : t('listingPreview.timesOr', { list: times.slice(0, -1).join(', '), last: times.at(-1) }),
          })}
        </p>
      )}
    </div>
  );
}
