// Account (Mohamad, 2026-11-06; accounts from 2026-11-07, step M1.3): a guest signs in or creates an account; a
// signed-in visitor sees their profile and the gold "Become a Service Provider in Petra" (then the application's
// status); an approved provider gets the Provider Mode switch at the top. Then the app's settings: theme, the content
// on this phone, and app info. Browsing never needs an account.
import { useFocusEffect, useRouter } from 'expo-router';
import { ChevronRight, CircleUserRound, Store } from 'lucide-react-native';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import type { AccountView, LegalDocument, ProviderApplication } from '@petra-city/shared';
import { LEGAL_DOCUMENTS, radius, space, touchTargetMin } from '@petra-city/shared';
import { useAccount } from '../../src/account/AccountProvider';
import { appVersion } from '../../src/config';
import { useContent } from '../../src/content/ContentProvider';
import { DownloadAll } from '../../src/content/DownloadAll';
import { THEME_CHOICES, useTheme, useThemeChoice } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { TextLink } from '../../src/ui/detail';

/** Not signed in: what an account is for, and the way in. */
function GuestCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Card>
      <View style={layout.row}>
        <View style={[styles.avatar, { backgroundColor: colors.bg }]}>
          <CircleUserRound color={colors.highlight} size={28} strokeWidth={2} />
        </View>
        <View style={styles.grow}>
          <AppText variant="title" tone="text">
            {t('account.guest.title')}
          </AppText>
          <AppText tone="muted">{t('account.guest.text')}</AppText>
        </View>
      </View>
      <View style={[layout.section, layout.gap]}>
        <Button label={t('account.guest.signIn')} onPress={() => router.push('/sign-in')} />
        <Button kind="secondary" label={t('account.guest.create')} onPress={() => router.push('/sign-up')} />
      </View>
    </Card>
  );
}

/** The signed-in visitor: name, email, and the way to the account settings. */
function ProfileCard({ view, offline }: { view: AccountView; offline: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Card onPress={() => router.push('/account-settings')} label={t('account.settingsLink')}>
      <View style={layout.row}>
        <View style={[styles.avatar, { backgroundColor: colors.bg }]}>
          <CircleUserRound color={colors.highlight} size={28} strokeWidth={2} />
        </View>
        <View style={styles.grow}>
          <AppText variant="title" tone="text">
            {view.account.name}
          </AppText>
          <AppText tone="muted">{view.account.email}</AppText>
          {offline && (
            <AppText variant="small" tone="muted">
              {t('account.offline')}
            </AppText>
          )}
        </View>
        <ChevronRight color={colors.textMuted} size={22} strokeWidth={2} />
      </View>
    </Card>
  );
}

/** The gold banner: a guest signs in first; a signed-in visitor opens the application. */
function ProviderBanner({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ink = { color: colors.onHighlightFill };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('account.provider.title')}
      style={({ pressed }) => [styles.banner, { backgroundColor: colors.highlightFill, opacity: pressed ? 0.85 : 1 }]}
    >
      <Store color={colors.onHighlightFill} size={28} strokeWidth={2} />
      <View style={styles.grow}>
        <AppText variant="title" style={ink}>
          {t('account.provider.title')}
        </AppText>
        <AppText variant="small" style={ink}>
          {t('account.provider.text')}
        </AppText>
      </View>
      <ChevronRight color={colors.onHighlightFill} size={22} strokeWidth={2} />
    </Pressable>
  );
}

/** Tourist Mode: the banner, or the application's status once sent. */
function ProviderStatus({ provider }: { provider: ProviderApplication | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const open = () => router.push('/provider-apply');
  if (!provider) return <ProviderBanner onPress={open} />;
  const what = t('account.provider.business', {
    name: provider.business_name,
    category: t(`apply.categories.${provider.category}`),
  });
  if (provider.status === 'approved') {
    return (
      <Card>
        <AppText variant="title" tone="text">
          {t('account.provider.approvedTitle')}
        </AppText>
        <AppText tone="muted">{what}</AppText>
        <AppText>{t('account.provider.approvedText')}</AppText>
      </Card>
    );
  }
  return (
    <Card>
      <AppText variant="eyebrow" tone="highlight">
        {t(`account.provider.status.${provider.status}`)}
      </AppText>
      <AppText variant="title" tone="text">
        {what}
      </AppText>
      {provider.status === 'pending' ? (
        <AppText>{t('account.provider.pending')}</AppText>
      ) : (
        <>
          {provider.review_note && <AppText>{t('apply.reason', { note: provider.review_note })}</AppText>}
          <View style={layout.section}>
            <Button kind="secondary" label={t('account.provider.again')} onPress={open} />
          </View>
        </>
      )}
    </Card>
  );
}

/** The switch at the top of the tab, for an approved provider. */
function ModeSwitch({ provider, onChange }: { provider: boolean; onChange: (provider: boolean) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card>
      <View style={layout.row}>
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {provider ? t('account.mode.provider') : t('account.mode.tourist')}
          </AppText>
          <AppText variant="small" tone="muted">
            {provider ? t('account.mode.switchToTourist') : t('account.mode.switchToProvider')}
          </AppText>
        </View>
        <Switch
          value={provider}
          onValueChange={onChange}
          accessibilityLabel={t('account.mode.switchToProvider')}
          trackColor={{ false: colors.border, true: colors.highlightFill }}
          thumbColor={provider ? colors.onHighlightFill : colors.textMuted}
        />
      </View>
    </Card>
  );
}

/** Provider Mode: the approved business and its listings and offers (M2). Bookings and earnings come with step M3. */
function ProviderModeCard({ provider }: { provider: ProviderApplication }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Card>
      <AppText variant="eyebrow" tone="highlight">
        {t(`apply.categories.${provider.category}`)}
      </AppText>
      <AppText variant="title" tone="text">
        {provider.business_name}
      </AppText>
      <AppText tone="muted">{provider.location}</AppText>
      <View style={layout.section}>
        <Button label={t('account.provider.listings')} onPress={() => router.push('/provider/listings')} />
      </View>
      <AppText tone="muted" style={layout.section}>
        {t('account.provider.next')}
      </AppText>
    </Card>
  );
}

