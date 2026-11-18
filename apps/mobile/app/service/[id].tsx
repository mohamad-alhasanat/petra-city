// A service (task 2.3). Transport takes the listing page (Stage F1, canvas screen 9): photos, types, name, rating and
// Recommended label, facts as chips, the price, Hosted by, the overview, what's included, "Know before you go" (hours),
// next days, reviews, and Go when it has a pin. Toilets, water, first aid and the rest keep their page (Q175): what,
// today's hours, notes, Go.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import type { ContentRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { kindsOf } from '../../src/content/kinds';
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
  return service.type === 'transport' ? (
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

/** A driver or a transfer: the listing page (Stage F1). */
function TransportListing({ id, service }: { id: string; service: ContentRecord }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const host = useHost(service.provider_id);
  const eyebrow = useEyebrow(service);
  const hours = service.hours as HoursInput | null;
  const notJoin = cannotJoin(service, t);
  return (
    <Screen padded={false} footer={service.location ? <GoBar kind="amenities" id={id} /> : undefined}>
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
        <FactChips chips={factChips(service, labels, t)} />
        <PriceLine record={service} />
        <HostedBy providerId={service.provider_id} />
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
