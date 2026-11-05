// A trail (task 2.1: the basics; the full page and Go come with 2.3, the map with 2.8).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';
import { space } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord } from '../../src/content/db';
import { en, formatDistance } from '../../src/content/text';
import { AppText, Screen } from '../../src/ui';

export default function Trail() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trail = useQuery((db) => getRecord(db, 'trails', id), [id]);
  if (trail === undefined) return null;
  if (!trail) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const facts = [
    typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
    typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
    typeof trail.descent_m === 'number' ? `↓ ${Math.round(trail.descent_m)} m` : null,
  ].filter(Boolean);
  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      <AppText variant="display" tone="text">
        {en(trail.name)}
      </AppText>
      {facts.length > 0 && (
        <AppText variant="strong" tone="text" style={styles.gap}>
          {facts.join(' · ')}
        </AppText>
      )}
      {en(trail.summary) !== '' && <AppText style={styles.gap}>{en(trail.summary)}</AppText>}
    </Screen>
  );
}

const styles = StyleSheet.create({ gap: { marginTop: space['3'] } });
