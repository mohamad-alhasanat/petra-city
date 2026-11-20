// An experience or a tour (task 2.3; Stage F1's listing page, canvas screen 9): photos, its kind, name, rating and
// Recommended label, the facts as chips, the price and today's offers, Hosted by, the overview, what's included, the
// meeting point with Go, "Know before you go" (how booking works), its next two weeks, the cancellation rule, reviews and
// "Report an error". A tour guide's tour also shows its answers (Stage F3): chips, The tour, lines in Know before you
// go; a Things To Do listing its own (Stage F4): chips, The experience, the same lines; both show Food. While booking is
// switched on (C2.1, Q109) the bottom bar has its price and Book: a guest signs in first. Petra City's own records may
// open a booking page of their own.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { EXPERIENCE_ART, bookingRulesOf, isRankedCategory, versionReady, versionsOf } from '@petra-city/shared';
import type { HoursInput } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { useBookingsOpen } from '../../src/bookings/store';
import { categoryOf } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { offersFrom } from '../../src/content/offers';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { BookingFacts, FactCard } from '../../src/ui/booking';
import { HoursTable, NextDays, ReportLink, TextLink, TodayLine, detailStyles } from '../../src/ui/detail';
import { HostedBy } from '../../src/ui/host';
import {
  BookBar,
  CancellationCard,
  FactChips,
  VersionsSection,
  IncludedList,
  ListingHeader,
  ListingPicture,
  MeetingPoint,
  Overview,
  PriceLine,
  TitleBlock,
  cannotJoin,
  factChips,
  lengthWords,
} from '../../src/ui/listing-page';
import { ProviderOffers } from '../../src/ui/offers';
import { FoodSection, TourSection, answersOfRecord, isExperience, tourChips, tourKnow } from '../../src/ui/tour';
import { ListingReviews } from '../../src/reviews/parts';

export default function Page() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const labels = useOptionLabels();
  const record = useQuery((db) => getRecord(db, 'activities', id), [id]);
  const place = useQuery(
    (db) =>
      record && typeof record.place_id === 'string' ? getRecord(db, 'places', record.place_id) : Promise.resolve(null),
    [record?.place_id],
  );
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  const host = useHost(record?.provider_id);
  const bookingsOpen = useBookingsOpen();
  const { state } = useAccount();
  if (record === undefined) return null;
  if (!record) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const category = categoryOf('activities', record);
  const page = isRankedCategory(category) ? category : 'things_to_do';
  const booking = typeof record.booking_url === 'string' ? record.booking_url : null;
  const photos = (record.gallery as string[] | undefined) ?? [];
  const rules = bookingRulesOf(record);
  // A version that can be booked (Stage F5): a group price waits for its group size (Q195).
  const bookable = bookingsOpen === true && rules !== null && versionsOf(record).some(versionReady);
  const book = () =>
    state.status === 'signed_in' ? router.push({ pathname: '/book/[id]', params: { id } }) : router.push('/sign-in');
  const tour = answersOfRecord(record);
  const [duration, ...facts] = factChips(record, labels, t);
  // A tour's chips come after how long it takes (canvas screen 4; with versions, their lengths, Stage F5).
  const chips =
    duration && lengthWords(record, t) !== null
      ? [duration, ...tourChips(tour, t), ...facts]
      : [...tourChips(tour, t), ...(duration ? [duration] : []), ...facts];
  const know = tourKnow(tour, labels, t);
  return (
    <Screen
      padded={false}
      footer={
        bookable ? (
          <BookBar record={record} label={t('bookings.book')} onBook={book} />
        ) : booking ? (
          <Button label={t('record.book')} onPress={() => void Linking.openURL(booking)} />
        ) : undefined
      }
    >
      <ListingHeader kind="activities" id={id} />
      <ListingPicture photos={photos} art={EXPERIENCE_ART[String(record.kind)]} category={page} />
      <View style={detailStyles.body}>
        <TitleBlock
          eyebrow={optionLabel(
            labels,
            'activity_kind',
            record.kind,
            t(`experiences.kinds.${String(record.kind)}`, { defaultValue: t('experiences.eyebrow') }),
          )}
          title={en(record.title)}
          type="activities"
          id={id}
          recommended={record.recommended === true}
        />
        {/* The provider's name, unless their "Hosted by" card shows it below (B3). */}
        {typeof record.provider === 'string' && !host && (
          <AppText variant="strong" tone="text" style={detailStyles.gap}>
            {record.provider}
          </AppText>
        )}
        <TodayLine hours={record.hours as HoursInput | null} />
        {place && (
          <TextLink
            label={t('record.at', { place: en(place.name) })}
            onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
          />
        )}
        <FactChips chips={chips} />
        <PriceLine record={record} />
        <ProviderOffers offers={offersFrom(offers, 'activities', id, new Date())} />
        <HostedBy providerId={record.provider_id} />
        <VersionsSection record={record} />
        <Overview text={en(record.description)} />
        {tour && <TourSection record={record} id={id} tour={tour} own={isExperience(record)} />}
        {tour && <FoodSection answers={tour} />}
        <IncludedList record={record} />
        <MeetingPoint record={record} id={id} />
        {rules ? (
          <BookingFacts
            record={record}
            title={t('pages.knowBefore')}
            refund={false}
            meeting={false}
            lead={know}
            extra={cannotJoin(record, t)}
          />
        ) : know.length > 0 ? (
          <FactCard title={t('pages.knowBefore')} lines={[...know, ...cannotJoin(record, t)]} />
        ) : null}
        {Boolean(record.hours) && (
          <Card style={detailStyles.gap}>
            <HoursTable hours={record.hours as HoursInput} />
          </Card>
        )}
        <NextDays type="activities" id={id} />
        {rules && <CancellationCard record={record} />}
        <ListingReviews
          type="activities"
          id={id}
          record={record}
          hostName={host?.name ?? (typeof record.provider === 'string' ? record.provider : null)}
        />
        <ReportLink name={en(record.title)} />
      </View>
    </Screen>
  );
}
