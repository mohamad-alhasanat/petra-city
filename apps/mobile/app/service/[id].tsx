// A service (task 2.3): toilets, water, first aid and the rest: what, today's hours, notes, "Last verified", Go.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { kindsOf } from '../../src/content/kinds';
import { en } from '../../src/content/text';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { AppText, Card, Screen } from '../../src/ui';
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
import { FavouriteButton } from '../../src/ui/lists';
import { ListingReviews, RatingLine } from '../../src/reviews/parts';

export default function Service() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const labels = useOptionLabels();
  const service = useQuery((db) => getRecord(db, 'amenities', id), [id]);
  const host = useHost(service?.provider_id);
  if (service === undefined) return null;
  if (!service) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const hours = service.hours as HoursInput | null;
  return (
    <Screen padded={false} footer={service.location ? <GoBar kind="amenities" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="amenities" id={id} /> }} />
      {/* A transport provider's own photos (M2.4). */}
      {((service.gallery as string[] | undefined) ?? []).length > 0 && <Gallery ids={service.gallery as string[]} />}
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {optionLabel(labels, 'amenity_type', service.type, t(`amenities.${String(service.type)}`))}
          {service.type === 'transport'
            ? kindsOf(service)
                .map((kind) => ` · ${optionLabel(labels, 'transport_type', kind, kind)}`)
                .join('')
            : ''}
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
