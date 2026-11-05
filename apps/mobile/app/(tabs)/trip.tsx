// My Trip (task 2.1; favourites come with 2.6): the content on this phone, and checking for updates.
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useContent, useQuery } from '../../src/content/ContentProvider';
import { listFavourites, setFavourite } from '../../src/content/db';
import { RECORD_PATH } from '../../src/ui/lists';
import { DownloadAll } from '../../src/content/DownloadAll';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Cover } from '../../src/ui/Cover';

export default function Trip() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db, version, checkedAt, syncing, progress, last, syncNow, refresh } = useContent();
  const favourites = useQuery((database) => listFavourites(database), []) ?? [];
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
      <Cover slot="cover-my-trip" />
      <View style={layout.gap}>
        <Card>
          <AppText variant="title" tone="text">
            {t('trip.favourites')}
          </AppText>
          {favourites.length === 0 && <AppText tone="muted">{t('trip.noFavourites')}</AppText>}
        </Card>
        {favourites.map((f) =>
          f.title === null ? (
            <Card key={`${f.kind}:${f.id}`}>
              <AppText tone="muted">{t('record.missing')}</AppText>
              <Button
                kind="secondary"
                label={t('trip.unsave')}
                onPress={() => {
                  if (db) void setFavourite(db, f.kind, f.id, false).then(refresh);
                }}
              />
            </Card>
          ) : f.kind in RECORD_PATH ? (
            <Card
              key={`${f.kind}:${f.id}`}
              label={f.title}
              onPress={() =>
                router.push({ pathname: RECORD_PATH[f.kind as keyof typeof RECORD_PATH], params: { id: f.id } })
              }
            >
              <AppText variant="eyebrow" tone="highlight">
                {t(`search.kinds.${f.kind}`)}
              </AppText>
              <AppText variant="strong" tone="text">
                {f.title}
              </AppText>
            </Card>
          ) : null,
        )}
        <DownloadAll />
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
