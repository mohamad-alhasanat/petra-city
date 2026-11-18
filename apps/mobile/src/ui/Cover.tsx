// The app's pictures that Mohamad may replace in the dashboard (SYSTEM → App visuals): his photo from the content when
// the phone has it, otherwise the image built into the app (approved AI art, images/manifest.json → pnpm images:app),
// otherwise nothing. No "Artistic image" label (Q38, 2026-11-05).
import { Image } from 'expo-image';
import type { ImageStyle, StyleProp } from 'react-native';
import { StyleSheet } from 'react-native';
import { BUILT_IN_VISUALS, radius, space } from '@petra-city/shared';
import type { AppVisualSlot } from '@petra-city/shared';
import { useQuery } from '../content/ContentProvider';
import { getRecord, mediaFile } from '../content/db';
import { APPROVED_IMAGES } from '../images.generated';

/** The file of Mohamad's photo for a slot, once the phone has downloaded it; null otherwise. */
export function useVisualFile(slot: AppVisualSlot): string | null {
  return (
    useQuery(
      async (db) => {
        const visual = await getRecord(db, 'visuals', slot);
        return visual ? mediaFile(db, String(visual.media_id)) : null;
      },
      [slot],
    ) ?? null
  );
}

/** Whether a slot has a picture to show (Mohamad's photo on the phone, or a built-in one). */
export function useHasVisual(slot: AppVisualSlot): boolean {
  const file = useVisualFile(slot);
  const builtInSlot = BUILT_IN_VISUALS[slot];
  return file !== null || Boolean(builtInSlot && APPROVED_IMAGES[builtInSlot]);
}

/** A slot's picture, or nothing when it has none. */
export function VisualImage({ slot, style }: { slot: AppVisualSlot; style: StyleProp<ImageStyle> }) {
  const file = useVisualFile(slot);
  const builtInSlot = BUILT_IN_VISUALS[slot];
  const builtIn = builtInSlot ? APPROVED_IMAGES[builtInSlot] : undefined;
  const source = file ? { uri: file } : builtIn?.source;
  if (!source) return null;
  return <Image source={source} style={style} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />;
}

/** A section's wide cover picture (task 2.9, section covers). */
export function Cover({ slot }: { slot: AppVisualSlot }) {
  return <VisualImage slot={slot} style={styles.cover} />;
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius.xl, marginBottom: space['4'] },
});
