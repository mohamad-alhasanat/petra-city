// A place (task 2.3), as approved (Q58): photos, today's hours, summary, audio, good to know, description,
// "Last verified", "Report an error", and Go within thumb reach.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { offersFrom } from '../../src/content/offers';
import { en } from '../../src/content/text';
import { AppText, Card, Screen } from '../../src/ui';
import {
  AudioGuide,
  Gallery,
  GoBar,
  ContactCard,
  HoursTable,
  ReportLink,
  TextLink,
  TodayLine,
  detailStyles,
} from '../../src/ui/detail';
import { FavouriteButton } from '../../src/ui/lists';
import { ProviderOffers } from '../../src/ui/offers';

export default function Place() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const place = useQuery((db) => getRecord(db, 'places', id), [id]);
  const offers = useQuery((db) => listRecords(db, 'offers'), []) ?? [];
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
  const hasFacts = Boolean(hours) || en(place.ticket_info) !== '' || typeof place.official_url === 'string';
  return (
    <Screen padded={false} footer={place.location ? <GoBar kind="places" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="places" id={id} /> }} />
      <Gallery ids={(place.gallery as string[] | undefined) ?? []} />
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {t(`categories.place.${String(place.category)}`)}
        </AppText>
        <AppText variant="display" tone="text">
          {en(place.name)}
        </AppText>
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
        <ContactCard record={place} priceInWords />
        <ReportLink name={en(place.name)} />
      </View>
    </Screen>
  );
}
