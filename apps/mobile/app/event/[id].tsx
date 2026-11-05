// An event (task 2.3): when, where, what, booking and price
// as the source says, "Last verified" and "Report an error". Booking opens the provider's own page (no sales in the app).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { en } from '../../src/content/text';
import { describeWhen } from '../../src/content/when';
import { AppText, Button, Screen } from '../../src/ui';
import { ReportLink, TextLink, Verified, detailStyles } from '../../src/ui/detail';
import { FavouriteButton } from '../../src/ui/lists';

export default function Page() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const record = useQuery((db) => getRecord(db, 'events', id), [id]);
  const place = useQuery(
    (db) =>
      record && typeof record.place_id === 'string' ? getRecord(db, 'places', record.place_id) : Promise.resolve(null),
    [record?.place_id],
  );
  if (record === undefined) return null;
  if (!record) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const booking = typeof record.booking_url === 'string' ? record.booking_url : null;
  return (
    <Screen
      padded={false}
      footer={booking ? <Button label={t('record.book')} onPress={() => void Linking.openURL(booking)} /> : undefined}
    >
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="events" id={id} /> }} />
      <View style={detailStyles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {t('event.eyebrow')}
        </AppText>
        <AppText variant="display" tone="text">
          {en(record.title)}
        </AppText>
        {describeWhen(record, t).map((line) => (
          <AppText key={line} variant="strong" tone="text" style={detailStyles.gap}>
            {line}
          </AppText>
        ))}
        {place && (
          <TextLink
            label={t('record.at', { place: en(place.name) })}
            onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
          />
        )}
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
        <Verified record={record} />
        <ReportLink name={en(record.title)} />
      </View>
    </Screen>
  );
}
