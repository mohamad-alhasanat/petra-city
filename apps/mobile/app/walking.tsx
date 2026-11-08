// Walking preferences (Account, 2026-11-08, Q99): the route choice Go starts with (Shortest, Fewer steps or
// Stroller-friendly, Q60, Q61), saved on this phone at once. Go still lets the visitor change it on each route.
import { Stack } from 'expo-router';
import { Check } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { ROUTE_MODES, radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../src/theme';
import { AppText, Screen, layout } from '../src/ui';
import { useWalkingMode } from '../src/walking';

export default function Walking() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [mode, choose] = useWalkingMode();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('account.walking.title') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('account.walking.intro')}
      </AppText>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('go.mode')} style={layout.gap}>
        {ROUTE_MODES.map((option) => {
          const on = option === mode;
          const name = t(`go.modes.${option}`);
          const text = t(`account.walking.modes.${option}`);
          return (
            <Pressable
              key={option}
              onPress={() => choose(option)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${name}. ${text}`}
              style={({ pressed }) => [
                styles.option,
                { backgroundColor: colors.surface, borderColor: on ? colors.highlight : colors.border },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.text}>
                <AppText variant="strong" tone="text">
                  {name}
                </AppText>
                <AppText variant="small" tone="muted">
                  {text}
                </AppText>
              </View>
              <View
                style={[
                  styles.radio,
                  on
                    ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                    : { borderColor: colors.textMuted },
                ]}
              >
                {on && <Check color={colors.onHighlightFill} size={14} strokeWidth={3} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="small" tone="muted" style={layout.section}>
        {t('account.walking.phoneOnly')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  option: {
    minHeight: touchTargetMin + space['5'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingVertical: space['3'],
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  pressed: { opacity: 0.85 },
  text: { flex: 1, gap: space['1'] },
  radio: {
    width: space['6'],
    height: space['6'],
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
