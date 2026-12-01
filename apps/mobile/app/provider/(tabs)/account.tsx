// Provider Mode → Account (Q91, 2026-11-08): the photo of the moment, Tourist Mode | Provider Mode, the approved
// business, the business profile (B3) and the provider's own links (account settings, help, the Provider Agreement),
// the theme, and signing out. Notifications (B4, Q98): decisions on the listings, offers and profile, and Petra City's
// updates, with how many are new. Reviews (D2): the visitors' reviews of the provider's listings, with how many wait for
// a reply. Earnings and the phone for visitors (C4): what Petra City holds and pays, and the phone visitors see.
import { useFocusEffect, useRouter } from 'expo-router';
import { Bell, IdCard, LifeBuoy, Phone, ScrollText, Settings, ShieldCheck, Star, Wallet } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { isBookableCategory, space } from '@petra-city/shared';
import { useAccount } from '../../../src/account/AccountProvider';
import { unreadHint } from '../../../src/account/inbox';
import { SignOutButton } from '../../../src/account/ProfileCards';
import { ModeSwitch } from '../../../src/account/ProviderCards';
import { ThemeRow } from '../../../src/account/SettingsRows';
import { useNotifications } from '../../../src/account/useNotifications';
import { BusinessCard, stateText } from '../../../src/provider/cards';
import { summaryLine, summaryOf } from '../../../src/provider/documents';
import { useProviderProfile } from '../../../src/provider/useProviderProfile';
import { reviewsRowHint } from '../../../src/reviews/providerParts';
import { useProviderReviews } from '../../../src/reviews/providerStore';
import { AppText, Screen, layout } from '../../../src/ui';
import { MomentHero } from '../../../src/ui/MomentHero';
import { Row, RowGroup } from '../../../src/ui/rows';

export default function ProviderAccount() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, setMode, refresh } = useAccount();
  const [now, setNow] = useState(() => new Date());
  // The approval is checked again each time the tab opens (when online); a withdrawn approval leaves Provider Mode.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      setNow(new Date());
    }, [refresh]),
  );
  const profile = useProviderProfile();
  const inbox = useNotifications();
  const reviews = useProviderReviews();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  if (!provider) return null;
  return (
    <Screen hero={<MomentHero eyebrow={t('account.mode.provider')} title={t('tabs.account')} now={now} />}>
      <View style={layout.gap}>
        <ModeSwitch mode="provider" onChange={setMode} />
        <AppText variant="small" tone="muted">
          {t('account.mode.touristHint')}
        </AppText>
        <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
          {t('account.business.title')}
        </AppText>
        <BusinessCard provider={provider} note={t('account.business.approved')} />
      </View>

      <RowGroup title={t('account.yours')} style={styles.section}>
        <Row
          icon={Bell}
          title={t('notifications.title')}
          hint={unreadHint(t, inbox.data)}
          onPress={() => router.push('/notifications')}
        />
        {/* Earnings and the phone for visitors (C4): only for the categories booked in the app, not restaurants. */}
        {isBookableCategory(provider.category) && (
          <>
            <Row icon={Wallet} title={t('earnings.title')} onPress={() => router.push('/provider/earnings')} />
            <Row
              icon={Phone}
              title={t('visitorPhone.title')}
              hint={provider.visitor_phone ?? t('visitorPhone.needed')}
              onPress={() => router.push('/provider/visitor-phone')}
            />
          </>
        )}
        <Row
          icon={Star}
          title={t('providerReviews.title')}
          hint={reviewsRowHint(t, reviews.data)}
          onPress={() => router.push('/provider/reviews')}
        />
        <Row
          icon={IdCard}
          title={t('profile.title')}
          hint={
            profile
              ? profile.state === 'none'
                ? t('profile.rowNone')
                : stateText(t, profile.state, profile.live)
              : null
          }
          onPress={() => router.push('/provider/profile')}
        />
        <Row
          icon={ShieldCheck}
          title={t('documents.title')}
          hint={summaryLine(t, summaryOf(provider))}
          onPress={() => router.push('/licence-documents')}
        />
        <Row icon={Settings} title={t('settings.title')} onPress={() => router.push('/account-settings')} />
        <Row icon={LifeBuoy} title={t('account.help.title')} onPress={() => router.push('/help')} />
        <Row
          icon={ScrollText}
          title={t('legal.provider')}
          onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc: 'provider' } })}
        />
      </RowGroup>

      <RowGroup title={t('account.settings')} style={styles.section}>
        <ThemeRow />
      </RowGroup>

      <SignOutButton />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { marginTop: space['4'] },
  section: { marginTop: space['8'] },
});
