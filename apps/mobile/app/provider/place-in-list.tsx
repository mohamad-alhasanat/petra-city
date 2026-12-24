// Provider Mode → a live listing → "Your place in the list" (Stage F1; Mohamad, 2026-11-18, Q170–Q172; canvas screen
// 12): where it stands in the Petra City order of its page, its score and each part, and what would move it up, with
// the points each tip is worth. Only the provider's own numbers; nobody can pay to move up (Q172). Needs a connection.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { CalendarCheck, Camera, Clock, FileText, Info, ListChecks, Tag } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { QUALITY_CHARACTERS, QUALITY_PHOTOS, radius, rankTips, space, touchTargetMin } from '@petra-city/shared';
import type { ListingRank, RankTip, RankedCategory } from '@petra-city/shared';
import { positionWords } from '../../src/content/ordinal';
import { LoadError, Loading, listingHref, listingName } from '../../src/provider/cards';
import { useProviderListings } from '../../src/provider/useProviderListings';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';

/** "2 Jan" for a Petra day. */
const dayWords = (day: string): string =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const one = (value: number): string => (Math.round(value * 10) / 10).toFixed(1);

function Part({ title, points, max, line }: { title: string; points: number; max: number; line: string | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={styles.part}>
      <View style={layout.row}>
        <AppText variant="strong" tone="text" style={styles.grow}>
          {title}
        </AppText>
        <AppText variant="strong" tone="highlight">
          {t('rank.points', { points: one(points), max })}
        </AppText>
      </View>
      <View style={[styles.track, { backgroundColor: colors.border }]}>
        <View
          style={[
            styles.bar,
            { width: `${max > 0 ? Math.min(100, (points / max) * 100) : 0}%`, backgroundColor: colors.highlight },
          ]}
        />
      </View>
      {line ? (
        <AppText variant="small" tone="muted">
          {line}
        </AppText>
      ) : null}
    </View>
  );
}

const TIP_ICON: Record<RankTip['kind'], LucideIcon> = {
  photos: Camera,
  characters: FileText,
  details: ListChecks,
  price: Tag,
  times: Clock,
};

function tipWords(t: TFunction, tip: RankTip, category: RankedCategory): string {
  switch (tip.kind) {
    case 'photos':
      return t('rank.tips.photos', { count: tip.count });
    case 'characters':
      return t('rank.tips.characters', { count: tip.count });
    case 'details':
      return t('rank.tips.details', {
        count: tip.keys.length,
        keys: tip.keys.map((k) => t(`rank.detailKeys.${k}`)).join(', '),
      });
    case 'price':
      // A restaurant's price is its level or its range in words (Stage F10).
      return category === 'restaurants' ? t('rank.tips.priceRestaurant') : t('rank.tips.price');
    default:
      return t('rank.tips.times');
  }
}

