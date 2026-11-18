// "How we order results" (Stage F1; Mohamad, 2026-11-18, Q170–Q172; canvas screen 6): the Petra City order in plain
// words, the same for every visitor. Its numbers come from the order itself (packages/shared/src/ranking.ts), so the
// words and the order never disagree.
import { Stack } from 'expo-router';
import { BadgeCheck, CalendarCheck, Camera, ShieldCheck, Sprout, Star, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { BOOKED_WEIGHTS, MAX_PINS, NOT_BOOKED_WEIGHTS, radius, space } from '@petra-city/shared';
import type { RankWeights } from '@petra-city/shared';
import { useTheme } from '../src/theme';
import { AppText, Card, Screen, layout } from '../src/ui';

const PARTS: readonly { key: keyof RankWeights; icon: LucideIcon }[] = [
  { key: 'rating', icon: Star },
  { key: 'quality', icon: Camera },
  { key: 'reliability', icon: CalendarCheck },
  { key: 'fresh', icon: Sprout },
];
const NEVER = ['payment', 'offers', 'stars', 'distance', 'bookings'] as const;

export default function HowWeOrder() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const top = Math.max(...PARTS.map((p) => BOOKED_WEIGHTS[p.key]));
  return (
    <Screen>
      <Stack.Screen options={{ title: t('order.title') }} />
      <Card style={styles.promise}>
        <View style={layout.row}>
          <ShieldCheck color={colors.highlight} size={24} strokeWidth={2} />
          <AppText variant="strong" tone="text" style={styles.grow}>
            {t('order.promise')}
          </AppText>
        </View>
      </Card>

      <View style={[layout.section, styles.gap]}>
        <AppText variant="title" tone="text" header>
          {t('order.picksTitle')}
        </AppText>
        <AppText>{t('order.picks', { count: MAX_PINS })}</AppText>
        <View style={[styles.label, { backgroundColor: colors.highlightFill }]}>
          <BadgeCheck color={colors.onHighlightFill} size={16} strokeWidth={2} />
          <AppText variant="small" style={{ color: colors.onHighlightFill }}>
            {t('pages.recommended')}
          </AppText>
        </View>
      </View>

      <View style={[layout.section, styles.gap]}>
        <AppText variant="title" tone="text" header>
          {t('order.scoreTitle')}
        </AppText>
        <AppText>{t('order.score')}</AppText>
        {PARTS.map(({ key, icon: Icon }) => (
          <View key={key} style={styles.part}>
            <View style={layout.row}>
              <Icon color={colors.highlight} size={20} strokeWidth={2} />
              <AppText variant="strong" tone="text" style={styles.grow}>
                {t(`order.parts.${key}`)}
              </AppText>
              <AppText variant="strong" tone="highlight">
                {String(BOOKED_WEIGHTS[key])}
              </AppText>
            </View>
            <View style={[styles.track, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.bar,
                  { width: `${(BOOKED_WEIGHTS[key] / top) * 100}%`, backgroundColor: colors.highlight },
                ]}
              />
            </View>
            <AppText variant="small" tone="muted">
              {t(`order.hints.${key}`)}
            </AppText>
          </View>
        ))}
        <Card>
          <AppText variant="small" tone="body">
            {t('order.notBooked', {
              rating: NOT_BOOKED_WEIGHTS.rating,
              quality: NOT_BOOKED_WEIGHTS.quality,
              fresh: NOT_BOOKED_WEIGHTS.fresh,
            })}
          </AppText>
        </Card>
      </View>

      <View style={[layout.section, styles.gap]}>
        <AppText variant="title" tone="text" header>
          {t('order.neverTitle')}
        </AppText>
        {NEVER.map((key) => (
          <View key={key} style={layout.row}>
            <X color={colors.highlight} size={18} strokeWidth={2} />
            <AppText>{t(`order.never.${key}`)}</AppText>
          </View>
        ))}
      </View>

      <View style={[layout.section, styles.gap]}>
        <AppText variant="title" tone="text" header>
          {t('order.tiesTitle')}
        </AppText>
        <AppText>{t('order.ties')}</AppText>
      </View>

      <View style={[layout.section, styles.gap]}>
        <AppText variant="title" tone="text" header>
          {t('order.ownTitle')}
        </AppText>
        <AppText>{t('order.own')}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  promise: { gap: space['2'] },
  grow: { flex: 1 },
  gap: { gap: space['3'] },
  label: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'] + space['1'] / 2,
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
  },
  part: { gap: space['2'], marginTop: space['1'] },
  track: { height: space['1'] + space['1'] / 2, borderRadius: radius.full, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radius.full },
});
