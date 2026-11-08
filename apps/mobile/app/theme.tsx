// Theme (Account, 2026-11-06; its own screen from 2026-11-08): follow the phone's setting, or always dark, or always
// light. The choice is saved on the phone and applies at once.
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { THEME_CHOICES, useThemeChoice } from '../src/theme';
import { Screen } from '../src/ui';
import { Choices } from '../src/ui/choices';

export default function ThemeScreen() {
  const { t } = useTranslation();
  const [choice, choose] = useThemeChoice();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('account.theme.title') }} />
      <Choices
        label={t('account.theme.title')}
        options={THEME_CHOICES.map((key) => ({ key, title: t(`account.theme.${key}`) }))}
        selected={choice}
        onSelect={choose}
      />
    </Screen>
  );
}
