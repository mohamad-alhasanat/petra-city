// Download everything (task 3.5; a row of Account's settings from 2026-11-08): every photo and audio guide in the
// content, so the visit works without internet. The size is shown before anything is downloaded; a failed file stops
// the run and can be tried again.
import { Download } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Row } from '../ui/rows';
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

  const done = missing.length === 0;
  const hint = done
    ? t('offline.ready')
    : run
      ? t('offline.progress', { done: run.done, total: run.total })
      : failed
        ? t('offline.failed')
        : t('offline.missing', { count: missing.length, size: mb(bytes) });
  return (
    <Row
      icon={Download}
      title={t('account.download.title')}
      hint={hint}
      value={done ? null : t('account.download.size', { size: mb(bytes) })}
      onPress={done ? undefined : () => void downloadAll()}
      disabled={run !== null}
      accessibilityHint={done ? undefined : t('offline.download', { size: mb(bytes) })}
      chevron={false}
    />
  );
}
