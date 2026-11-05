// Experiences and events (task 2.1; refined in 2.4), reached from Home.
import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '../src/content/ContentProvider';
import { listRecords } from '../src/content/db';
import { en } from '../src/content/text';
import { AppText, Card, Screen, layout } from '../src/ui';

export default function Experiences() {
  const { t } = useTranslation();
  const router = useRouter();
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('home.links.experiences.title') }} />
      {activities.length + events.length === 0 && <AppText tone="muted">{t('experiences.empty')}</AppText>}
      <View style={layout.gap}>
        {[
          ...events.map((r) => ({ r, path: '/event/[id]' as const })),
          ...activities.map((r) => ({ r, path: '/experience/[id]' as const })),
        ].map(({ r, path }) => (
          <Card key={r.id} label={en(r.title)} onPress={() => router.push({ pathname: path, params: { id: r.id } })}>
            <AppText variant="strong" tone="text">
              {en(r.title)}
            </AppText>
            {en(r.description) !== '' && (
              <AppText tone="muted" numberOfLines={3}>
                {en(r.description)}
              </AppText>
            )}
          </Card>
        ))}
      </View>
    </Screen>
  );
}
