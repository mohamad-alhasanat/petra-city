// List parts (task 2.4): filter chips, place and trail cards, the favourite button, and record links.
import { useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { radius, space, todayHours, touchTargetMin } from '@petra-city/shared';
import type { HoursInput } from '@petra-city/shared';
import { useContent, useQuery } from '../content/ContentProvider';
import { isFavourite, setFavourite } from '../content/db';
import type { ContentKind, ContentRecord } from '../content/db';
import { optionLabel, useOptionLabels } from '../content/options';
import { en, formatDistance } from '../content/text';
import { useTheme } from '../theme';
import { RatingLine } from '../reviews/parts';
import { AppText, Card, MediaImage } from './index';

export function Chips({
  items,
  selected,
  onSelect,
}: {
  items: readonly { key: string; label: string }[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {items.map((item) => {
        const on = item.key === selected;
        return (
          <Pressable
            key={item.key}
            onPress={() => onSelect(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              styles.chip,
              on
                ? { backgroundColor: colors.highlightFill }
                : {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
            ]}
          >
            <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** "Open today 06:00–18:00" in one short line, for cards. */
export function OpenLine({ hours }: { hours: unknown }) {
  const { t } = useTranslation();
  const today = todayHours(hours as HoursInput | null, new Date());
  if (today.state === 'none' || today.state === 'unknown') return null;
  return (
    <AppText variant="small" tone={today.state === 'open' ? 'text' : 'muted'}>
      {today.state === 'open'
        ? t('record.openToday', { open: today.open, close: today.close })
        : t('record.closedToday')}
    </AppText>
  );
}

export function PlaceCard({ place }: { place: ContentRecord }) {
  const { t } = useTranslation();
  const labels = useOptionLabels();
  const router = useRouter();
  return (
    <Card
      onPress={() => router.push({ pathname: '/place/[id]', params: { id: place.id } })}
      label={en(place.name)}
      style={styles.flush}
    >
      <MediaImage id={(place.gallery as string[] | undefined)?.[0]} alt="" style={styles.cover} />
      <View style={styles.cardBody}>
        <AppText variant="eyebrow" tone="highlight">
          {optionLabel(labels, 'place_category', place.category, t(`categories.place.${String(place.category)}`))}
        </AppText>
        <AppText variant="title" tone="text">
          {en(place.name)}
        </AppText>
        <RatingLine type="places" id={place.id} short />
        {en(place.summary) !== '' && (
          <AppText tone="muted" numberOfLines={2}>
            {en(place.summary)}
          </AppText>
        )}
        <OpenLine hours={place.hours} />
      </View>
    </Card>
  );
}

export function TrailCard({ trail, closedEdges }: { trail: ContentRecord; closedEdges: ReadonlySet<string> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const facts = [
    typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
    typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
    typeof trail.descent_m === 'number' ? `↓ ${Math.round(trail.descent_m)} m` : null,
    typeof trail.steps_count === 'number' ? t('trails.steps', { count: trail.steps_count }) : null,
  ].filter(Boolean);
  const closed = ((trail.segments as { edge_id: string }[] | undefined) ?? []).some((s) => closedEdges.has(s.edge_id));
  return (
    <Card onPress={() => router.push({ pathname: '/trail/[id]', params: { id: trail.id } })} label={en(trail.name)}>
      {typeof trail.difficulty === 'string' && (
        <AppText variant="eyebrow" tone="highlight">
          {t(`difficulty.${trail.difficulty}`)}
        </AppText>
      )}
      <AppText variant="title" tone="text">
        {en(trail.name)}
      </AppText>
      {facts.length > 0 && <AppText>{facts.join(' · ')}</AppText>}
      <View style={styles.badges}>
        {closed && (
          <View style={[styles.badge, { backgroundColor: colors.attention }]}>
            <AppText variant="small" tone="onAttention">
              {t('trails.partClosed')}
            </AppText>
          </View>
        )}
        {trail.needs_guide === true && (
          <View style={[styles.badge, { borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth }]}>
            <AppText variant="small" tone="text">
              {t('trail.needsGuide')}
            </AppText>
          </View>
        )}
      </View>
    </Card>
  );
}

/**
 * The heart in a record page's header: saved on this phone (task 2.6). `floating`: over a photo (a card's, a page's
 * gallery: Stage F1), on a round dimmed background.
 */
export function FavouriteButton({ kind, id, floating = false }: { kind: ContentKind; id: string; floating?: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { db, refresh } = useContent();
  const on = useQuery((database) => isFavourite(database, kind, id), [kind, id]) ?? false;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={on ? t('trip.unsave') : t('trip.save')}
      accessibilityState={{ selected: on }}
      hitSlop={8}
      style={[styles.heart, floating && { backgroundColor: colors.overlay, borderRadius: radius.full }]}
      onPress={() => {
        if (!db) return;
        void setFavourite(db, kind, id, !on).then(refresh);
      }}
    >
      {/* Over a photo the round background is dark in both themes: sand stands out on it (red would not). */}
      <Heart
        color={floating ? colors.highlightFill : colors.highlight}
        fill={on ? (floating ? colors.highlightFill : colors.highlight) : 'transparent'}
        size={24}
        strokeWidth={2}
      />
    </Pressable>
  );
}

/** Where each kind of record opens. */
export const RECORD_PATH = {
  places: '/place/[id]',
  trails: '/trail/[id]',
  events: '/event/[id]',
  activities: '/experience/[id]',
  amenities: '/service/[id]',
} as const;

const styles = StyleSheet.create({
  chips: { gap: space['2'], paddingVertical: space['1'] },
  chip: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  flush: { padding: 0, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 16 / 9 },
  cardBody: { padding: space['4'], gap: space['1'] },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['2'] },
  badge: { paddingHorizontal: space['3'], paddingVertical: space['1'], borderRadius: radius.full },
  heart: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
});
