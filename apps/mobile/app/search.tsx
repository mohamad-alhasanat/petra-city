// Search (task 2.6): offline, over the content on the phone: places, trails, events, experiences and services. Each
// result shows its first photo (an experience without one: its kind's picture; the others: their category's icon), its
// kind in words and its rating (Stage F1, canvas screen 11).
import { Stack, useRouter } from 'expo-router';
import { CalendarDays, Footprints, MapPin } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { EXPERIENCE_ART, radius, space, touchTargetMin } from '@petra-city/shared';
import type { ListingType } from '@petra-city/shared';
import { categoryOf } from '../src/content/categories';
import { useQuery } from '../src/content/ContentProvider';
import { searchRecords } from '../src/content/db';
import type { SearchHit } from '../src/content/db';
import { optionLabel, useOptionLabels } from '../src/content/options';
import { formatDistance } from '../src/content/text';
import { describeWhen } from '../src/content/when';
import { RatingLine } from '../src/reviews/parts';
import { useTheme } from '../src/theme';
import { AppText, Screen, layout, typeScale } from '../src/ui';
import { CATEGORY_ICON, PictureView } from '../src/ui/categories';
import { RECORD_PATH } from '../src/ui/lists';

const KINDS = ['places', 'trails', 'events', 'activities', 'amenities'] as const;
const LISTINGS: readonly string[] = ['places', 'activities', 'amenities'];

function HitRow({ hit }: { hit: SearchHit }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const labels = useOptionLabels();
  const router = useRouter();
  const { record } = hit;
  const photo = LISTINGS.includes(hit.kind) ? (record.gallery as string[] | undefined)?.[0] : undefined;
  const art = hit.kind === 'activities' && !photo ? EXPERIENCE_ART[String(record.kind)] : undefined;
  const category = categoryOf(hit.kind, record);
  const Icon: LucideIcon =
    hit.kind === 'trails'
      ? Footprints
      : hit.kind === 'events'
        ? CalendarDays
        : category
          ? CATEGORY_ICON[category]
          : MapPin;
  const line =
    hit.kind === 'events'
      ? (describeWhen(record, t)[0] ?? '')
      : hit.kind === 'trails'
        ? typeof record.length_m === 'number'
          ? formatDistance(record.length_m)
          : ''
        : hit.kind === 'activities'
          ? optionLabel(
              labels,
              'activity_kind',
              record.kind,
              t(`experiences.kinds.${String(record.kind)}`, { defaultValue: '' }),
            )
          : hit.kind === 'places'
            ? optionLabel(labels, 'place_category', record.category, t(`categories.place.${String(record.category)}`))
            : optionLabel(labels, 'amenity_type', record.type, t(`amenities.${String(record.type)}`));
  return (
    <Pressable
      onPress={() =>
        router.push({ pathname: RECORD_PATH[hit.kind as keyof typeof RECORD_PATH], params: { id: hit.id } })
      }
      accessibilityRole="button"
      accessibilityLabel={[hit.title, line].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, { borderBottomColor: colors.border }, pressed && styles.pressed]}
    >
      <View style={[styles.thumb, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {photo ? (
          <PictureView picture={{ media: photo }} style={styles.fill} />
        ) : art ? (
          <PictureView picture={{ art }} style={styles.fill} />
        ) : (
          <Icon color={colors.highlight} size={22} strokeWidth={2} />
        )}
      </View>
      <View style={styles.text}>
        <AppText variant="strong" tone="text" numberOfLines={2}>
          {hit.title}
        </AppText>
        {line !== '' && (
          <AppText variant="small" tone="muted" numberOfLines={1}>
            {line}
          </AppText>
        )}
        {LISTINGS.includes(hit.kind) && <RatingLine type={hit.kind as ListingType} id={hit.id} short />}
      </View>
    </Pressable>
  );
}

export default function SearchScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const hits = useQuery((db) => searchRecords(db, query), [query]) ?? [];
  return (
    <Screen>
      <Stack.Screen options={{ title: t('search.title') }} />
      <TextInput
        value={query}
        onChangeText={setQuery}
        autoFocus
        placeholder={t('search.placeholder')}
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        accessibilityLabel={t('search.placeholder')}
        style={[
          styles.input,
          typeScale.body,
          { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      />
      {query.trim() !== '' && hits.length === 0 && (
        <AppText tone="muted" style={layout.section}>
          {t('search.none', { query: query.trim() })}
        </AppText>
      )}
      {KINDS.map((kind) => {
        const items = hits.filter((h) => h.kind === kind);
        if (items.length === 0) return null;
        return (
          <View key={kind} style={layout.section}>
            <AppText variant="eyebrow" tone="highlight">
              {t(`search.kinds.${kind}`)}
            </AppText>
            {items.map((hit) => (
              <HitRow key={hit.id} hit={hit} />
            ))}
          </View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: touchTargetMin + space['1'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'] + space['1'] / 2,
    minHeight: touchTargetMin + space['6'],
    paddingVertical: space['2'],
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.85 },
  thumb: {
    width: space['12'] + space['2'],
    height: space['12'] + space['2'],
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: { width: '100%', height: '100%' },
  text: { flex: 1, gap: space['1'] / 2 },
});
