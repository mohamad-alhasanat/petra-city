// What the visitor sees before the content is on the phone, and when it cannot be updated (task 2.2).
import { useTranslation } from 'react-i18next';
import { AppText, Button, Notice } from '../ui';
import { Art } from '../ui/Art';
import { useContent } from './ContentProvider';

export function ContentStatus() {
  const { t } = useTranslation();
  const { version, syncing, progress, last, syncNow } = useContent();
  if (last?.state === 'app_too_old') {
    return (
      <Notice>
        <AppText>{t('content.appTooOld')}</AppText>
      </Notice>
    );
  }
  if (version !== null) return null;
  if (syncing) {
    return (
      <Notice>
        <Art slot="state-pack-download" />
        <AppText tone="text" variant="strong">
          {t('content.downloading')}
        </AppText>
        {progress && progress.total > 0 && (
          <AppText tone="muted">{t('content.progress', { done: progress.done, total: progress.total })}</AppText>
        )}
      </Notice>
    );
  }
  return (
    <Notice>
      <Art slot="state-offline" />
      <AppText tone="text" variant="strong">
        {last?.state === 'failed' ? t('content.failed') : t('content.needsInternet')}
      </AppText>
      <AppText tone="muted">{t('content.offlineAfter')}</AppText>
      <Button kind="secondary" label={t('content.tryAgain')} onPress={() => void syncNow()} />
    </Notice>
  );
}
