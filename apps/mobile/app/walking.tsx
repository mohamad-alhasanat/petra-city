// Walking preferences (Account, 2026-11-08, Q99): the route choice Go starts with (Shortest, Fewer steps or
// Stroller-friendly, Q60, Q61), saved on this phone at once. Go still lets the visitor change it on each route.
import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ROUTE_MODES } from '@petra-city/shared';
import { AppText, Screen, layout } from '../src/ui';
import { Choices } from '../src/ui/choices';
import { useWalkingMode } from '../src/walking';

export default function Walking() {
  const { t } = useTranslation();
  const [mode, choose] = useWalkingMode();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('account.walking.title') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('account.walking.intro')}
      </AppText>
      <Choices
        label={t('go.mode')}
        options={ROUTE_MODES.map((key) => ({
          key,
          title: t(`go.modes.${key}`),
          text: t(`account.walking.modes.${key}`),
        }))}
        selected={mode}
        onSelect={choose}
      />
      <AppText variant="small" tone="muted" style={layout.section}>
        {t('account.walking.phoneOnly')}
      </AppText>
    </Screen>
  );
}
