// Provider Mode → the trail a tour follows (Stage F3, canvas screen 2): one of Petra City's published trails, from the
// content on the phone, or none. Its length and climb come from Petra City's own recording (CLAUDE.md: trails come from
// the field only); the tour's page shows them.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Route } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '../../src/content/ContentProvider';
import { listRecords } from '../../src/content/db';
import { en, formatDistance } from '../../src/content/text';
import { pickTrail } from '../../src/provider/tour';
import { AppText, Screen, layout } from '../../src/ui';
import { EmptyState } from '../../src/ui/Art';
import { Row, RowGroup } from '../../src/ui/rows';

export default function TourTrail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const trails = useQuery((db) => listRecords(db, 'trails'), []);
  const choose = (trail: string | null) => {
    pickTrail(trail);
    router.back();
  };
  const chosen = (trail: string | null) => (trail === (id || null) ? t('provider.tour.chosen') : null);
  return (
    <Screen>
      <Stack.Screen options={{ title: t('provider.tour.trail') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('provider.tour.trailHint')}
      </AppText>
      {trails === undefined ? null : (
        <>
          <RowGroup>
            <Row
              title={t('provider.tour.trailNone')}
              value={chosen(null)}
              onPress={() => choose(null)}
              chevron={false}
            />
            {[...trails]
              .sort((a, b) => en(a.name).localeCompare(en(b.name)))
              .map((trail) => (
                <Row
                  key={trail.id}
                  icon={Route}
                  title={en(trail.name)}
                  hint={
                    [
                      typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
                      typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || null
                  }
                  value={chosen(trail.id)}
                  onPress={() => choose(trail.id)}
                  chevron={false}
                />
              ))}
          </RowGroup>
          {trails.length === 0 && (
            <View style={layout.section}>
              <EmptyState text={t('provider.tour.noTrails')} />
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
