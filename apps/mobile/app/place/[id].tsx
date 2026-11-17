// A place (task 2.3), as approved (Q58): photos, today's hours, summary, audio, good to know, description,
// "Last verified", "Report an error", and Go within thumb reach.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { kindListOf } from '@petra-city/shared';
import { kindsOf } from '../../src/content/kinds';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { useHost } from '../../src/content/hosts';
import { offersFrom } from '../../src/content/offers';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { en } from '../../src/content/text';
import { AppText, Card, Screen } from '../../src/ui';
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
import { FavouriteButton } from '../../src/ui/lists';
import { ProviderOffers } from '../../src/ui/offers';
import { ListingReviews, RatingLine } from '../../src/reviews/parts';

export default function Place() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const labels = useOptionLabels();
  const place = useQuery((db) => getRecord(db, 'places', id), [id]);
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
  const host = useHost(place?.provider_id);
  if (place === undefined) return null;
  if (!place) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const hours = place.hours as HoursInput | null;
  const description = en(place.description)
    .split(/\n{2,}/)
    .filter((p) => p.trim());
  const kindList = kindListOf('places', String(place.category));
  const hasFacts = Boolean(hours) || en(place.ticket_info) !== '' || typeof place.official_url === 'string';
  return (
    <Screen padded={false} footer={place.location ? <GoBar kind="places" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="places" id={id} /> }} />
      <Gallery ids={(place.gallery as string[] | undefined) ?? []} />
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {optionLabel(labels, 'place_category', place.category, t(`categories.place.${String(place.category)}`))}
          {kindList
            ? kindsOf(place)
                .map((kind) => ` · ${optionLabel(labels, kindList, kind, kind)}`)
                .join('')
            : ''}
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
