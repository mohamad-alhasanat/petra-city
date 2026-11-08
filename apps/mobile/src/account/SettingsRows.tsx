// The settings rows of the Account tab (redesigned 2026-11-08): the theme, and the content on this phone with its
// check for updates. Walking preferences, Download everything, Help & contact and Legal are plain rows.
import { Moon, RefreshCw } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import { useContent } from '../content/ContentProvider';
import { THEME_CHOICES, useTheme, useThemeChoice } from '../theme';
import { AppText } from '../ui';
import { Row, RowIcon } from '../ui/rows';

/** Phone setting / Dark / Light, chosen in place. */
export function ThemeRow() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [choice, choose] = useThemeChoice();
  return (
    <View style={styles.theme}>
      <View style={styles.head}>
        <RowIcon icon={Moon} />
        <AppText tone="text">{t('account.theme.title')}</AppText>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('account.theme.title')} style={styles.choices}>
        {THEME_CHOICES.map((option) => {
          const on = option === choice;
          return (
            <Pressable
              key={option}
              onPress={() => choose(option)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [
                styles.choice,
                on
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { backgroundColor: colors.bg, borderColor: colors.border },
                pressed && !on && styles.pressed,
              ]}
            >
              <AppText variant="strong" style={{ color: on ? colors.onHighlightFill : colors.text }}>
                {t(`account.theme.${option}`)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The content on this phone (moved from My Trip): its version and last check; a tap checks for updates. */
export function ContentRow() {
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
  const checked = checkedAt
    ? t('account.content.checked', {
        date: new Date(checkedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
      })
    : null;
  const hint = syncing
    ? progress && progress.total > 0
      ? t('content.progress', { done: progress.done, total: progress.total })
      : t('account.content.checking')
    : (lastLine ?? (version === null ? t('account.content.none') : checked));
  return (
    <Row
      icon={RefreshCw}
      title={t('account.content.title')}
      hint={hint}
      value={version === null ? null : t('account.content.short', { version })}
      onPress={() => void syncNow()}
      disabled={syncing}
      accessibilityHint={t('account.content.checkNow')}
      chevron={false}
    />
  );
}

const styles = StyleSheet.create({
  theme: { paddingHorizontal: space['4'], paddingVertical: space['3'], gap: space['3'] },
  head: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] },
  choice: {
    minHeight: touchTargetMin,
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.85 },
});
