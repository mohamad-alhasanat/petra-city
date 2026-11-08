// Provider Mode's own tabs (Q91, Mohamad 2026-11-08): Today · Listings · Account; a restaurant also gets Offers (it has
// no bookings). Calendar joins with stage B and Bookings with M3. Leaving Provider Mode (or the approval, or the
// session) brings the visitor's tabs back.
import { Redirect, Tabs } from 'expo-router';
import { BadgePercent, CircleUserRound, House, Store } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useAccount } from '../../../src/account/AccountProvider';
import { TAB_ICON, useTabOptions } from '../../../src/ui/tabs';

export default function ProviderTabs() {
  const { t } = useTranslation();
  const options = useTabOptions();
  const { state, mode } = useAccount();
  if (state.status === 'loading') return null;
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  if (mode !== 'provider' || provider?.status !== 'approved') return <Redirect href="/account" />;
  return (
    <Tabs screenOptions={options}>
      <Tabs.Screen
        name="today"
        options={{ title: t('providerTabs.today'), tabBarIcon: ({ color }) => <House color={color} {...TAB_ICON} /> }}
      />
      <Tabs.Screen
        name="listings"
        options={{
          title: t('providerTabs.listings'),
          tabBarIcon: ({ color }) => <Store color={color} {...TAB_ICON} />,
        }}
      />
      <Tabs.Screen
        name="offers"
        options={{
          title: t('providerTabs.offers'),
          tabBarIcon: ({ color }) => <BadgePercent color={color} {...TAB_ICON} />,
          // Only a restaurant has Offers as a tab; others find their offers in Listings.
          href: provider.category === 'restaurant' ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: t('tabs.account'),
          tabBarIcon: ({ color }) => <CircleUserRound color={color} {...TAB_ICON} />,
        }}
      />
    </Tabs>
  );
}
