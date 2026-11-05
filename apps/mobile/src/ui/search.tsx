// The search entry (task 2.6): looks like a field, opens the search screen.
import { Search } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText } from './index';

export function SearchField({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="search"
      accessibilityLabel={t('search.placeholder')}
      style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      <Search color={colors.textMuted} size={20} strokeWidth={2} />
      <AppText tone="muted">{t('search.placeholder')}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: touchTargetMin + space['1'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
