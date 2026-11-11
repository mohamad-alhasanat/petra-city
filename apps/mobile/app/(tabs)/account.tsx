// Account (Mohamad, 2026-11-06; accounts from 2026-11-07, step M1.3; redesigned 2026-11-08, Q99): the photo of the
// moment across the top, then a guest's way in or the signed-in visitor's card, the gold "Become a Service Provider in
// Petra" (then the application's status), and for an approved provider the business and the Tourist / Provider Mode
// switch: Provider Mode opens its own tabs (Q91). Signed in: the Notifications bell on the photo, with a dot when
// something is new, and its row (B4, Q98). Below: the settings (theme, walking preferences, the content on this phone),
// help and legal, and signing out. Browsing never needs an account.
import { useFocusEffect, useRouter } from 'expo-router';
import { Bell, CalendarDays, FileText, LifeBuoy, Star } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { unreadHint } from '../../src/account/inbox';
import { NotificationsBell } from '../../src/account/notifications';
import { GuestCard, ProfileCard, ProfileSkeleton, SignOutButton } from '../../src/account/ProfileCards';
import { ModeSwitch, ProviderBanner, ProviderStatus } from '../../src/account/ProviderCards';
import { ContentRow, ThemeRow, WalkingRow } from '../../src/account/SettingsRows';
import { useNotifications } from '../../src/account/useNotifications';
import { useContent } from '../../src/content/ContentProvider';
import { DownloadAll } from '../../src/content/DownloadAll';
import { AppText, Card, Screen, layout } from '../../src/ui';
import { MomentHero } from '../../src/ui/MomentHero';
import { Row, RowGroup } from '../../src/ui/rows';

export default function Account() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, setMode, refresh } = useAccount();
  const { version } = useContent();
  const [now, setNow] = useState(() => new Date());
  // Each time the tab opens: the application's status may have changed in the dashboard (checked when online), and
  // the hour may have moved on.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      setNow(new Date());
    }, [refresh]),
  );
  // The inbox, read again each time the tab opens (no push, Q98).
  const inbox = useNotifications();
  const signedIn = state.status === 'signed_in' ? state : null;
  const provider = signedIn?.view.provider ?? null;
  const openInbox = () => router.push('/notifications');
  return (
    <Screen
      hero={
        <MomentHero
          eyebrow={t('account.eyebrow')}
          title={t('tabs.account')}
          now={now}
          action={signedIn && <NotificationsBell unread={inbox.data?.unread ?? 0} onPress={openInbox} />}
        />
      }
    >
      <View style={layout.gap}>
        {state.status === 'loading' && <ProfileSkeleton />}
        {state.status === 'unavailable' && (
          <Card>
            <AppText>{t('account.unavailable')}</AppText>
          </Card>
        )}
        {/* Choosing Provider Mode opens its own tabs (app/(tabs)/_layout.tsx). */}
        {provider?.status === 'approved' && <ModeSwitch mode="tourist" onChange={setMode} />}
        {state.status === 'guest' && (
          <>
            <GuestCard />
            <ProviderBanner onPress={() => router.push('/sign-in')} />
          </>
        )}
        {signedIn && <ProfileCard view={signedIn.view} offline={signedIn.offline} />}
        {signedIn && <ProviderStatus provider={provider} />}
      </View>

      {signedIn && (
        <RowGroup style={styles.section}>
          <Row icon={Bell} title={t('notifications.title')} hint={unreadHint(t, inbox.data)} onPress={openInbox} />
          <Row icon={CalendarDays} title={t('bookings.myTitle')} onPress={() => router.push('/my-bookings')} />
          <Row icon={Star} title={t('reviews.myTitle')} onPress={() => router.push('/my-reviews')} />
        </RowGroup>
      )}

      <RowGroup title={t('account.settings')} style={styles.section}>
        <ThemeRow />
        <WalkingRow />
        <ContentRow />
        {version !== null && <DownloadAll />}
      </RowGroup>

      <RowGroup title={t('account.support')} style={styles.section}>
        <Row icon={LifeBuoy} title={t('account.help.title')} onPress={() => router.push('/help')} />
        <Row
          icon={FileText}
          title={t('account.legal')}
          hint={t('account.legalHint')}
          onPress={() => router.push('/legal')}
        />
      </RowGroup>

      {signedIn && <SignOutButton />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space['8'] },
});
