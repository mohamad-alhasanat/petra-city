// My Trip (task 2.1, 2.6; Stage G1, the G canvas boards 1 and 2, approved 2026-12-11): Plan my trip, the visitor's
// plans (drafts on this phone, Q285), and the places, trails and events they saved. Weather and Ask about Petra come
// in G3; booking a plan in G2.
import { useRouter } from 'expo-router';
import { ChevronRight, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { addDays, petraDate, radius, space } from '@petra-city/shared';
import { useContent, useQuery } from '../../src/content/ContentProvider';
import { listFavourites, setFavourite } from '../../src/content/db';
import type { SavedTrip } from '../../src/content/db';
import { useTrips } from '../../src/trip/store';
import { planLine, planName } from '../../src/trip/words';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Cover } from '../../src/ui/Cover';
import { RECORD_PATH } from '../../src/ui/lists';

/** A plan's last day. */
const lastDay = (trip: SavedTrip): string => addDays(trip.plan.choices.start, trip.plan.choices.days - 1);

export default function Trip() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { db, refresh, version, syncNow, syncing } = useContent();
  const favourites = useQuery((database) => listFavourites(database), []);
  const trips = useTrips();
  const [showPast, setShowPast] = useState(false);
  const today = petraDate(new Date());

  // The guide is not on this phone yet: planning reads it (canvas board 2).
  if (db && version === null && !syncing) {
    return (
      <Screen eyebrow={t('trip.eyebrow')} title={t('tabs.trip')}>
        <View style={styles.center}>
          <AppText variant="title" tone="text" style={styles.centerText}>
            {t('plan.noGuide.title')}
          </AppText>
          <AppText tone="muted" style={styles.centerText}>
            {t('plan.noGuide.text')}
          </AppText>
        </View>
        <Button label={t('plan.noGuide.retry')} onPress={() => void syncNow()} />
      </Screen>
    );
  }

  const loading = trips === undefined || favourites === undefined;
  const upcoming = (trips ?? []).filter((trip) => lastDay(trip) >= today);
  const past = (trips ?? []).filter((trip) => lastDay(trip) < today);
  const first = !loading && (trips ?? []).length === 0;

  const planRow = (trip: SavedTrip) => (
    <Card
      key={trip.id}
      label={`${planName(trip.plan, t)}, ${planLine(trip.plan, t)}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: trip.id } })}
    >
      <View style={styles.planRow}>
        <View style={styles.planText}>
          <AppText variant="strong" tone="text">
            {planName(trip.plan, t)}
          </AppText>
          <AppText variant="small" tone="muted">
            {planLine(trip.plan, t)}
          </AppText>
          <View style={[styles.tag, { backgroundColor: colors.fill }]}>
            <AppText variant="small" tone="text">
              {t('plan.draftNotBooked')}
            </AppText>
          </View>
        </View>
        <ChevronRight color={colors.highlight} size={20} strokeWidth={2} />
      </View>
    </Card>
  );

  return (
    <Screen eyebrow={t('trip.eyebrow')} title={t('tabs.trip')}>
      <Cover slot="cover.my_trip" />
      <View style={layout.gap}>
        <Card style={first ? { borderColor: colors.highlightFill } : undefined}>
          <View style={layout.gap}>
            <AppText variant="eyebrow" tone="highlight">
              {t('plan.home.new')}
            </AppText>
            <AppText variant="title" tone="text">
              {t('plan.title')}
            </AppText>
            <AppText tone="body">{t('plan.home.lede')}</AppText>
            <Pressable
              onPress={() => router.push('/plan/new')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.start, { backgroundColor: colors.primary }, pressed && styles.pressed]}
            >
              <Sparkles color={colors.onPrimary} size={20} strokeWidth={2} />
              <AppText variant="strong" style={{ color: colors.onPrimary }}>
                {upcoming.length > 0 ? t('plan.home.another') : t('plan.home.start')}
              </AppText>
            </Pressable>
          </View>
        </Card>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="title" tone="text" style={styles.headText}>
              {t('plan.home.yours')}
            </AppText>
            {past.length > 0 && (
              <Pressable
                onPress={() => setShowPast(!showPast)}
                accessibilityRole="button"
                accessibilityState={{ expanded: showPast }}
                style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              >
                <AppText variant="small" tone="highlight">
                  {t('plan.home.past', { count: past.length })}
                </AppText>
              </Pressable>
            )}
          </View>
          {loading && <ActivityIndicator color={colors.highlight} />}
          {first && <AppText tone="muted">{t('plan.home.none')}</AppText>}
          {!loading && upcoming.length === 0 && past.length > 0 && (
            <AppText tone="muted">{t('plan.home.noneComing')}</AppText>
          )}
          {upcoming.map(planRow)}
          {showPast && past.map(planRow)}
        </View>

        <View style={styles.section}>
          <AppText variant="title" tone="text">
            {t('trip.favourites')}
          </AppText>
          {favourites !== undefined && favourites.length === 0 && (
            <AppText tone="muted">{t('trip.noFavourites')}</AppText>
          )}
          {(favourites ?? []).map((f) =>
            f.title === null ? (
              <Card key={`${f.kind}:${f.id}`}>
                <AppText tone="muted">{t('record.missing')}</AppText>
                <Button
                  kind="secondary"
                  label={t('trip.unsave')}
                  onPress={() => {
                    if (db) void setFavourite(db, f.kind, f.id, false).then(refresh);
                  }}
                />
              </Card>
            ) : f.kind in RECORD_PATH ? (
              <Card
                key={`${f.kind}:${f.id}`}
                label={f.title}
                onPress={() =>
                  router.push({ pathname: RECORD_PATH[f.kind as keyof typeof RECORD_PATH], params: { id: f.id } })
                }
              >
                <AppText variant="eyebrow" tone="highlight">
                  {t(`search.kinds.${f.kind}`)}
                </AppText>
                <AppText variant="strong" tone="text">
                  {f.title}
                </AppText>
              </Card>
            ) : null,
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['10'] },
  // The screen's width, centred: sized to its own words, Android can draw a title wider than it measured and cut it.
  centerText: { textAlign: 'center', alignSelf: 'stretch' },
  start: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
    minHeight: space['12'],
    borderRadius: radius.xl,
    paddingHorizontal: space['5'],
  },
  pressed: { opacity: 0.85 },
  section: { gap: space['3'], marginTop: space['5'] },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space['3'] },
  // In a row a title is sized to its own words, and Android can draw it wider than it measured and cut it ("YOUR").
  headText: { flex: 1 },
  link: { minHeight: space['12'] - space['1'], justifyContent: 'center' },
  planRow: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  planText: { flex: 1, gap: space['1'], minWidth: 0 },
  tag: {
    alignSelf: 'flex-start',
    paddingHorizontal: space['2'],
    paddingVertical: space['1'] / 2,
    borderRadius: radius.full,
  },
});
