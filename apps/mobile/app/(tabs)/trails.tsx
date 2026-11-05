// Trails (task 2.4): a card per trail with its facts, closures and whether a guide is needed.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { Screen, layout } from '../../src/ui';
import { Cover } from '../../src/ui/Cover';
import { EmptyState } from '../../src/ui/Art';
import { TrailCard } from '../../src/ui/lists';

export default function Trails() {
  const { t } = useTranslation();
  const trails = useQuery((db) => listRecords(db, 'trails'), []) ?? [];
  const closures = useQuery((db) => listRecords(db, 'closures'), []) ?? [];
  const closed = new Set(closures.map((c) => String(c.edge_id)));
  return (
    <Screen eyebrow={t('trails.eyebrow')} title={t('tabs.trails')}>
      <Cover slot="cover-trails" />
      <ContentStatus />
      {trails.length === 0 && <EmptyState text={t('trails.empty')} />}
      <View style={layout.gap}>
        {trails.map((trail) => (
          <TrailCard key={trail.id} trail={trail} closedEdges={closed} />
        ))}
      </View>
    </Screen>
  );
}