function Details({ rank }: { rank: ListingRank }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { parts, weights, quality } = rank;
  const answered = quality.details.filter((d) => d.answered).length;
  const tips = rankTips(rank.category, quality);
  return (
    <>
      <Card style={styles.head}>
        <View style={styles.position}>
          <AppText variant="display" tone="highlight">
            {positionWords(t, rank.position)}
          </AppText>
          <AppText tone="text" style={styles.grow}>
            {t('rank.of', { total: rank.total, page: t(`categories.names.${rank.category}`) })}
          </AppText>
        </View>
        <AppText tone="text">{t('rank.score', { score: one(parts.total) })}</AppText>
        <AppText variant="small" tone="muted">
          {rank.pinned
            ? t('rank.pinned')
            : rank.pinned_above > 0
              ? t('rank.pinnedAbove', { count: rank.pinned_above })
              : t('rank.noPinsAbove')}{' '}
          {t('rank.noPay')}
        </AppText>
      </Card>

      <View style={[layout.section, styles.parts]}>
        <Part
          title={t('rank.parts.rating')}
          points={parts.rating}
          max={weights.rating}
          line={
            rank.rating.count > 0 && rank.rating.average !== null
              ? t('rank.ratingLine', { average: rank.rating.average.toFixed(1), count: rank.rating.count })
              : t('rank.ratingNone')
          }
        />
        <Part
          title={t('rank.parts.quality')}
          points={parts.quality}
          max={weights.quality}
          line={t('rank.qualityLine', {
            photos: Math.min(quality.photos, QUALITY_PHOTOS),
            maxPhotos: QUALITY_PHOTOS,
            characters: Math.min(quality.characters, QUALITY_CHARACTERS),
            maxCharacters: QUALITY_CHARACTERS,
            details: answered,
            questions: quality.details.length,
          })}
        />
        {weights.reliability > 0 && (
          <Part
            title={t('rank.parts.reliability')}
            points={parts.reliability}
            max={weights.reliability}
            line={
              rank.reliability && rank.reliability.total > 0
                ? t('rank.reliabilityLine', { good: rank.reliability.good, total: rank.reliability.total })
                : t('rank.reliabilityNone')
            }
          />
        )}
        <Part
          title={t('rank.parts.fresh')}
          points={parts.fresh}
          max={weights.fresh}
          line={
            rank.fresh_ends_on === null
              ? null
              : parts.fresh > 0
                ? t('rank.freshUntil', { date: dayWords(rank.fresh_ends_on) })
                : t('rank.freshEnded')
          }
        />
      </View>

      <Card style={[layout.section, styles.tips, { borderColor: colors.highlight }]}>
        <AppText variant="title" tone="text" header>
          {t('rank.moveUp')}
        </AppText>
        {tips.map((tip) => {
          const Icon = TIP_ICON[tip.kind];
          return (
            <View key={tip.kind} style={styles.tip}>
              <Icon color={colors.highlight} size={20} strokeWidth={2} />
              <AppText tone="text" style={styles.grow}>
                {tipWords(t, tip, rank.category)}
              </AppText>
              <AppText variant="strong" tone="highlight">
                {t('rank.gain', { points: one(tip.points) })}
              </AppText>
            </View>
          );
        })}
        {weights.reliability > 0 && (
          <View style={styles.tip}>
            <CalendarCheck color={colors.highlight} size={20} strokeWidth={2} />
            <AppText tone="text" style={styles.grow}>
              {t('rank.tips.bookings')}
            </AppText>
          </View>
        )}
        {tips.length === 0 && weights.reliability === 0 && <AppText tone="muted">{t('rank.allDone')}</AppText>}
      </Card>

      <Pressable
        onPress={() => router.push('/how-we-order')}
        accessibilityRole="link"
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Info color={colors.highlight} size={18} strokeWidth={2} />
        <AppText variant="strong" tone="highlight">
          {t('rank.how')}
        </AppText>
      </Pressable>
    </>
  );
}

export default function PlaceInList() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useProviderListings();
  const item = data?.listings.find((l) => l.id === id) ?? null;
  return (
    <Screen
      footer={item ? <Button label={t('rank.edit')} onPress={() => router.push(listingHref(item))} /> : undefined}
    >
      <Stack.Screen options={{ title: t('rank.title') }} />
      {!data && error === null && <Loading />}
      {!data && error !== null && <LoadError error={error} onRetry={() => void reload()} />}
      {data && !item && <AppText tone="muted">{t('rank.missing')}</AppText>}
      {item && !item.rank && <AppText tone="muted">{t('rank.notLive')}</AppText>}
      {item?.rank && (
        <>
          <AppText variant="strong" tone="text" style={layout.gapBelow} numberOfLines={2}>
            {listingName(t, item.listing)}
          </AppText>
          <Details rank={item.rank} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  head: { gap: space['2'] },
  position: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  parts: { gap: space['4'] },
  part: { gap: space['2'] },
  track: { height: space['1'] + space['1'] / 2, borderRadius: radius.full, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radius.full },
  tips: { gap: space['3'], borderWidth: 1 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: space['3'], minHeight: touchTargetMin - space['2'] },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    minHeight: touchTargetMin,
    marginTop: space['4'],
  },
  pressed: { opacity: 0.85 },
});
