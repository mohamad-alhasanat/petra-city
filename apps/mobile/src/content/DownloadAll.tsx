// Download everything (task 3.5): every photo and audio guide in the content, so the visit works without internet.
// The size is shown before anything is downloaded; a failed file stops the run and can be tried again.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppText, Button, Card, layout } from '../ui';
import { useContent, useQuery } from './ContentProvider';
import { missingMedia } from './db';
import { downloadMediaFile } from './sync';

const mb = (bytes: number) => Math.max(0.1, Math.round(bytes / 1e5) / 10).toFixed(1);

export function DownloadAll() {
  const { t } = useTranslation();
  const { db, version, refresh } = useContent();
  const missing = useQuery((database) => missingMedia(database), []) ?? [];
  const [run, setRun] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  if (version === null) return null;
  const bytes = missing.reduce((sum, m) => sum + m.bytes, 0);

  async function downloadAll() {
    if (!db) return;
    setFailed(false);
    setRun({ done: 0, total: missing.length });
    try {
      for (const [i, m] of missing.entries()) {
        await downloadMediaFile(db, m.id);
        setRun({ done: i + 1, total: missing.length });
      }
    } catch {
      setFailed(true);
    } finally {
      setRun(null);
      refresh();
    }
  }

  return (
    <Card>
      <AppText variant="title" tone="text">
        {t('offline.title')}
      </AppText>
      {missing.length === 0 ? (
        <AppText>{t('offline.ready')}</AppText>
      ) : (
        <>
          <AppText>{t('offline.missing', { count: missing.length, size: mb(bytes) })}</AppText>
          {run && <AppText tone="muted">{t('offline.progress', { done: run.done, total: run.total })}</AppText>}
          {failed && <AppText tone="muted">{t('offline.failed')}</AppText>}
          <View style={layout.section}>
            <Button
              label={t('offline.download', { size: mb(bytes) })}
              onPress={() => void downloadAll()}
              disabled={run !== null}
            />
          </View>
        </>
      )}
    </Card>
  );
}
