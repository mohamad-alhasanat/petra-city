// Provider Mode's own tabs (Q91, Mohamad 2026-11-08): Today · Bookings · Calendar · Listings · Account (Calendar from
// B2, 2026-11-09; Bookings from C2.2, 2026-11-10, for the kinds visitors can book: Things To Do and Tour Guides, Q104,
// with how many wait for an answer); a restaurant has Today · Listings · Offers · Account instead (no bookings and no
// calendar yet). Leaving Provider Mode (or the approval, or the session) brings the visitor's tabs back.
import { Redirect, Tabs } from 'expo-router';
import { BadgePercent, CalendarDays, CircleUserRound, House, Store, TicketCheck } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { hasCalendar, isBookableCategory } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { useToConfirmCount } from '../../../src/bookings/providerStore';
import { useTheme } from '../../../src/theme';
import { TAB_ICON, useTabOptions } from '../../../src/ui/tabs';

export default function ProviderTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const options = useTabOptions();
  const { state, mode } = useAccount();
  const toConfirm = useToConfirmCount();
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
        name="bookings"
        options={{
          title: t('providerTabs.bookings'),
          tabBarIcon: ({ color }) => <TicketCheck color={color} {...TAB_ICON} />,
          // The kinds visitors can book (Q104).
          href: isBookableCategory(provider.category) ? undefined : null,
          tabBarBadge: toConfirm > 0 ? toConfirm : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.attention, color: colors.onAttention },
          tabBarAccessibilityLabel:
            toConfirm > 0 ? t('providerTabs.bookingsToConfirm', { count: toConfirm }) : t('providerTabs.bookings'),
        }}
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
