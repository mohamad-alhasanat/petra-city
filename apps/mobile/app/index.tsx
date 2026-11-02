import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { space } from '@petra-city/shared';
import mark from '../assets/splash-icon.png';
import { fontFamily, useTheme } from '../src/theme';

export default function Home() {
  const { t } = useTranslation();
  const { name, colors } = useTheme();
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]}>
      <View style={styles.center}>
        <Image source={mark} style={styles.mark} contentFit="contain" accessibilityIgnoresInvertColors />
        <Text style={[styles.eyebrow, { color: colors.highlight, fontFamily: fontFamily.uiSemiBold }]}>
          {t('home.eyebrow')}
        </Text>
        <Text style={[styles.title, { color: colors.text, fontFamily: fontFamily.display }]}>{t('home.title')}</Text>
        <Text style={[styles.body, { color: colors.textBody, fontFamily: fontFamily.ui }]}>{t('home.body')}</Text>
        <Text style={[styles.meta, { color: colors.textMuted, fontFamily: fontFamily.ui }]}>
          {t('home.theme', { theme: name })}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space['6'] },
  mark: { width: 200, height: 200, marginBottom: space['6'] },
  eyebrow: { fontSize: 12, letterSpacing: 1.8, textTransform: 'uppercase', marginBottom: space['2'] },
  title: { fontSize: 34, marginBottom: space['4'], textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  meta: { fontSize: 13, marginTop: space['6'] },
});
