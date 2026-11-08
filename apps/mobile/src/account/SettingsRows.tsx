// Rows of Account's settings (redesigned 2026-11-08): the theme and the walking preference, each opening its own
// screen with the current choice under the title, and the content on this phone, where a tap checks for updates.
import { useFocusEffect, useRouter } from 'expo-router';
import { Footprints, Moon, RefreshCw } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useContent } from '../content/ContentProvider';
import { readThemeChoice } from '../theme';
import { Row } from '../ui/rows';
import { readWalkingMode } from '../walking';

/** A saved choice, read again each time the screen comes back (it is changed on its own screen). */
function useSaved<T>(read: () => T): T {
  const [value, setValue] = useState(read);
  useFocusEffect(
    useCallback(() => {
      setValue(read());
    }, [read]),
  );
  return value;
}

export function ThemeRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useSaved(readThemeChoice);
  return (
    <Row
      icon={Moon}
      title={t('account.theme.title')}
      hint={t(`account.theme.${theme}`)}
      onPress={() => router.push('/theme')}
    />
  );
}

export function WalkingRow() {
  const { t } = useTranslation();
  const router = useRouter();
  const walking = useSaved(readWalkingMode);
  return (
    <Row
      icon={Footprints}
      title={t('account.walking.title')}
      hint={t(`go.modes.${walking}`)}
      onPress={() => router.push('/walking')}
    />
  );
}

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
