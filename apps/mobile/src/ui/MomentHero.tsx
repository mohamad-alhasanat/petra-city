// The photo of the moment across the top of a screen (Account, 2026-11-08, Q99), as on the old Home: morning, sunset
// or night by the hour in Petra, fading into the background, with the screen's eyebrow and title on it, and an
// optional action at its top end (the Notifications bell, B4). Mohamad's photo for the moment (Settings → App visuals,
// Q145 A) once the phone has it; otherwise the image built into the app.
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { space } from '@petra-city/shared';
import { APPROVED_IMAGES } from '../images.generated';
import { useTheme } from '../theme';
import { useVisualFile } from './Cover';
import { AppText } from './index';
import { MOMENT_VISUALS, momentSlot } from './moment';
import type { MomentSlot } from './moment';

/** The approved image built in for the moment; another approved one while a slot has none. */
function builtInImage(slot: MomentSlot) {
  return APPROVED_IMAGES[slot] ?? APPROVED_IMAGES['home-sunset'] ?? APPROVED_IMAGES['home-morning'] ?? null;
}

export function MomentHero({
  eyebrow,
  title,
  now,
  action,
}: {
  eyebrow: string;
  title: string;
  now: Date;
  action?: ReactNode;
}) {
  const { colors } = useTheme();
  const slot = momentSlot(now);
  const own = useVisualFile(MOMENT_VISUALS[slot]);
  const source = own ? { uri: own } : builtInImage(slot)?.source;
  return (
    <View style={[styles.hero, { backgroundColor: colors.surface }]}>
      {source && (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={200}
          accessibilityIgnoresInvertColors
        />
      )}
      {/* The photo fades into the background, so the title and the cards below sit on calm ground. */}
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 1 1" preserveAspectRatio="none" pointerEvents="none">
        <Defs>
          <LinearGradient id="momentFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.25" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="0.72" stopColor={colors.bg} stopOpacity={0.85} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill="url(#momentFade)" />
      </Svg>
      <View style={styles.titles} accessibilityRole="header">
        <AppText variant="eyebrow" tone="highlight">
          {eyebrow}
        </AppText>
        <AppText variant="display" tone="text">
          {title}
        </AppText>
      </View>
      {action && <View style={styles.action}>{action}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', aspectRatio: 3 / 2, maxHeight: space['24'] * 3, overflow: 'hidden' },
  titles: { position: 'absolute', start: space['5'], end: space['5'], bottom: space['10'], gap: space['1'] },
  action: { position: 'absolute', top: space['3'], end: space['4'] },
});
