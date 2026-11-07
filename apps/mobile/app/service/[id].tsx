// A service (task 2.3): toilets, water, first aid and the rest: what, today's hours, notes, "Last verified", Go.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { HoursInput } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { en } from '../../src/content/text';
import { AppText, Card, Screen } from '../../src/ui';
import { ContactCard, GoBar, HoursTable, ReportLink, TodayLine, detailStyles } from '../../src/ui/detail';
import { FavouriteButton } from '../../src/ui/lists';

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
  const hours = service.hours as HoursInput | null;
  return (
    <Screen padded={false} footer={service.location ? <GoBar kind="amenities" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="amenities" id={id} /> }} />
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {t(`amenities.${String(service.type)}`)}
        </AppText>
        <AppText variant="display" tone="text">
          {en(service.name)}
        </AppText>
        <TodayLine hours={hours} />
        {en(service.notes) !== '' && <AppText style={detailStyles.gap}>{en(service.notes)}</AppText>}
        {hours && (
          <Card style={detailStyles.gap}>
            <HoursTable hours={hours} />
          </Card>
        )}
        <ContactCard record={service} />
        <ReportLink name={en(service.name)} />
      </View>
    </Screen>
  );
}
