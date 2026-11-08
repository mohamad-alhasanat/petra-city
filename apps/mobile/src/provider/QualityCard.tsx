// The quality card at the top of the listing form (Q94, 2026-11-08): the level, three steps, and what to add for the
// next level, worked out as the provider types.
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { QUALITY_LEVELS, radius, space } from '@petra-city/shared';
import type { ListingQuality } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Card } from '../ui';
import { tipText } from './cards';

export function QualityCard({ quality }: { quality: ListingQuality }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const reached = QUALITY_LEVELS.indexOf(quality.level);
  return (
    <Card style={styles.card}>
      <AppText variant="eyebrow" tone="highlight">
        {t('quality.title')}
      </AppText>
      <AppText variant="title" tone="text">
        {t(`quality.${quality.level}`)}
      </AppText>
      <View style={styles.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {QUALITY_LEVELS.map((level, i) => (
          <View
            key={level}
            style={[
              styles.step,
              { backgroundColor: i <= reached ? colors.highlightFill : colors.bg, borderColor: colors.border },
            ]}
          />
        ))}
      </View>
      {quality.next && quality.tips.length > 0 ? (
        <View style={styles.tips}>
          <AppText variant="strong" tone="text">
            {t('quality.toNext', { count: quality.tips.length, level: t(`quality.${quality.next}`) })}
          </AppText>
          {quality.tips.map((tip) => (
            <AppText key={tip.kind} tone="body">
              {`· ${tipText(t, tip)}`}
            </AppText>
          ))}
        </View>
      ) : (
        <AppText tone="muted">{t('quality.excellentText')}</AppText>
      )}
      <AppText variant="small" tone="muted" style={styles.rules}>
        {t('quality.rules')}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space['2'], marginBottom: space['5'] },
  steps: { flexDirection: 'row', gap: space['1'] + space['1'] / 2 },
  step: { flex: 1, height: space['2'], borderRadius: radius.full, borderWidth: StyleSheet.hairlineWidth },
  tips: { gap: space['1'], marginTop: space['1'] },
  rules: { marginTop: space['1'] },
});
