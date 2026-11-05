// A place (task 2.1: the basics; the full page as approved in Q58 comes with 2.3).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { en } from '../../src/content/text';
import { AppText, MediaImage, Screen } from '../../src/ui';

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
  return (
    <Screen padded={false}>
      <Stack.Screen options={{ title: '' }} />
      <MediaImage id={(place.gallery as string[] | undefined)?.[0]} alt={en(place.name)} style={styles.hero} />
      <View style={styles.body}>
        <AppText variant="eyebrow" tone="highlight">
          {t(`categories.${String(place.category)}`)}
        </AppText>
        <AppText variant="display" tone="text">
          {en(place.name)}
        </AppText>
        {en(place.summary) !== '' && <AppText style={styles.gap}>{en(place.summary)}</AppText>}
        {en(place.description)
          .split(/\n{2,}/)
          .filter((p) => p.trim())
          .map((p, i) => (
            <AppText key={i} style={styles.gap}>
              {p}
            </AppText>
          ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', height: 280 },
  body: { padding: space['5'] },
  gap: { marginTop: space['3'] },
});
