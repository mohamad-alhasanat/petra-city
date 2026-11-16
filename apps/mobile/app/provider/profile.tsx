// Provider Mode → Account → Business profile (B3, Mohamad 2026-11-09; Q95; the canvas's Business profile screen, P5):
// the cover photo and logo (their own photos, from the phone), the name shown to visitors, a short about, the languages
// they speak, and a preview of the "Hosted by" card. "Send for review" is the one action; a change can be saved
// without sending. Mohamad reviews it like a listing: the app keeps the approved profile meanwhile (Q86). Photos are
// sent as they are added. No phone numbers, links or emails (Q89). Needs a connection.
import { Stack } from 'expo-router';
import { Image } from 'expo-image';
import { CircleCheck, ImagePlus, Lock } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { PROFILE_ABOUT_MAX, radius, space, touchTargetMin } from '@petra-city/shared';
import type { OptionLists, ProfilePhotoSlot, ProviderProfileView } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { checkAbove, fieldText, formText } from '../../src/account/errors';
import { PROVIDER_APP_CATEGORY } from '../../src/provider/cards';
import { useTheme } from '../../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';
import { MultiChoiceList, Problem, TextField } from '../../src/ui/form';
import { HostCardView } from '../../src/ui/host';
import { pickPhoto } from '../../src/ui/photos';

