// Provider Mode's own tabs (Q91, Mohamad 2026-11-08): Today · Calendar · Listings · Account (Calendar from B2,
// 2026-11-09, as on the canvas); a restaurant has Today · Listings · Offers · Account instead (it has no bookings and no
// calendar). Bookings join with M3. Leaving Provider Mode (or the approval, or the session) brings the visitor's tabs
// back.
import { Redirect, Tabs } from 'expo-router';
import { BadgePercent, CalendarDays, CircleUserRound, House, Store } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { hasCalendar } from '@petra-city/shared';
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
        name="calendar"
        options={{
          title: t('providerTabs.calendar'),
          tabBarIcon: ({ color }) => <CalendarDays color={color} {...TAB_ICON} />,
          // Every kind of provider but restaurants.
          href: hasCalendar(provider.category) ? undefined : null,
        }}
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
