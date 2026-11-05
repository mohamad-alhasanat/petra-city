// Explore (task 2.1; refined in 2.4): the district's places by kind.
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { PLACE_CATEGORIES, radius, space } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { en } from '../../src/content/text';
import { AppText, Card, MediaImage, Screen, layout } from '../../src/ui';

export default function Explore() {
  const { t } = useTranslation();
  const router = useRouter();
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  return (
    <Screen eyebrow={t('explore.eyebrow')} title={t('tabs.explore')}>
      <ContentStatus />
      {places.length === 0 && <AppText tone="muted">{t('explore.empty')}</AppText>}
      {PLACE_CATEGORIES.map((category) => {
        const items = places.filter((p) => p.category === category);
        if (items.length === 0) return null;
        return (
          <View key={category} style={[layout.section, layout.gap]}>
            <AppText variant="title" tone="text">
              {t(`categories.${category}`)}
            </AppText>
            {items.map((place) => (
              <Card
                key={place.id}
                onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
                label={en(place.name)}
              >
                <View style={layout.row}>
                  <MediaImage id={(place.gallery as string[] | undefined)?.[0]} alt="" style={styles.thumb} />
                  <View style={styles.text}>
                    <AppText variant="strong" tone="text">
                      {en(place.name)}
                    </AppText>
                    {en(place.summary) !== '' && (
                      <AppText tone="muted" variant="small" numberOfLines={2}>
                        {en(place.summary)}
                      </AppText>
                    )}
                  </View>
                </View>
              </Card>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 72, height: 72, borderRadius: radius.lg },
  text: { flex: 1, marginStart: space['2'] },
});
