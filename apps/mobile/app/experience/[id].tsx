// An experience (task 2.3): when (its length and hours), where, what, booking and price, the provider's contact (M2)
// and "Report an error". A listing with booking rules shows "How booking works" (C1) and, while booking is switched on
// (C2.1, Q109), a Book button: a guest signs in first. Petra City's own records may open a booking page of their own.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { EXPERIENCE_ART, bookingRulesOf } from '@petra-city/shared';
import type { HoursInput } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { useBookingsOpen } from '../../src/bookings/store';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { offersFrom } from '../../src/content/offers';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { AppText, Button, Card, Screen } from '../../src/ui';
import { BookingFacts } from '../../src/ui/booking';
import {
  Gallery,
  HoursTable,
  ListingFacts,
  NextDays,
  PriceCard,
  ReportLink,
  TextLink,
  TodayLine,
  detailStyles,
} from '../../src/ui/detail';
import { HostedBy } from '../../src/ui/host';
import { FavouriteButton } from '../../src/ui/lists';
import { ProviderOffers } from '../../src/ui/offers';
import { ListingReviews, RatingLine } from '../../src/reviews/parts';
import { Art } from '../../src/ui/Art';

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
  const booking = typeof record.booking_url === 'string' ? record.booking_url : null;
  const photos = (record.gallery as string[] | undefined) ?? [];
  const rules = bookingRulesOf(record);
  const bookable = bookingsOpen === true && rules !== null && rules.places !== null;
  const book = () =>
    state.status === 'signed_in' ? router.push({ pathname: '/book/[id]', params: { id } }) : router.push('/sign-in');
  return (
    <Screen
      padded={false}
      footer={
        bookable ? (
          <Button label={t('bookings.book')} onPress={book} />
        ) : booking ? (
          <Button label={t('record.book')} onPress={() => void Linking.openURL(booking)} />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="activities" id={id} /> }} />
      {/* The provider's own photos (M2.4) when it has some; otherwise the kind's mood picture. */}
      {photos.length > 0 && <Gallery ids={photos} />}
      <View style={detailStyles.body}>
        {photos.length === 0 && <Art slot={EXPERIENCE_ART[String(record.kind)]} />}
        <AppText variant="eyebrow" tone="highlight" style={detailStyles.gap}>
          {optionLabel(
            labels,
            'activity_kind',
            record.kind,
            t(`experiences.kinds.${String(record.kind)}`, { defaultValue: t('experiences.eyebrow') }),
          )}
        </AppText>
        <AppText variant="display" tone="text">
          {en(record.title)}
        </AppText>
        <RatingLine type="activities" id={id} style={detailStyles.gap} />
        {/* The provider's name, unless their "Hosted by" card shows it below (B3). */}
        {((typeof record.provider === 'string' && !host) || typeof record.duration_min === 'number') && (
          <AppText variant="strong" tone="text" style={detailStyles.gap}>
            {[
              typeof record.provider === 'string' && !host ? record.provider : null,
              typeof record.duration_min === 'number' ? t('experiences.minutes', { count: record.duration_min }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        )}
        <TodayLine hours={record.hours as HoursInput | null} />
        {place && (
          <TextLink
            label={t('record.at', { place: en(place.name) })}
            onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
          />
        )}
        <ProviderOffers offers={offersFrom(offers, 'activities', id, new Date())} />
        {en(record.description)
          .split(/\n{2,}/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <AppText key={i} style={detailStyles.gap}>
              {p}
            </AppText>
          ))}
        {en(record.price_info) !== '' && (
          <View style={detailStyles.gap}>
            <AppText variant="eyebrow" tone="muted">
              {t('record.price')}
            </AppText>
            <AppText>{en(record.price_info)}</AppText>
          </View>
        )}
        {Boolean(record.hours) && (
          <Card style={detailStyles.gap}>
            <HoursTable hours={record.hours as HoursInput} />
          </Card>
        )}
        <HostedBy providerId={record.provider_id} />
        <NextDays type="activities" id={id} />
        <BookingFacts record={record} />
        <ListingFacts record={record} />
        <PriceCard record={record} />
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
