// Onboarding (task 2.7): three short screens on first launch; the images are the approved AI art (2.9 adds the rest).
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import mark from '../assets/splash-icon.png';
import { useContent } from '../src/content/ContentProvider';
import { setMeta } from '../src/content/db';
import { APPROVED_IMAGES } from '../src/images.generated';
import { useTheme } from '../src/theme';
import { AppText, Button } from '../src/ui';

const SLIDES = [
  { key: 'welcome', image: 'onboarding-1', fallback: 'splash' },
  { key: 'offline', image: 'onboarding-2', fallback: null },
  { key: 'care', image: 'onboarding-3', fallback: null },
] as const;

export default function Onboarding() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { db } = useContent();
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index] ?? SLIDES[0];
  const art = APPROVED_IMAGES[slide.image] ?? (slide.fallback ? APPROVED_IMAGES[slide.fallback] : undefined);
  const last = index === SLIDES.length - 1;

  async function finish() {
    if (db) await setMeta(db, 'onboarded', new Date().toISOString());
    router.replace('/');
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={styles.top}>
        <Pressable onPress={() => void finish()} accessibilityRole="button" style={styles.skip}>
          <AppText variant="strong" tone="highlight">
            {t('onboarding.skip')}
          </AppText>
        </Pressable>
      </View>
      <View style={styles.art}>
        {art ? (
          <View style={styles.imageBox}>
            <Image source={art.source} style={styles.image} contentFit="cover" accessibilityIgnoresInvertColors />
            {art.artisticLabel && (
              <View style={[styles.label, { backgroundColor: colors.bg }]}>
                <AppText variant="small" tone="text">
                  {t('record.artistic')}
                </AppText>
              </View>
            )}
          </View>
        ) : (
          <Image source={mark} style={styles.mark} contentFit="contain" accessibilityIgnoresInvertColors />
        )}
      </View>
      <View style={styles.text}>
        <AppText variant="display" tone="text">
          {t(`onboarding.${slide.key}.title`)}
        </AppText>
        <AppText style={styles.body}>{t(`onboarding.${slide.key}.body`)}</AppText>
        <View style={styles.dots} accessibilityLabel={t('onboarding.step', { n: index + 1, total: SLIDES.length })}>
          {SLIDES.map((s, i) => (
            <View
              key={s.key}
              style={[styles.dot, { backgroundColor: i === index ? colors.highlight : colors.border }]}
            />
          ))}
        </View>
      </View>
      <View style={styles.footer}>
        <Button
          label={last ? t('onboarding.start') : t('onboarding.next')}
          onPress={() => (last ? void finish() : setIndex(index + 1))}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { alignItems: 'flex-end', paddingHorizontal: space['4'] },
  skip: { minHeight: touchTargetMin, minWidth: touchTargetMin, justifyContent: 'center', alignItems: 'center' },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space['5'] },
  imageBox: { width: '100%', flex: 1, borderRadius: radius['2xl'], overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  mark: { width: 180, height: 180 },
  label: {
    position: 'absolute',
    top: space['3'],
    start: space['3'],
    paddingHorizontal: space['3'],
    paddingVertical: space['1'],
    borderRadius: radius.full,
  },
  text: { paddingHorizontal: space['5'], paddingTop: space['5'] },
  body: { marginTop: space['3'] },
  dots: { flexDirection: 'row', gap: space['2'], marginTop: space['5'] },
  dot: { width: space['2'], height: space['2'], borderRadius: radius.full },
  footer: { padding: space['4'] },
});