export default function BusinessProfile() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { authed, authedUpload, authedSource } = useAccount();
  const [view, setView] = useState<ProviderProfileView | null>(null);
  const [lists, setLists] = useState<OptionLists | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [languages, setLanguages] = useState<string[]>([]);
  const [busy, setBusy] = useState<'save' | 'send' | ProfilePhotoSlot | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [profile, options] = await Promise.all([
        authed<ProviderProfileView>('/account/provider/profile'),
        authed<{ lists: OptionLists }>('/account/options'),
      ]);
      setView(profile);
      setLists(options.lists);
      setName(profile.profile.display_name);
      setAbout(profile.profile.about);
      setLanguages([...profile.profile.languages]);
    } catch (e) {
      setLoadError(e);
    }
  }, [authed]);
  useEffect(() => {
    void load();
  }, [load]);

  if (loadError !== null) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('profile.title') }} />
        <Notice kind="attention">
          <AppText tone="onAttention">{formText(t, loadError)}</AppText>
        </Notice>
        <View style={layout.section}>
          <Button kind="secondary" label={t('provider.retry')} onPress={() => void load()} />
        </View>
      </Screen>
    );
  }
  if (!view || !lists) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('profile.title') }} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.highlight} />
          <AppText tone="muted">{t('provider.loading')}</AppText>
        </View>
      </Screen>
    );
  }

  const current = view;
  const waiting = current.state === 'waiting' || current.state === 'change_waiting';
  // Petra City's languages: a provider's own waiting option is for their listings (Part 4).
  const languageOptions = (lists.language ?? [])
    .filter((o) => !o.waiting)
    .map((o) => ({ value: o.value, label: o.label }));
  const languageWords = languages.map((v) => languageOptions.find((o) => o.value === v)?.label ?? v);
  const speaks =
    languageWords.length <= 1
      ? (languageWords[0] ?? '')
      : `${languageWords.slice(0, -1).join(', ')}${t('host.and')}${languageWords.at(-1)}`;

  async function save(send: boolean) {
    setBusy(send ? 'send' : 'save');
    setError(null);
    setDone(null);
    try {
      const next = await authed<ProviderProfileView>('/account/provider/profile', {
        method: 'POST',
        body: { revision: current.revision, data: { display_name: name, about, languages }, send },
      });
      setView(next);
      setDone(send ? t('profile.sent') : t('profile.saved'));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function addPhoto(slot: ProfilePhotoSlot) {
    setError(null);
    setDone(null);
    try {
      const photo = await pickPhoto(slot === 'logo' ? [1, 1] : [16, 9]);
      if (!photo) return;
      setBusy(slot);
      const blob = await (await fetch(photo.uri)).blob();
      setView(
        await authedUpload<ProviderProfileView>(
          `/account/provider/profile/photos/${slot}?width=${photo.width}&height=${photo.height}`,
          blob,
          'image/webp',
        ),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function removePhoto(slot: ProfilePhotoSlot) {
    setBusy(slot);
    setError(null);
    setDone(null);
    try {
      setView(
        await authed<ProviderProfileView>(`/account/provider/profile/photos/${slot}/remove`, {
          method: 'POST',
          body: {},
        }),
      );
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  const ready = name.trim() !== '' && about.trim() !== '';
  const labels = {
    display_name: t('profile.name'),
    about: t('profile.about'),
    languages: t('profile.languages'),
    file: t('profile.photos'),
  };
  const logo = current.logo;
  const cover = current.cover;

  return (
    <Screen
      footer={
        <View style={styles.footer}>
          <Problem text={checkAbove(t, error, labels)} />
          <Problem text={formText(t, error, Object.keys(labels))} />
          {done && (
            <View style={styles.doneRow} accessibilityLiveRegion="polite">
              <CircleCheck color={colors.highlight} size={18} strokeWidth={2} />
              <AppText variant="small" tone="text" style={styles.grow}>
                {done}
              </AppText>
            </View>
          )}
          <Button
            label={busy === 'send' ? t('common.wait') : t('provider.form.send')}
            onPress={() => void save(true)}
            disabled={busy !== null || !ready}
          />
          {!waiting && (
            <View style={styles.center}>
              <TextLink label={t('provider.form.saveOnly')} onPress={() => void save(false)} />
            </View>
          )}
        </View>
      }
    >
      <Stack.Screen options={{ title: t('profile.title') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('profile.intro')}
      </AppText>

      {current.state === 'sent_back' && current.review_note && (
        <View style={layout.gapBelow}>
          <Notice kind="attention">
            <AppText variant="strong" tone="onAttention">
              {t('provider.state.sent_back')}
            </AppText>
            <AppText tone="onAttention">{t('provider.reason', { note: current.review_note })}</AppText>
          </Notice>
        </View>
      )}
      {(waiting || current.live) && current.state !== 'sent_back' && (
        <View style={layout.gapBelow}>
          <Notice>
            <AppText>{t(`profile.status.${current.state}`)}</AppText>
          </Notice>
        </View>
      )}

      {/* The cover photo, with the logo over its corner, as on the provider's page. */}
      <View>
        {cover ? (
          <Image
            source={authedSource(cover.url)}
            style={styles.cover}
            contentFit="cover"
            accessibilityLabel={t('profile.cover')}
          />
        ) : (
          <View style={[styles.cover, styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ImagePlus color={colors.textMuted} size={28} strokeWidth={2} />
          </View>
        )}
        <View style={[styles.logoRing, { backgroundColor: colors.bg }]}>
          {logo ? (
            <Image
              source={authedSource(logo.url)}
              style={styles.logo}
              contentFit="cover"
              accessibilityLabel={t('profile.logo')}
            />
          ) : (
            <View style={[styles.logo, styles.empty, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <ImagePlus color={colors.textMuted} size={22} strokeWidth={2} />
            </View>
          )}
        </View>
      </View>
      <View style={styles.photoActions}>
        <PhotoButton
          label={busy === 'logo' ? t('provider.photos.sending') : logo ? t('profile.changeLogo') : t('profile.addLogo')}
          disabled={busy !== null}
          onPress={() => void addPhoto('logo')}
        />
        <PhotoButton
          label={
            busy === 'cover' ? t('provider.photos.sending') : cover ? t('profile.changeCover') : t('profile.addCover')
          }
          disabled={busy !== null}
          onPress={() => void addPhoto('cover')}
        />
      </View>
      {/* Each "Remove" under its own button. */}
      <View style={styles.removeRow}>
        <View style={styles.removeCell}>
          {logo && <TextLink label={t('profile.removeLogo')} onPress={() => void removePhoto('logo')} />}
        </View>
        <View style={styles.removeCell}>
          {cover && <TextLink label={t('profile.removeCover')} onPress={() => void removePhoto('cover')} />}
        </View>
      </View>
      <AppText variant="small" tone="muted" style={styles.photoHint}>
        {t('profile.photosHint')}
      </AppText>
      <Problem text={fieldText(t, error, 'file')} />

      <View style={styles.fields}>
        <TextField
          label={t('profile.name')}
          hint={t('profile.nameHint')}
          value={name}
          onChangeText={setName}
          maxLength={200}
          error={fieldText(t, error, 'display_name')}
        />
        <TextField
          label={t('profile.about')}
          hint={`${t('profile.aboutHint')} ${t('profile.characters', { count: about.trim().length, max: PROFILE_ABOUT_MAX })}`}
          value={about}
          onChangeText={setAbout}
          multiline
          maxLength={PROFILE_ABOUT_MAX}
          error={fieldText(t, error, 'about')}
        />
        <MultiChoiceList
          label={t('profile.languages')}
          hint={t('profile.languagesHint')}
          options={languageOptions}
          values={languages}
          onChange={setLanguages}
          empty={t('provider.form.listEmpty')}
          error={fieldText(t, error, 'languages')}
        />
        <View style={[styles.locked, { borderColor: colors.border }]}>
          <Lock color={colors.textMuted} size={18} strokeWidth={2} />
          <AppText variant="small" tone="muted" style={styles.grow}>
            {t('profile.offer')}
          </AppText>
          <AppText tone="text">{t(`categories.names.${PROVIDER_APP_CATEGORY[current.category]}`)}</AppText>
        </View>
      </View>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('profile.preview')}
      </AppText>
      <Card>
        <HostCardView
          name={name.trim() || t('profile.namePlaceholder')}
          languages={speaks}
          logo={logo ? <Image source={authedSource(logo.url)} style={styles.previewLogo} contentFit="cover" /> : null}
          chevron
        />
      </Card>
      <AppText variant="small" tone="muted" style={styles.previewHint}>
        {t('profile.previewHint')}
      </AppText>
    </Screen>
  );
}

/** "Change the logo", "Add a cover photo": an outlined pill, 44 pt tall. */
function PhotoButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.pill,
        { borderColor: colors.highlight, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      <AppText variant="strong" tone="highlight">
        {label}
      </AppText>
    </Pressable>
  );
}

const LOGO = space['16'] + space['2'];
const PREVIEW_LOGO = space['12'] + space['1'];

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space['3'], paddingVertical: space['2'] },
  footer: { gap: space['2'] },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space['2'] },
  grow: { flex: 1 },
  cover: { width: '100%', aspectRatio: 16 / 9, borderRadius: radius['2xl'] },
  empty: { alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth },
  logoRing: {
    position: 'absolute',
    start: space['4'],
    bottom: -(LOGO / 2),
    padding: space['1'],
    borderRadius: radius.xl,
  },
  logo: { width: LOGO, height: LOGO, borderRadius: radius.lg },
  // Under the cover, clear of the logo over its corner.
  photoActions: { flexDirection: 'row', gap: space['3'], marginTop: LOGO / 2 + space['4'] },
  pill: {
    flex: 1,
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRow: { flexDirection: 'row', gap: space['3'] },
  removeCell: { flex: 1, alignItems: 'center' },
  photoHint: { marginTop: space['2'] },
  fields: { marginTop: space['5'] },
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    minHeight: touchTargetMin + space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  heading: { marginTop: space['6'], marginBottom: space['3'] },
  previewLogo: { width: PREVIEW_LOGO, height: PREVIEW_LOGO, borderRadius: radius.lg },
  previewHint: { marginTop: space['2'] },
});
