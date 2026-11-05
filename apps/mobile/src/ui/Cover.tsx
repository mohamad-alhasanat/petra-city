// A section's wide cover picture (task 2.9, section covers): approved AI art only, so it is absent until Mohamad
// approves the slot's image (images/manifest.json → pnpm images:app). No "Artistic image" label (Q38, 2026-11-05).
import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { radius, space } from '@petra-city/shared';
import { APPROVED_IMAGES } from '../images.generated';

export type CoverSlot =
  | 'cover-explore'
  | 'cover-archaeological-site'
  | 'cover-district-villages'
  | 'cover-nature-viewpoints'
  | 'cover-trails'
  | 'cover-experiences-events'
  | 'cover-services'
  | 'cover-my-trip';

/** The cover Explore shows for a place filter: its category's own cover, or the Explore cover. */
export function exploreCover(category: string): CoverSlot {
  if (category === 'landmark') return 'cover-archaeological-site';
  if (category === 'village') return 'cover-district-villages';
  if (category === 'nature_viewpoint') return 'cover-nature-viewpoints';
  return 'cover-explore';
}

export function Cover({ slot }: { slot: CoverSlot }) {
  const image = APPROVED_IMAGES[slot];
  if (!image) return null;
  return (
    <Image
      source={image.source}
      style={styles.cover}
      contentFit="cover"
      transition={200}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.xl, marginBottom: space['4'] },
});
