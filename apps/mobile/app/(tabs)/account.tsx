// Account (Mohamad, 2026-11-06): a place for the visitor's profile, ahead of accounts and the service-provider
// marketplace (both "Coming soon", Q73), then the app's settings: theme, the content on this phone, and app info.
import { CircleUserRound, Store } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { appVersion } from '../../src/config';
import { useContent } from '../../src/content/ContentProvider';
import { DownloadAll } from '../../src/content/DownloadAll';
import { THEME_CHOICES, useTheme, useThemeChoice } from '../../src/theme';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';

/** Sign in / Create Account: a placeholder until visitor accounts come (Q65, Q73). Not a button: nothing to tap yet. */
function ProfileCard() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card>
      <View style={layout.row}>
        <View style={[styles.avatar, { backgroundColor: colors.bg }]}>
          <CircleUserRound color={colors.highlight} size={28} strokeWidth={2} />
        </View>
        <View style={styles.grow}>
          <AppText variant="title" tone="text">
            {t('account.profile.title')}
          </AppText>
          <AppText tone="muted">{t('account.comingSoon')}</AppText>
        </View>
      </View>
    </Card>
  );
}

/** The gold "Become a Service Provider in Petra" banner, also a placeholder for now (Q73). */
function ProviderBanner() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ink = { color: colors.onHighlightFill };
  return (
    <View style={[styles.banner, { backgroundColor: colors.highlightFill }]}>
      <Store color={colors.onHighlightFill} size={28} strokeWidth={2} />
      <View style={styles.grow}>
        <AppText variant="title" style={ink}>
          {t('account.provider.title')}
        </AppText>
        <AppText variant="small" style={ink}>
          {t('account.comingSoon')}
        </AppText>
      </View>
    </View>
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

export default function Account() {
  const { t } = useTranslation();
  return (
    <Screen eyebrow={t('account.eyebrow')} title={t('tabs.account')}>
      <View style={layout.gap}>
        <ProfileCard />
        <ProviderBanner />
      </View>
      <View style={[layout.section, layout.gap]}>
        <AppText variant="eyebrow" tone="highlight">
          {t('account.settings')}
        </AppText>
        <ThemeCard />
        <ContentCard />
        <DownloadAll />
        <AboutCard />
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
