// The categories on screen (Mohamad, 2026-11-06): their icons and covers, the Explore category cards, and the picture a
// record shows on a card. Lucide icons, outline, 2 px (BRAND.md); covers are approved AI art only.
import { Image } from 'expo-image';
import {
  BadgePercent,
  BedDouble,
  Binoculars,
  Bus,
  Flag,
  Landmark,
  LifeBuoy,
  Ticket,
  Utensils,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { ImageStyle, StyleProp } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { Category } from '../content/categories';
import type { ContentKind, ContentRecord } from '../content/db';
import { APPROVED_IMAGES } from '../images.generated';
import { useTheme } from '../theme';
import { EXPERIENCE_ART } from './Art';
import type { CoverSlot } from './Cover';
import { AppText, Card, MediaImage } from './index';

export const CATEGORY_ICON: Record<Category, LucideIcon> = {
  archaeological_sites: Landmark,
  things_to_do: Ticket,
  tour_guides: Flag,
  restaurants: Utensils,
  accommodation: BedDouble,
  viewpoints: Binoculars,
  transportation: Bus,
  services: LifeBuoy,
  offers: BadgePercent,
};

/** Each category's cover: an approved section cover where one fits; the others come with a later image batch. */
export const CATEGORY_COVER: Record<Category, CoverSlot | null> = {
  archaeological_sites: 'cover-archaeological-site',
  things_to_do: 'cover-experiences-events',
  tour_guides: null,
  restaurants: null,
  accommodation: null,
  viewpoints: 'cover-nature-viewpoints',
  transportation: null,
  services: 'cover-services',
  offers: null,
};

/** One of the Explore screen's category cards: its cover (when approved), icon, name and how many it lists. */
export function CategoryCard({ category, count, onPress }: { category: Category; count: number; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const Icon = CATEGORY_ICON[category];
  const slot = CATEGORY_COVER[category];
  const cover = slot ? APPROVED_IMAGES[slot] : undefined;
  const name = t(`categories.names.${category}`);
  return (
    <Card onPress={onPress} label={name} style={styles.flush}>
      {cover && (
        <Image source={cover.source} style={styles.cover} contentFit="cover" accessibilityIgnoresInvertColors />
      )}
      <View style={styles.body}>
        <View style={[styles.icon, { backgroundColor: colors.highlightFill }]}>
          <Icon color={colors.onHighlightFill} size={22} strokeWidth={2} />
        </View>
        <View style={styles.text}>
          <AppText variant="title" tone="text">
            {name}
          </AppText>
          <AppText variant="small" tone="muted">
            {count === 0 ? t('categories.none') : t('categories.count', { count })}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

export type Picture = { readonly media: string } | { readonly art: string } | null;

/**
 * The picture a record shows on a card: a place's first photo (always a real photo, CLAUDE.md), the linked place's photo
 * for an event, the approved picture of an experience's type, a trail point's field photo. Services have none.
 */
export function pictureOf(
  kind: ContentKind | 'nodes',
  record: ContentRecord | null,
  places: ReadonlyMap<string, ContentRecord>,
): Picture {
  if (!record) return null;
  const firstPhoto = (place: ContentRecord | undefined) => (place?.gallery as string[] | undefined)?.[0];
  if (kind === 'places') {
    const photo = firstPhoto(record);
    return photo ? { media: photo } : null;
  }
  if (kind === 'events') {
    const photo = firstPhoto(places.get(String(record.place_id)));
    return photo ? { media: photo } : null;
  }
  if (kind === 'activities') {
    const slot = EXPERIENCE_ART[String(record.kind)];
    return slot && APPROVED_IMAGES[slot] ? { art: slot } : null;
  }
  if (kind === 'nodes' && typeof record.photo_media_id === 'string') return { media: record.photo_media_id };
  return null;
}

/** A picture from pictureOf, filling the given box. */
export function PictureView({ picture, style }: { picture: Picture; style: StyleProp<ImageStyle> }) {
  if (!picture) return null;
  if ('media' in picture) return <MediaImage id={picture.media} alt="" style={style} />;
  const art = APPROVED_IMAGES[picture.art];
  if (!art) return null;
  return <Image source={art.source} style={style} contentFit="cover" accessibilityIgnoresInvertColors />;
}

const styles = StyleSheet.create({
  flush: { padding: 0, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 21 / 9 },
  body: { flexDirection: 'row', alignItems: 'center', gap: space['3'], padding: space['4'] },
  icon: {
    width: space['10'],
    height: space['10'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: space['1'] },
});
