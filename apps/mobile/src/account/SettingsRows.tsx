// The content on this phone, as a row of Account's settings (redesigned 2026-11-08): its version and last check; a tap
// checks for updates.
import { RefreshCw } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { useContent } from '../content/ContentProvider';
import { Row } from '../ui/rows';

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
