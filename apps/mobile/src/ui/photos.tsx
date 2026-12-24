// A provider's photos of their listing (M2.4; Q81: their own real photos, seen by Mohamad before publishing). A photo
// is picked from the phone's library, made at most 2048 px on its long side and turned into WebP on the phone (the
// server never processes images), then sent; the change waits for review like any other. Tokens only; touch targets
// at least 44 pt.
import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { ImagePlus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { MAX_IMAGE_EDGE, MAX_LISTING_PHOTOS, radius, space, touchTargetMin } from '@petra-city/shared';
import type { ListingPhoto, ProviderListing } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { formText } from '../account/errors';
import { useTheme } from '../theme';
import { AppText, Card } from './index';
import { Problem } from './form';
import { TextLink } from './detail';

/**
 * Picks one photo and makes it ready to send: WebP, at most MAX_IMAGE_EDGE on its long side. Null when cancelled.
 * With an aspect, the phone lets the person crop it to that shape first (a business profile's square logo, B3).
 */
export async function pickPhoto(
  aspect?: [number, number],
): Promise<{ uri: string; width: number; height: number } | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    ...(aspect ? { allowsEditing: true, aspect } : {}),
  });
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const long = Math.max(asset.width, asset.height);
  const context = ImageManipulator.manipulate(asset.uri);
  if (long > MAX_IMAGE_EDGE) {
    context.resize(asset.width >= asset.height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress: 0.8 });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

export function ListingPhotos({
  listing,
  onChanged,
  aside,
  note,
}: {
  listing: ProviderListing;
  onChanged: (next: ProviderListing) => void;
  /** Words at the end of the title's line ("2 added", a driver's vehicle step, Stage H). */
  aside?: string;
  /** One more line under the hint, for what this listing's photos need. */
  note?: string;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authedUpload, authed, authedSource } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const full = listing.photos.length >= MAX_LISTING_PHOTOS;
  const base = `/account/listings/${listing.type}/${listing.id}/photos`;

  async function add() {
    setError(null);
    try {
      const photo = await pickPhoto();
      if (!photo) return;
      setBusy(true);
      const blob = await (await fetch(photo.uri)).blob();
      onChanged(
        await authedUpload<ProviderListing>(`${base}?width=${photo.width}&height=${photo.height}`, blob, 'image/webp'),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function remove(photo: ListingPhoto) {
    setBusy(true);
    setError(null);
    try {
      onChanged(await authed<ProviderListing>(`${base}/${photo.id}/remove`, { method: 'POST', body: {} }));
      setAsking(null);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <View style={styles.titleRow}>
        <AppText variant="strong" tone="text" style={styles.titleText}>
          {t('provider.photos.title')}
        </AppText>
        {aside ? (
          <AppText variant="small" tone="muted">
            {aside}
          </AppText>
        ) : null}
      </View>
      <AppText variant="small" tone="muted">
        {t('provider.photos.hint')}
      </AppText>
      {note ? (
        <AppText variant="small" tone="muted">
          {note}
        </AppText>
      ) : null}
      {listing.photos.length === 0 && (
        <AppText tone="muted" style={styles.gap}>
          {t('provider.photos.none')}
        </AppText>
      )}
      <View style={styles.grid}>
        {listing.photos.map((photo, i) => (
          <View key={photo.id} style={styles.item}>
            <Image
              source={authedSource(photo.url)}
              style={[styles.thumb, { backgroundColor: colors.bg }]}
              contentFit="cover"
              accessibilityLabel={i === 0 ? t('provider.photos.first') : t('provider.photos.photo', { n: i + 1 })}
            />
            {asking === photo.id ? (
              <View>
                <TextLink label={t('provider.photos.removeConfirm')} onPress={() => void remove(photo)} />
                <TextLink label={t('provider.photos.keep')} onPress={() => setAsking(null)} />
              </View>
            ) : (
              <TextLink label={t('provider.photos.remove')} onPress={() => setAsking(photo.id)} />
            )}
          </View>
        ))}
      </View>
      <Pressable
        onPress={() => void add()}
        disabled={busy || full}
        accessibilityRole="button"
        accessibilityState={{ disabled: busy || full }}
        style={({ pressed }) => [
          styles.add,
          { borderColor: colors.highlight, opacity: busy || full ? 0.5 : pressed ? 0.85 : 1 },
        ]}
      >
        {busy ? (
          <ActivityIndicator color={colors.highlight} />
        ) : (
          <ImagePlus color={colors.highlight} size={22} strokeWidth={2} />
        )}
        <AppText variant="strong" tone="highlight">
          {busy ? t('provider.photos.sending') : full ? t('provider.photos.full') : t('provider.photos.add')}
        </AppText>
      </Pressable>
      <Problem text={error ? formText(t, error, []) : null} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: space['5'], gap: space['2'] },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: space['3'] },
  titleText: { flex: 1 },
  gap: { marginTop: space['2'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space['3'], marginTop: space['2'] },
  item: { width: '47%' },
  thumb: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.lg },
  add: {
    minHeight: touchTargetMin,
    marginTop: space['2'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2'],
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: space['4'],
  },
});
