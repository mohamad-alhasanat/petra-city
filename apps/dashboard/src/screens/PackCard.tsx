// The app's content on the Home screen (task 1.7): the version visitors' phones download, what is in it, what was
// left out and why, recent versions, a manual update for the owner, and downloads as JSON and GeoJSON.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackResult, PackStatus, User } from '@petra-city/shared';
import { api, post } from '../api.ts';
import { ErrorNotice, Notice, formatDate } from '../ui.tsx';
import { ExclusionList, PackResultNotice, useSectionName } from './PackNotices.tsx';

const kb = (bytes: number) => Math.max(1, Math.round(bytes / 1024));

export function PackCard({ user }: { user: User }) {
  const { t } = useTranslation();
  const sectionName = useSectionName();
  const [status, setStatus] = useState<PackStatus | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PackResult | null>(null);

  const load = useCallback(() => {
    api<PackStatus>('/content-pack').then(setStatus, setError);
  }, []);
  useEffect(load, [load]);

  async function buildNow() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await post<PackResult>('/content-pack/build', {}));
      load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  /** Why a version was built, or why it failed, in words. */
  const noteText = (note: string | null) => {
    if (!note) return '';
    if (note === 'manual') return t('pack.reason.manual');
    if (note === 'superseded') return t('fields.superseded');
    const [subject, action] = note.split('.');
    if (subject === 'account' || subject === 'provider' || subject === 'visuals')
      return t(`pack.reason.${subject}_${action}`, { defaultValue: note });
    if (subject === 'segment') return t(`pack.reason.segment_${action}`, { defaultValue: note });
    // 'archive' only in versions built before deleting became permanent (Q90).
    if (action === 'publish' || action === 'archive' || action === 'delete') {
      return t(`pack.reason.${action}`, { section: sectionName(subject ?? '') });
    }
    return note;
  };

  const current = status?.current;
  const counted = current?.files.filter((f) => !['network', 'closures', 'media'].includes(f.name)) ?? [];

  return (
    <section className="card" aria-labelledby="pack-title">
      <h2 id="pack-title">{t('pack.title')}</h2>
      <p className="hint block">{t('pack.intro')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {!status && error === null && <p className="muted">{t('app.loading')}</p>}
      {status && !current && <p className="muted">{t('pack.none')}</p>}
      {current && (
        <>
          <p>
            {t('pack.current', {
              version: current.version,
              date: formatDate(current.built_at),
              name: current.built_by ?? t('pack.automatic'),
            })}
          </p>
          <ul className="pack-counts">
            {counted.map((f) => (
              <li key={f.name}>
                <strong>{f.records}</strong> {sectionName(f.name)}
              </li>
            ))}
            <li>
              <strong>{current.files.find((f) => f.name === 'network')?.records ?? 0}</strong> {t('pack.segments')}
            </li>
            <li>
              <strong>{current.files.find((f) => f.name === 'closures')?.records ?? 0}</strong> {t('pack.closures')}
            </li>
            <li>
              <strong>{current.media}</strong> {t('pack.media')}
            </li>
          </ul>
          <p className="muted">{t('pack.size', { kb: kb(current.bytes) })}</p>
          {current.excluded.length > 0 && (
            <Notice kind="error">
              <p>{t('pack.excludedTitle', { count: current.excluded.length })}</p>
              <ExclusionList excluded={current.excluded} />
            </Notice>
          )}
          {current.missing_media.length > 0 && (
            <Notice kind="error">{t('pack.missingMedia', { count: current.missing_media.length })}</Notice>
          )}
        </>
      )}
      <PackResultNotice result={result} />
      <div className="actions wrap">
        {user.role === 'owner' && (
          <button type="button" className="ghost strong" onClick={() => void buildNow()} disabled={busy}>
            {busy ? t('pack.building') : t('pack.buildNow')}
          </button>
        )}
        {current && (
          <>
            <a className="ghost button-link" href="/api/export/content.json" download>
              {t('pack.downloadJson')}
            </a>
            <a className="ghost button-link" href="/api/export/content.geojson" download>
              {t('pack.downloadGeojson')}
            </a>
          </>
        )}
      </div>
      {status && status.versions.length > 0 && (
        <details className="pack-versions">
          <summary>{t('pack.versions')}</summary>
          <table className="counts">
            <thead>
              <tr>
                <th scope="col">{t('pack.version')}</th>
                <th scope="col">{t('pack.when')}</th>
                <th scope="col">{t('pack.who')}</th>
                <th scope="col">{t('pack.why')}</th>
              </tr>
            </thead>
            <tbody>
              {status.versions.map((v) => (
                <tr key={v.version}>
                  <td>
                    {v.version}
                    {v.status !== 'published' && <span className="muted"> · {t(`pack.status.${v.status}`)}</span>}
                  </td>
                  <td>{formatDate(v.at)}</td>
                  <td>{v.by ?? '—'}</td>
                  <td>{noteText(v.notes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">{t('pack.keepHint')}</p>
        </details>
      )}
    </section>
  );
}
