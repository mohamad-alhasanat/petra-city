// Explore (task 2.4): the district's places, filtered by kind, with search.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { PLACE_CATEGORIES } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { Screen, layout } from '../../src/ui';
import { Cover, exploreCover } from '../../src/ui/Cover';
import { EmptyState } from '../../src/ui/Art';
import { Chips, PlaceCard } from '../../src/ui/lists';
import { SearchField } from '../../src/ui/search';

export default function Explore() {
  const { t } = useTranslation();
  const router = useRouter();
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  const [kind, setKind] = useState('all');
  const present = PLACE_CATEGORIES.filter((c) => places.some((p) => p.category === c));
  const shown = kind === 'all' ? places : places.filter((p) => p.category === kind);
  return (
    <Screen eyebrow={t('explore.eyebrow')} title={t('tabs.explore')}>
      <Cover slot={exploreCover(kind)} />
      <ContentStatus />
      <SearchField onPress={() => router.push('/search')} />
      {present.length > 1 && (
        <View style={layout.section}>
          <Chips
            items={[
              { key: 'all', label: t('explore.all') },
              ...present.map((c) => ({ key: c, label: t(`categories.${c}`) })),
            ]}
            selected={kind}
            onSelect={setKind}
          />
        </View>
      )}
      {places.length === 0 && <EmptyState text={t('explore.empty')} />}
      <View style={[layout.section, layout.gap]}>
        {shown.map((place) => (
          <PlaceCard key={place.id} place={place} />
        ))}
      </View>
    </Screen>
  );
}
