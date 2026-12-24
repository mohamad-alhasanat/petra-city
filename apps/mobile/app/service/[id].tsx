// A service (task 2.3). Transport takes the listing page (Stage F1, canvas screen 9): photos, types, name, rating and
// Recommended label, facts as chips, the price, Hosted by, the overview, what's included, "Know before you go" (hours),
// next days, reviews, and Go when it has a pin. Toilets, water, first aid and the rest keep their page (Q175): what,
// today's hours, notes, Go. A trip booked in the app (Stage F7, canvas board 4) adds its chips, The trip, its Vehicles
// and its cancellation rule, with "From" its cheapest vehicle and Book; its places are words, so no map and no Go. One
// not booked in the app shows its price and those words where Book would be, and Go when it has a pin. The new Driver
// (Stage H2, design board 16) rides on its own routes: its car's passengers and bags, Routes and prices (each route
// opens where it starts and ends), Features and services, Working hours, and "Book a ride".
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { bookingRulesOf, transportBookable } from '@petra-city/shared';
import type { HoursInput, TransportAnswers } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { useBookingsOpen } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import type { ContentRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { kindsOf } from '../../src/content/kinds';
import { ridesKey, ridesTripOf } from '../../src/content/trips';
import { en } from '../../src/content/text';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { AppText, Card, Screen } from '../../src/ui';
import { FactCard } from '../../src/ui/booking';
import {
  Gallery,
  GoBar,
  HoursTable,
  ListingFacts,
  NextDays,
  PriceCard,
  ReportLink,
  TodayLine,
  detailStyles,
} from '../../src/ui/detail';
import { HostedBy } from '../../src/ui/host';
import {
  BookBar,
  CancellationCard,
  FactChips,
  IncludedList,
  ListingHeader,
  ListingPicture,
  Overview,
  PriceLine,
  SectionTitle,
  TitleBlock,
  cannotJoin,
  factChips,
} from '../../src/ui/listing-page';
import { NotBookedBar, TripSection, VehiclesSection, isBookedTrip, tripChips, tripOf } from '../../src/ui/trip';
import { RideFeatures, RoutesSection, rideChips } from '../../src/ui/ride';
import { ridesBookable } from '@petra-city/shared';
import { FavouriteButton } from '../../src/ui/lists';
import { ListingReviews, RatingLine } from '../../src/reviews/parts';

export default function Service() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const service = useQuery((db) => getRecord(db, 'amenities', id), [id]);
  if (service === undefined) return null;
  if (!service) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const rides = ridesTripOf(service);
  return rides ? (
    <RideListing id={id} service={service} trip={rides} />
  ) : service.type === 'transport' ? (
    <TransportListing id={id} service={service} />
  ) : (
    <ServiceClassic id={id} service={service} />
  );
}

/** "Transport · Taxi · Jeep": the service's type, then a transport's own types (Part 5). */
function useEyebrow(service: ContentRecord): string {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  return (
    optionLabel(labels, 'amenity_type', service.type, t(`amenities.${String(service.type)}`)) +
    (service.type === 'transport'
      ? kindsOf(service)
          .map((kind) => ` · ${optionLabel(labels, 'transport_type', kind, kind)}`)
          .join('')
      : '')
  );
}

/** A driver or a transfer: the listing page (Stage F1), with its trip (Stage F7). */
function TransportListing({ id, service }: { id: string; service: ContentRecord }) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useOptionLabels();
  const host = useHost(service.provider_id);
  const eyebrow = useEyebrow(service);
  const bookingsOpen = useBookingsOpen();
  const { state } = useAccount();
  const hours = service.hours as HoursInput | null;
  const notJoin = cannotJoin(service, t);
  const trip = tripOf(service);
  const booked = isBookedTrip(trip);
  // Booked in the app when every answer it needs is there (transportBookable) and booking is open (Q153 A).
  const bookable = bookingsOpen === true && booked && bookingRulesOf(service) !== null && transportBookable(trip);
  const book = () =>
    state.status === 'signed_in'
      ? router.push({ pathname: '/book-trip/[id]', params: { id } })
      : router.push('/sign-in');
  const footer = booked ? (
    bookable ? (
      <BookBar record={service} label={t('bookings.book')} onBook={book} />
    ) : undefined
  ) : trip?.service === 'not_booked' ? (
    <NotBookedBar record={service} goTo={service.location ? id : null} />
  ) : service.location ? (
    <GoBar kind="amenities" id={id} />
  ) : undefined;
  return (
    <Screen padded={false} footer={footer}>
      <ListingHeader kind="amenities" id={id} />
      <ListingPicture photos={(service.gallery as string[] | undefined) ?? []} category="transportation" />
      <View style={detailStyles.body}>
        <TitleBlock
          eyebrow={eyebrow}
          title={en(service.name)}
          type="amenities"
          id={id}
          recommended={service.recommended === true}
        />
        <TodayLine hours={hours} />
        <FactChips chips={[...tripChips(trip, t), ...factChips(service, labels, t)]} />
        <PriceLine record={service} />
        <HostedBy providerId={service.provider_id} />
        <TripSection trip={trip} />
        <VehiclesSection trip={trip} />
        <Overview text={en(service.notes)} />
        <IncludedList record={service} />
        {(Boolean(hours) || notJoin.length > 0) && (
          <View style={detailStyles.gap}>
            <SectionTitle>{t('pages.knowBefore')}</SectionTitle>
            {Boolean(hours) && (
              <Card>
                <HoursTable hours={hours} />
              </Card>
            )}
            <FactCard title={t('pages.whoCanJoin')} lines={notJoin} />
          </View>
        )}
        <NextDays type="amenities" id={id} />
        {booked && <CancellationCard record={service} />}
        <ListingReviews type="amenities" id={id} record={service} hostName={host?.name ?? null} />
        <ReportLink name={en(service.name)} />
      </View>
    </Screen>
  );
}

