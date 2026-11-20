// Add a document (Stage F6; canvas board 4, approved 2026-11-20): one photo of a licence document, taken or chosen and
// made smaller on the phone (Q210), its type from Petra City's Document types list (Q202) and what it is for: the
// whole business or one of its listings (Q203; an applicant has no listings yet, so it is the whole business). With
// `replace`, a new photo for a document: it waits to be checked again.
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { OptionLists, ProviderListings } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { pickDocumentPhoto, sendDocumentPhoto } from '../src/provider/documents';
import type { PhotoSource } from '../src/provider/documents';
import { useTheme } from '../src/theme';
import { AppText, Button, Screen, layout } from '../src/ui';
import { Choices } from '../src/ui/choices';
import { Problem } from '../src/ui/form';

/** The photo's box before and after one is chosen: large enough to see the words. */
const PREVIEW_HEIGHT = space['24'] * 2 + space['6'];

/** The whole business, in the "What it is for" choices. */
const BUSINESS = 'business';

export default function LicenceDocumentAdd() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { state, authed, authedUpload } = useAccount();
  const { replace } = useLocalSearchParams<{ replace?: string }>();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const approved = provider?.status === 'approved';
  const [photo, setPhoto] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [forWhat, setForWhat] = useState<string>(BUSINESS);
  const [lists, setLists] = useState<OptionLists | null>(null);
  const [listings, setListings] = useState<ProviderListings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  useEffect(() => {
    if (replace) return;
    let active = true;
    // Petra City's list, and an approved provider's listings; without them the photo is for the whole business.
    authed<{ lists: OptionLists }>('/account/options').then(
      (res) => active && setLists(res.lists),
      (e: unknown) => active && setError(e),
    );
    if (approved) {
      authed<ProviderListings>('/account/listings').then(
        (res) => active && setListings(res),
        () => undefined,
      );
    }
    return () => {
      active = false;
    };
  }, [authed, approved, replace]);

  const types = lists?.document_type ?? [];
  const typeMissing = !replace && types.length > 0 && type === null;
  const listingChoices = listings?.listings ?? [];

  async function pick(source: PhotoSource) {
    setPickError(null);
    try {
      const picked = await pickDocumentPhoto(source);
      if (picked) setPhoto(picked.uri);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      setPickError(
        code === 'camera_denied'
          ? t('documents.addScreen.cameraDenied')
          : code === 'photo_too_big'
            ? t('documents.addScreen.tooBig')
            : t('documents.addScreen.unreadable'),
      );
    }
  }

  async function send() {
    if (!photo || typeMissing) return;
    setBusy(true);
    setError(null);
    try {
      const chosen = listingChoices.find((l) => `${l.type}:${l.id}` === forWhat);
      await sendDocumentPhoto(authedUpload, photo, {
        type,
        listing: chosen ? `${chosen.type}:${chosen.id}` : null,
        replace: replace ?? null,
      });
      router.back();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <Button
      label={busy ? t('common.wait') : t('documents.addScreen.send')}
      onPress={() => void send()}
      disabled={busy || !photo || typeMissing}
    />
  );

  return (
    <Screen footer={footer}>
      <Stack.Screen
        options={{ title: replace ? t('documents.addScreen.replaceTitle') : t('documents.addScreen.title') }}
      />

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('documents.addScreen.photo')}
      </AppText>
      <View style={[styles.preview, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {photo ? (
          <Image
            source={{ uri: photo }}
            style={styles.image}
            contentFit="contain"
            accessibilityLabel={t('documents.addScreen.photoLabel')}
          />
        ) : (
          <AppText tone="muted">{t('documents.addScreen.photoEmpty')}</AppText>
        )}
      </View>
      <View style={styles.pickers}>
        <View style={styles.grow}>
          <Button kind="outline" label={t('documents.addScreen.camera')} onPress={() => void pick('camera')} />
        </View>
        <View style={styles.grow}>
          <Button kind="outline" label={t('documents.addScreen.library')} onPress={() => void pick('library')} />
        </View>
      </View>
      <AppText variant="small" tone="muted" style={layout.gapBelow}>
        {t('documents.addScreen.photoHint')}
      </AppText>
      <Problem text={pickError ?? fieldText(t, error, 'file')} />

      {!replace && types.length > 0 && (
        <>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('documents.addScreen.type')}
          </AppText>
          <AppText variant="small" tone="muted" style={layout.gapBelow}>
            {t('documents.addScreen.typeHint')}
          </AppText>
          <Choices
            label={t('documents.addScreen.type')}
            options={types.map((o) => ({ key: o.value, title: o.label }))}
            selected={type}
            onSelect={setType}
          />
          <Problem text={fieldText(t, error, 'type')} />
        </>
      )}

      {!replace && approved && listingChoices.length > 0 && (
        <>
          <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
            {t('documents.addScreen.for')}
          </AppText>
          <Choices
            label={t('documents.addScreen.for')}
            options={[
              { key: BUSINESS, title: t('documents.business') },
              ...listingChoices.map((l) => ({
                key: `${l.type}:${l.id}`,
                title: l.listing.name || t('documents.untitledListing'),
              })),
            ]}
            selected={forWhat}
            onSelect={setForWhat}
          />
          <AppText variant="small" tone="muted" style={styles.gap}>
            {t('documents.addScreen.forHint')}
          </AppText>
          <Problem text={fieldText(t, error, 'listing')} />
        </>
      )}

      <Problem text={formText(t, error, ['file', 'type', 'listing'])} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['6'], marginBottom: space['2'] },
  preview: {
    height: PREVIEW_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  pickers: { flexDirection: 'row', gap: space['3'], marginTop: space['3'], marginBottom: space['3'] },
  grow: { flex: 1 },
  gap: { marginTop: space['2'] },
});
