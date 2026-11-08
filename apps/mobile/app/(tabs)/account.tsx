// Account (Mohamad, 2026-11-06; accounts from 2026-11-07, step M1.3; redesigned 2026-11-08, Q99): the photo of the
// moment across the top, then a guest's way in or the signed-in visitor's card, the gold "Become a Service Provider in
// Petra" (then the application's status), and for an approved provider the Provider Mode switch. Below: the settings
// (theme, walking preferences, the content on this phone), help and legal, and signing out. Browsing never needs an
// account.
import { useFocusEffect, useRouter } from 'expo-router';
import { FileText, Footprints, LifeBuoy, Moon } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { GuestCard, ProfileCard, ProfileSkeleton } from '../../src/account/ProfileCards';
import { ModeSwitch, ProviderBanner, ProviderModeCard, ProviderStatus } from '../../src/account/ProviderCards';
import { ContentRow } from '../../src/account/SettingsRows';
import { useContent } from '../../src/content/ContentProvider';
import { DownloadAll } from '../../src/content/DownloadAll';
import { readThemeChoice } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { MomentHero } from '../../src/ui/MomentHero';
import { Row, RowGroup } from '../../src/ui/rows';
import { readWalkingMode } from '../../src/walking';

/** Signing out from the tab itself; the phone forgets the session even offline. */
function SignOut() {
  const { t } = useTranslation();
  const { signOut } = useAccount();
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.section}>
      <Button
        kind="outline"
        label={t('settings.signOut')}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void signOut().finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

export default function Account() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, mode, setMode, refresh } = useAccount();
  const { version } = useContent();
  const [now, setNow] = useState(() => new Date());
  const [walking, setWalking] = useState(readWalkingMode);
  const [theme, setTheme] = useState(readThemeChoice);
  // Each time the tab opens: the application's status may have changed in the dashboard (checked when online), the
  // hour may have moved on, and the theme or walking choice may have changed on its screen.
  useFocusEffect(
    useCallback(() => {
      void refresh();
      setNow(new Date());
      setWalking(readWalkingMode());
      setTheme(readThemeChoice());
    }, [refresh]),
  );
  const signedIn = state.status === 'signed_in' ? state : null;
  const provider = signedIn?.view.provider ?? null;
  const approved = provider?.status === 'approved';
  const providerMode = approved && mode === 'provider';
  return (
    <Screen hero={<MomentHero eyebrow={t('account.eyebrow')} title={t('tabs.account')} now={now} />}>
      <View style={layout.gap}>
        {state.status === 'loading' && <ProfileSkeleton />}
        {state.status === 'unavailable' && (
          <Card>
            <AppText>{t('account.unavailable')}</AppText>
          </Card>
        )}
        {approved && <ModeSwitch provider={providerMode} onChange={(on) => setMode(on ? 'provider' : 'tourist')} />}
        {state.status === 'guest' && (
          <>
            <GuestCard />
            <ProviderBanner onPress={() => router.push('/sign-in')} />
          </>
        )}
        {signedIn && <ProfileCard view={signedIn.view} offline={signedIn.offline} />}
        {signedIn && !providerMode && <ProviderStatus provider={provider} />}
        {signedIn && providerMode && provider && <ProviderModeCard provider={provider} />}
      </View>

      <RowGroup title={t('account.settings')} style={styles.section}>
        <Row
          icon={Moon}
          title={t('account.theme.title')}
          hint={t(`account.theme.${theme}`)}
          onPress={() => router.push('/theme')}
        />
        <Row
          icon={Footprints}
          title={t('account.walking.title')}
          hint={t(`go.modes.${walking}`)}
          onPress={() => router.push('/walking')}
        />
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

      {signedIn && <SignOut />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space['8'] },
});
