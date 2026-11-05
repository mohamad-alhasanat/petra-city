// Approved AI art at 3:2 (task 2.9): experience moods, the empty, offline and download screens, and alert pictures.
// Approved images only (images/manifest.json → pnpm images:app): nothing shows for a slot that has none.
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import { useContent } from '../content/ContentProvider';
import { APPROVED_IMAGES } from '../images.generated';
import { AppText } from './index';

/** Each experience type's mood picture (a Viator tour has none). */
export const EXPERIENCE_ART: Partial<Record<string, string>> = {
  petra_by_night: 'experience-petra-by-night',
  cooking: 'experience-cooking',
  turkish_bath: 'experience-turkish-bath',
  bedouin_dinner: 'experience-bedouin-dinner',
  horses: 'experience-horse-riding',
  craft_workshop: 'experience-craft-workshops',
  siq_experience: 'experience-siq',
};

/** Each alert type's picture ("other" has none). */
export const ALERT_ART: Partial<Record<string, string>> = {
  flood: 'alert-flood',
  heat: 'alert-heat',
  closure: 'alert-trail-closure',
};

export function Art({ slot }: { slot: string | undefined }) {
  const image = slot ? APPROVED_IMAGES[slot] : undefined;
  if (!image) return null;
  return (
    <Image
      source={image.source}
      style={styles.art}
      contentFit="cover"
      transition={200}
      accessibilityIgnoresInvertColors
    />
  );
}

/** A list with nothing in it yet. Before any content is on the phone, the content notice speaks instead. */
export function EmptyState({ text }: { text: string }) {
  const { version } = useContent();
  if (version === null) return null;
  return (
    <View style={styles.empty}>
      <Art slot="state-empty" />
      <AppText tone="muted" style={styles.emptyText}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  art: { width: '100%', aspectRatio: 3 / 2, borderRadius: radius.xl },
  empty: { gap: space['3'], marginTop: space['2'] },
  emptyText: { textAlign: 'center' },
});