/**
 * The new Driver (Stage H2, design board 16): "Transportation · Private rides", the car's passengers and bags, "By …",
 * Routes and prices, the overview, Features and services, what's included, Working hours, its cancellation rule and
 * reviews; "From" its cheapest whole car and "Book a ride" while it can be booked. Its points are seen on each route.
 */
function RideListing({ id, service, trip }: { id: string; service: ContentRecord; trip: TransportAnswers }) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useOptionLabels();
  const host = useHost(service.provider_id);
  const base = useEyebrow(service);
  const bookingsOpen = useBookingsOpen();
  const hours = service.hours as HoursInput | null;
  const key = ridesKey(trip);
  const eyebrow = key === 'none' ? base : `${base} · ${t(`pages.ride.rides.${key}`)}`;
  // Booked in the app when a route has its whole car ready and booking is open (Q153 A); seats come with Stage H3.
  const bookable = bookingsOpen === true && bookingRulesOf(service) !== null && ridesBookable(trip);
  const book = () => router.push({ pathname: '/book-ride/[id]', params: { id } });
  return (
    <Screen
      padded={false}
      footer={bookable ? <BookBar record={service} label={t('pages.ride.bookRide')} onBook={book} /> : undefined}
    >
      <ListingHeader kind="amenities" id={id} />
      <ListingPicture photos={(service.gallery as string[] | undefined) ?? []} category="transportation" />
      <View style={detailStyles.body}>
        <TitleBlock
          eyebrow={eyebrow}
          title={en(service.name)}
          type="amenities"
          id={id}
          recommended={service.recommended === true}
        />
        <FactChips chips={[...rideChips(trip, t), ...factChips(service, labels, t)]} />
        <HostedBy providerId={service.provider_id} />
        <RoutesSection listingId={id} trip={trip} />
        <Overview text={en(service.notes)} />
        <RideFeatures trip={trip} />
        <IncludedList record={service} />
        {Boolean(hours) && (
          <View style={detailStyles.gap}>
            <SectionTitle>{t('pages.ride.workingHours')}</SectionTitle>
            <Card>
              <HoursTable hours={hours} bare />
            </Card>
          </View>
        )}
        <CancellationCard record={service} />
        <ListingReviews type="amenities" id={id} record={service} hostName={host?.name ?? null} />
        <ReportLink name={en(service.name)} />
      </View>
    </Screen>
  );
}

/** Every other service, as before. */
function ServiceClassic({ id, service }: { id: string; service: ContentRecord }) {
  const host = useHost(service.provider_id);
  const eyebrow = useEyebrow(service);
  const hours = service.hours as HoursInput | null;
  return (
    <Screen padded={false} footer={service.location ? <GoBar kind="amenities" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="amenities" id={id} /> }} />
      {((service.gallery as string[] | undefined) ?? []).length > 0 && <Gallery ids={service.gallery as string[]} />}
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {eyebrow}
        </AppText>
        <AppText variant="display" tone="text">
          {en(service.name)}
        </AppText>
        <RatingLine type="amenities" id={id} style={detailStyles.gap} />
        <TodayLine hours={hours} />
        {en(service.notes) !== '' && <AppText style={detailStyles.gap}>{en(service.notes)}</AppText>}
        {hours && (
          <Card style={detailStyles.gap}>
            <HoursTable hours={hours} />
          </Card>
        )}
        <HostedBy providerId={service.provider_id} />
        <NextDays type="amenities" id={id} />
        <ListingFacts record={service} />
        <PriceCard record={service} />
        <ListingReviews type="amenities" id={id} record={service} hostName={host?.name ?? null} />
        <ReportLink name={en(service.name)} />
      </View>
    </Screen>
  );
}
