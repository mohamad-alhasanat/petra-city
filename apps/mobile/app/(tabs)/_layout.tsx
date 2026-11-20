// The bottom tabs (Mohamad, 2026-11-06): Explore (the first screen) · Map · Trails · My Trip · Account. Home's parts
// moved into Explore; the settings are in Account. An approved provider in Provider Mode gets Provider Mode's own tabs
// instead (Q91, 2026-11-08: app/provider/(tabs)), also when the app opens.
import { Redirect, Tabs } from 'expo-router';
import { Backpack, CircleUserRound, Compass, Footprints, Map } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useAccount } from '../../src/account/AccountProvider';
import { LegalNotice } from '../../src/account/LegalNotice';
import { TAB_ICON, useTabOptions } from '../../src/ui/tabs';

export default function TabsLayout() {
  const { t } = useTranslation();
  const options = useTabOptions();
  const { state, mode } = useAccount();
  if (mode === 'provider') {
    // The saved session is read in a moment: wait for it rather than flash the visitor's tabs.
    if (state.status === 'loading') return null;
    if (state.status === 'signed_in' && state.view.provider?.status === 'approved') {
      return <Redirect href="/provider/today" />;
    }
  }
  return (
    <>
      <Tabs screenOptions={options}>
        <Tabs.Screen
          name="index"
          options={{ title: t('tabs.explore'), tabBarIcon: ({ color }) => <Compass color={color} {...TAB_ICON} /> }}
        />
        <Tabs.Screen
          name="map"
          options={{ title: t('tabs.map'), tabBarIcon: ({ color }) => <Map color={color} {...TAB_ICON} /> }}
        />
        <Tabs.Screen
          name="trails"
          options={{ title: t('tabs.trails'), tabBarIcon: ({ color }) => <Footprints color={color} {...TAB_ICON} /> }}
        />
        <Tabs.Screen
          name="trip"
          options={{ title: t('tabs.trip'), tabBarIcon: ({ color }) => <Backpack color={color} {...TAB_ICON} /> }}
        />
        <Tabs.Screen
          name="account"
          options={{
            title: t('tabs.account'),
            tabBarIcon: ({ color }) => <CircleUserRound color={color} {...TAB_ICON} />,
          }}
        />
      </Tabs>
      {/* Our texts changed (Stage F6, Q209): once on this phone, for people signed in. */}
      <LegalNotice />
    </>
  );
}
