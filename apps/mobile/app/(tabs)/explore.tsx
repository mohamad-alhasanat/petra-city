// Explore (redesigned with Mohamad, 2026-11-06): the search field (Q70), then one card per category on one scrolling
// screen. Each card opens its category's page (app/category/[key].tsx).
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { CATEGORIES, inCategory } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { Screen, layout } from '../../src/ui';
import { CategoryCard } from '../../src/ui/categories';
import { SearchField } from '../../src/ui/search';

export default function Explore() {
  const { t } = useTranslation();
  const router = useRouter();
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const services = useQuery((db) => listRecords(db, 'amenities'), []) ?? [];
  const content = { places, activities, events, amenities: services };
  return (
    <Screen eyebrow={t('explore.eyebrow')} title={t('tabs.explore')}>
      <SearchField onPress={() => router.push('/search')} />
      <ContentStatus />
      <View style={[layout.section, layout.gap]}>
        {CATEGORIES.map((category) => (
          <CategoryCard
            key={category}
            category={category}
            count={inCategory(category, content).length}
            onPress={() => router.push({ pathname: '/category/[key]', params: { key: category } })}
          />
        ))}
      </View>
    </Screen>
  );
}
