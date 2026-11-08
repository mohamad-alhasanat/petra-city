// A form in steps (Become a provider, 2026-11-08; Add a listing will use it in stage B): "Step 2 of 4 · Your business"
// over a bar with one segment per step, the steps reached in gold.
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from './index';

export function StepHeader({ step, total, name }: { step: number; total: number; name: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const label = `${t('steps.of', { step, total })} · ${name}`;
  return (
    <View style={styles.header} accessible accessibilityRole="header" accessibilityLabel={label}>
      <AppText variant="eyebrow" tone="highlight">
        {label}
      </AppText>
      <View style={styles.bar}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={[styles.segment, { backgroundColor: i < step ? colors.highlightFill : colors.border }]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space['3'], marginBottom: space['6'] },
  bar: { flexDirection: 'row', gap: space['1'] + space['1'] / 2 },
  segment: { flex: 1, height: space['1'], borderRadius: radius.full },
});
