// The bottom tabs (Mohamad, 2026-11-06): Explore (the first screen) · Map · Trails · My Trip · Account. Home's parts
// moved into Explore; the settings are in Account.
import { Tabs } from 'expo-router';
import { Backpack, CircleUserRound, Compass, Footprints, Map } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { touchTargetMin } from '@petra-city/shared';
import { fontFamily, useTheme } from '../../src/theme';

const ICON = { size: 24, strokeWidth: 2 } as const;

export default function TabsLayout() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.highlight,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, minHeight: touchTargetMin + 20 },
        tabBarLabelStyle: { fontFamily: fontFamily.uiSemiBold, fontSize: 12 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tabs.explore'), tabBarIcon: ({ color }) => <Compass color={color} {...ICON} /> }}
      />
      <Tabs.Screen
        name="map"
        options={{ title: t('tabs.map'), tabBarIcon: ({ color }) => <Map color={color} {...ICON} /> }}
      />
      <Tabs.Screen
        name="trails"
        options={{ title: t('tabs.trails'), tabBarIcon: ({ color }) => <Footprints color={color} {...ICON} /> }}
      />
      <Tabs.Screen
        name="trip"
        options={{ title: t('tabs.trip'), tabBarIcon: ({ color }) => <Backpack color={color} {...ICON} /> }}
      />
      <Tabs.Screen
        name="account"
        options={{ title: t('tabs.account'), tabBarIcon: ({ color }) => <CircleUserRound color={color} {...ICON} /> }}
      />
    </Tabs>
  );
}
