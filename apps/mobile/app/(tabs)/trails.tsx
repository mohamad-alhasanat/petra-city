// Trails (task 2.1; refined in 2.4): a card per trail with its facts.
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { en, formatDistance } from '../../src/content/text';
import { AppText, Card, Screen, layout } from '../../src/ui';

export default function Trails() {
  const { t } = useTranslation();
  const router = useRouter();
  const trails = useQuery((db) => listRecords(db, 'trails'), []) ?? [];
  return (
    <Screen eyebrow={t('trails.eyebrow')} title={t('tabs.trails')}>
      <ContentStatus />
      {trails.length === 0 && <AppText tone="muted">{t('trails.empty')}</AppText>}
      <View style={layout.gap}>
        {trails.map((trail) => {
          const facts = [
            typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
            typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
            typeof trail.descent_m === 'number' ? `↓ ${Math.round(trail.descent_m)} m` : null,
            typeof trail.steps_count === 'number' ? t('trails.steps', { count: trail.steps_count }) : null,
          ].filter(Boolean);
          return (
            <Card
              key={trail.id}
              onPress={() => router.push({ pathname: '/trail/[id]', params: { id: trail.id } })}
              label={en(trail.name)}
            >
              {typeof trail.difficulty === 'string' && (
                <AppText variant="eyebrow" tone="highlight">
                  {t(`difficulty.${trail.difficulty}`)}
                </AppText>
              )}
              <AppText variant="title" tone="text">
                {en(trail.name)}
              </AppText>
              {facts.length > 0 && <AppText tone="body">{facts.join(' · ')}</AppText>}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
