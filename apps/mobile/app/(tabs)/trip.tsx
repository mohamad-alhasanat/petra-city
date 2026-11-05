// My Trip (task 2.1; favourites come with 2.6): the content on this phone, and checking for updates.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useContent } from '../../src/content/ContentProvider';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';

export default function Trip() {
  const { t } = useTranslation();
  const { version, checkedAt, syncing, progress, last, syncNow } = useContent();
  const lastLine =
    last?.state === 'offline'
      ? t('trip.offline')
      : last?.state === 'failed'
        ? t('trip.failed', { message: last.message })
        : last?.state === 'updated'
          ? t('trip.updated', { version: last.version })
          : last?.state === 'current'
            ? t('trip.current')
            : last?.state === 'app_too_old'
              ? t('content.appTooOld')
              : null;
  return (
    <Screen eyebrow={t('trip.eyebrow')} title={t('tabs.trip')}>
      <View style={layout.gap}>
        <Card>
          <AppText variant="title" tone="text">
            {t('trip.favourites')}
          </AppText>
          <AppText tone="muted">{t('trip.favouritesSoon')}</AppText>
        </Card>
        <Card>
          <AppText variant="title" tone="text">
            {t('trip.content')}
          </AppText>
          <AppText>
            {version === null
              ? t('trip.noContent')
              : t('trip.version', {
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
                : t('trip.checking')}
            </AppText>
          )}
          {!syncing && lastLine && <AppText tone="muted">{lastLine}</AppText>}
          <View style={layout.section}>
            <Button kind="secondary" label={t('trip.checkNow')} onPress={() => void syncNow()} disabled={syncing} />
          </View>
        </Card>
      </View>
    </Screen>
  );
}
