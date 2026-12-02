// "Continue with Google" (M1.4; the canvas, boards 1 and 2): Google's own button, as Google's sign-in branding rules
// ask: dark in the dark theme, white in the light theme, Google's coloured G and the phone's own font (Roboto on
// Android). These colours are Google's, not Petra City's palette, and appear nowhere else in the app.
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from './index';

/** Google's button colours (the "Sign in with Google" branding guidelines). */
const GOOGLE_LOOK = {
  dark: { fill: '#131314', stroke: '#8E918F', text: '#E3E3E3' },
  light: { fill: '#FFFFFF', stroke: '#747775', text: '#1F1F1F' },
} as const;

/** Google's "G", in its four colours (48 × 48). */
const G_PATHS = [
  [
    '#EA4335',
    'M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z',
  ],
  [
    '#4285F4',
    'M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z',
  ],
  [
    '#FBBC05',
    'M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z',
  ],
  [
    '#34A853',
    'M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z',
  ],
] as const;

export function GoogleButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { name } = useTheme();
  const look = GOOGLE_LOOK[name];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: look.fill, borderColor: look.stroke, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
      ]}
    >
      <Svg width={20} height={20} viewBox="0 0 48 48" accessibilityElementsHidden importantForAccessibility="no">
        {G_PATHS.map(([fill, d]) => (
          <Path key={fill} fill={fill} d={d} />
        ))}
      </Svg>
      <Text style={[styles.label, { color: look.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

/** The line between Google's button and the email form: "or with your email". */
export function OrDivider({ label }: { label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.divider} accessibilityRole="text">
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      <AppText variant="small" tone="muted">
        {label}
      </AppText>
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchTargetMin + space['3'],
    borderRadius: radius.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['3'],
    paddingHorizontal: space['5'],
  },
  // Google asks for Roboto Medium: the Android system font at weight 500.
  label: { fontSize: 16, lineHeight: 22, fontWeight: '500' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space['3'], marginVertical: space['5'] },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
});
