// A place (task 2.3). Restaurants and places to stay take the listing page (Stage F1, canvas screen 9): photos, types,
// name, rating and Recommended label, facts as chips, price and offers, Hosted by, the overview, what's included,
// "Know before you go" (hours), next days, reviews, and Go within thumb reach. Every other place keeps the page Mohamad
// approved (Q58; Q175): photos, today's hours, summary, audio, good to know, description, "Report an error", and Go.
// A place to stay booked in the app (Stage F9) has its cancellation rule and Book: its dates and rooms (book-stay). A
// restaurant (Stage F10, canvas board 2) has its chips, its menu's first dishes with "See the full menu" and At the
// restaurant; it is no longer asked what is included.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { kindListOf, restaurantOf, space, stayOf, stayTakesBookings } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { useStaySearch } from '../../src/bookings/staySearch';
import { useBookingsOpen } from '../../src/bookings/store';
import { kindsOf } from '../../src/content/kinds';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import type { ContentRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { offersFrom } from '../../src/content/offers';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { AppText, Card, Screen } from '../../src/ui';
import { FactCard } from '../../src/ui/booking';
import {
  AudioGuide,
  Gallery,
  GoBar,
  PriceCard,
  HoursTable,
  ListingFacts,
  NextDays,
  ReportLink,
  TextLink,
  TodayLine,
  detailStyles,
} from '../../src/ui/detail';
import { HostedBy } from '../../src/ui/host';
import {
  BookBar,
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
import { FavouriteButton } from '../../src/ui/lists';
import { ProviderOffers } from '../../src/ui/offers';
import {
  DistanceLine,
  HouseRules,
  OffersSection,
  OfficialRatingLine,
  RoomsSection,
  StayCancellation,
  stayChips,
} from '../../src/ui/stay';
import { ListingReviews, RatingLine } from '../../src/reviews/parts';
import { MenuSectionPart, RestaurantFacts, restaurantChips } from '../../src/ui/restaurant';

export default function Place() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const place = useQuery((db) => getRecord(db, 'places', id), [id]);
  if (place === undefined) return null;
  if (!place) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  return place.category === 'food' || place.category === 'accommodation' ? (
    <PlaceListing id={id} place={place} />
  ) : (
    <PlaceClassic id={id} place={place} />
  );
}

/** The types after the category: "Restaurant · Asian Cuisine · Rooftop" (Part 5). */
function useEyebrow(place: ContentRecord): string {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const kindList = kindListOf('places', String(place.category));
  return (
    optionLabel(labels, 'place_category', place.category, t(`categories.place.${String(place.category)}`)) +
    (kindList
      ? kindsOf(place)
          .map((kind) => ` · ${optionLabel(labels, kindList, kind, kind)}`)
          .join('')
      : '')
  );
}

/** A restaurant or a place to stay: the listing page (Stage F1). */
function PlaceListing({ id, place }: { id: string; place: ContentRecord }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  const host = useHost(place.provider_id);
  const eyebrow = useEyebrow(place);
  const restaurant = place.category === 'food';
  // A place to stay (Stage F8): check-in and check-out in place of opening hours (Q227), its rooms, what it offers and
  // its house rules; its official rating and its distance under its name.
  const stays = place.category === 'accommodation';
  const stay = stays ? stayOf(place) : null;
  // A restaurant (Stage F10): its answers and menu.
  const food = restaurant ? restaurantOf(place) : null;
  const hours = stays ? null : (place.hours as HoursInput | null);
  const notJoin = cannotJoin(place, t);
  // Booked in the app (Stage F9) once it has its times and a ready room type, and booking is open (Q153 A).
  const router = useRouter();
  const { state } = useAccount();
  const bookingsOpen = useBookingsOpen();
  const search = useStaySearch();
  const bookable = stays && bookingsOpen === true && stayTakesBookings(stay);
  const book = () =>
    state.status === 'signed_in'
      ? router.push({ pathname: '/book-stay/[id]', params: { id } })
      : router.push('/sign-in');
  const footer = bookable ? (
    <BookBar record={place} label={search ? t('stays.chooseRooms') : t('stays.chooseDates')} onBook={book} />
  ) : place.location ? (
    <GoBar kind="places" id={id} />
  ) : undefined;
  return (
    <Screen padded={false} footer={footer}>
      <ListingHeader kind="places" id={id} />
      <ListingPicture
        photos={(place.gallery as string[] | undefined) ?? []}
        category={restaurant ? 'restaurants' : 'accommodation'}
      />
      <View style={detailStyles.body}>
        <TitleBlock
          eyebrow={eyebrow}
          title={en(place.name)}
          type="places"
          id={id}
          recommended={place.recommended === true}
        />
        {stays && (
          <View style={styles.stayLines}>
            <OfficialRatingLine record={place} />
            <DistanceLine record={place} />
          </View>
        )}
        <TodayLine hours={hours} />
        <FactChips
          chips={[...stayChips(stay, t), ...restaurantChips(food, labels, t), ...factChips(place, labels, t)]}
        />
        <PriceLine record={place} inWords={restaurant} />
        <ProviderOffers offers={offersFrom(offers, 'places', id, new Date())} />
        <HostedBy providerId={place.provider_id} />
        {stays && <RoomsSection record={place} />}
        {restaurant && <MenuSectionPart id={id} restaurant={food} />}
        <Overview lead={en(place.summary) || undefined} text={en(place.description)} />
        <AudioGuide ids={(place.audio as string[] | undefined) ?? []} />
        {stays && <OffersSection stay={stay} />}
        {!stays && !restaurant && <IncludedList record={place} />}
        {restaurant && <RestaurantFacts restaurant={food} />}
        {stays && <HouseRules stay={stay} />}
        {stays && <StayCancellation record={place} />}
        {(Boolean(hours) || notJoin.length > 0 || typeof place.official_url === 'string') && (
          <View style={detailStyles.gap}>
            <SectionTitle>{t('pages.knowBefore')}</SectionTitle>
            {Boolean(hours) && (
              <Card>
                <HoursTable hours={hours} />
              </Card>
            )}
            <FactCard title={t(stays ? 'pages.access' : 'pages.whoCanJoin')} lines={notJoin} />
            {typeof place.official_url === 'string' && (
              <TextLink
                label={t('record.officialSite')}
                onPress={() => void Linking.openURL(place.official_url as string)}
              />
            )}
          </View>
        )}
        <NextDays type="places" id={id} />
        <ListingReviews type="places" id={id} record={place} hostName={host?.name ?? null} />
        <ReportLink name={en(place.name)} />
      </View>
    </Screen>
  );
}

/** Every other place, as approved (Q58). */
function PlaceClassic({ id, place }: { id: string; place: ContentRecord }) {
  const { t } = useTranslation();
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  const host = useHost(place.provider_id);
  const eyebrow = useEyebrow(place);
  const hours = place.hours as HoursInput | null;
  const description = en(place.description)
    .split(/\n{2,}/)
    .filter((p) => p.trim());
  const hasFacts = Boolean(hours) || en(place.ticket_info) !== '' || typeof place.official_url === 'string';
  return (
    <Screen padded={false} footer={place.location ? <GoBar kind="places" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="places" id={id} /> }} />
      <Gallery ids={(place.gallery as string[] | undefined) ?? []} />
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {eyebrow}
        </AppText>
        <AppText variant="display" tone="text">
          {en(place.name)}
        </AppText>
        <RatingLine type="places" id={id} style={detailStyles.gap} />
        <TodayLine hours={hours} />
        {en(place.summary) !== '' && (
          <AppText variant="strong" style={detailStyles.gap}>
            {en(place.summary)}
          </AppText>
        )}
        <ProviderOffers offers={offersFrom(offers, 'places', id, new Date())} />
        <AudioGuide ids={(place.audio as string[] | undefined) ?? []} />
        {hasFacts && (
          <Card style={detailStyles.gap}>
            <AppText variant="title" tone="highlight">
              {t('record.goodToKnow')}
            </AppText>
            <HoursTable hours={hours} />
            {en(place.ticket_info) !== '' && (
              <View style={detailStyles.gap}>
                <AppText variant="eyebrow" tone="muted">
                  {t('record.tickets')}
                </AppText>
                <AppText>{en(place.ticket_info)}</AppText>
              </View>
            )}
            {typeof place.official_url === 'string' && (
              <TextLink
                label={t('record.officialSite')}
                onPress={() => void Linking.openURL(place.official_url as string)}
              />
            )}
          </Card>
        )}
        {description.map((p, i) => (
          <AppText key={i} style={detailStyles.gap}>
            {p}
          </AppText>
        ))}
        <HostedBy providerId={place.provider_id} />
        <NextDays type="places" id={id} />
        <ListingFacts record={place} />
        <PriceCard record={place} priceInWords />
        <ListingReviews type="places" id={id} record={place} hostName={host?.name ?? null} />
        <ReportLink name={en(place.name)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stayLines: { gap: space['2'], marginTop: space['2'] },
});
