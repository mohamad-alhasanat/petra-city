// Experiences and events (task 2.4): what is on today, the other events, and experiences by kind.
import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { ACTIVITY_KINDS, happensOn } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { listRecords } from '../src/content/db';
import type { ContentRecord } from '../src/content/db';
import { en } from '../src/content/text';
import { describeWhen } from '../src/content/when';
import { AppText, Card, Screen, layout } from '../src/ui';
import { Cover } from '../src/ui/Cover';
import { EmptyState } from '../src/ui/Art';

export default function Experiences() {
  const { t } = useTranslation();
  const router = useRouter();
  const activities = useQuery((db) => listRecords(db, 'activities'), []) ?? [];
  const events = useQuery((db) => listRecords(db, 'events'), []) ?? [];
  const now = new Date();
  const today = events.filter((e) => happensOn(e, now));
  const others = events.filter((e) => !happensOn(e, now));
  const eventCard = (e: ContentRecord) => (
    <Card key={e.id} label={en(e.title)} onPress={() => router.push({ pathname: '/event/[id]', params: { id: e.id } })}>
      <AppText variant="strong" tone="text">
        {en(e.title)}
      </AppText>
      {describeWhen(e, t).map((line) => (
        <AppText key={line} tone="muted" variant="small">
          {line}
        </AppText>
      ))}
    </Card>
  );
  return (
    <Screen>
      <Stack.Screen options={{ title: t('home.links.experiences.title') }} />
      <Cover slot="cover-experiences-events" />
      {activities.length + events.length === 0 && <EmptyState text={t('experiences.empty')} />}
      {today.length > 0 && (
        <View style={layout.gap}>
          <AppText variant="title" tone="text">
            {t('experiences.today')}
          </AppText>
          {today.map(eventCard)}
        </View>
      )}
      {others.length > 0 && (
        <View style={[layout.section, layout.gap]}>
          <AppText variant="title" tone="text">
            {t('experiences.events')}
          </AppText>
          {others.map(eventCard)}
        </View>
      )}
      {ACTIVITY_KINDS.map((kind) => {
        const items = activities.filter((a) => a.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={[layout.section, layout.gap]}>
            <AppText variant="title" tone="text">
              {t(`experiences.kinds.${kind}`)}
            </AppText>
            {items.map((a) => (
              <Card
                key={a.id}
                label={en(a.title)}
                onPress={() => router.push({ pathname: '/experience/[id]', params: { id: a.id } })}
              >
                <AppText variant="strong" tone="text">
                  {en(a.title)}
                </AppText>
                {typeof a.provider === 'string' && (
                  <AppText tone="muted" variant="small">
                    {a.provider}
                  </AppText>
                )}
              </Card>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}