/** Phone setting / Dark / Light. */
function ThemeCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [choice, choose] = useThemeChoice();
  return (
    <Card>
      <AppText variant="title" tone="text">
        {t('account.theme.title')}
      </AppText>
      <View accessibilityRole="radiogroup" style={[layout.row, styles.choices]}>
        {THEME_CHOICES.map((option) => {
          const on = option === choice;
          return (
            <Pressable
              key={option}
              onPress={() => choose(option)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={[
                styles.choice,
                on
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { backgroundColor: colors.bg, borderColor: colors.border },
              ]}
            >
              <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
                {t(`account.theme.${option}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/** The content on this phone (moved from My Trip): its version, and checking for updates. */
function ContentCard() {
  const { t } = useTranslation();
  const { version, checkedAt, syncing, progress, last, syncNow } = useContent();
  const lastLine =
    last?.state === 'offline'
      ? t('account.content.offline')
      : last?.state === 'failed'
        ? t('account.content.failed', { message: last.message })
        : last?.state === 'updated'
          ? t('account.content.updated', { version: last.version })
          : last?.state === 'current'
            ? t('account.content.current')
            : last?.state === 'app_too_old'
              ? t('content.appTooOld')
              : null;
  return (
    <Card>
      <AppText variant="title" tone="text">
        {t('account.content.title')}
      </AppText>
      <AppText>
        {version === null
          ? t('account.content.none')
          : t('account.content.version', {
              version,
              date: checkedAt
                ? new Date(checkedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
                : '',
            })}
      </AppText>
      {syncing && (
        <AppText tone="muted">
          {progress && progress.total > 0
            ? t('content.progress', { done: progress.done, total: progress.total })
            : t('account.content.checking')}
        </AppText>
      )}
      {!syncing && lastLine && <AppText tone="muted">{lastLine}</AppText>}
      <View style={layout.section}>
        <Button
          kind="secondary"
          label={t('account.content.checkNow')}
          onPress={() => void syncNow()}
          disabled={syncing}
        />
      </View>
    </Card>
  );
}

/** The app's version and the map's credits. */
function AboutCard() {
  const { t } = useTranslation();
  return (
    <Card>
      <AppText variant="title" tone="text">
        {t('account.about.title')}
      </AppText>
      {appVersion && <AppText>{t('account.about.version', { version: appVersion })}</AppText>}
      <AppText tone="muted">{t('account.about.map', { credits: t('map.credits') })}</AppText>
    </Card>
  );
}

/** The Terms of Use, the Privacy Policy and the Provider Agreement (Q79), readable offline. */
function LegalCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const open = (doc: LegalDocument) => router.push({ pathname: '/legal/[doc]', params: { doc } });
  return (
    <Card>
      <AppText variant="title" tone="text">
        {t('account.legal')}
      </AppText>
      <View style={layout.gap}>
        {LEGAL_DOCUMENTS.map((doc) => (
          <TextLink key={doc} label={t(`legal.${doc}`)} onPress={() => open(doc)} />
        ))}
      </View>
    </Card>
  );
}

export default function Account() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, mode, setMode, refresh } = useAccount();
  // The application's status may have changed in the dashboard: checked each time the tab opens (when online).
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  const signedIn = state.status === 'signed_in' ? state : null;
  const provider = signedIn?.view.provider ?? null;
  const approved = provider?.status === 'approved';
  const providerMode = approved && mode === 'provider';
  return (
    <Screen eyebrow={t('account.eyebrow')} title={t('tabs.account')}>
      <View style={layout.gap}>
        {approved && <ModeSwitch provider={providerMode} onChange={(on) => setMode(on ? 'provider' : 'tourist')} />}
        {state.status === 'unavailable' && (
          <Card>
            <AppText>{t('account.unavailable')}</AppText>
          </Card>
        )}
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
      <View style={[layout.section, layout.gap]}>
        <AppText variant="eyebrow" tone="highlight">
          {t('account.settings')}
        </AppText>
        <ThemeCard />
        <ContentCard />
        <DownloadAll />
        <AboutCard />
        <LegalCard />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: space['1'] },
  avatar: {
    width: space['12'],
    height: space['12'],
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius.xl,
  },
  choices: { marginTop: space['3'], flexWrap: 'wrap' },
  choice: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
});
