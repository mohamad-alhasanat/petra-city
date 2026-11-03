import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { User } from '@petra-city/shared';

type Health =
  | { state: 'loading' }
  | { state: 'ok'; database: string; schema: string; version: string }
  | { state: 'error'; message: string };

export function Home({ user }: { user: User }) {
  const { t } = useTranslation();
  const [health, setHealth] = useState<Health>({ state: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/health', { signal: controller.signal })
      .then(async (res) => {
        const body = (await res.json()) as { database?: string; schema?: string; version?: string };
        setHealth({
          state: 'ok',
          database: body.database ?? 'unknown',
          schema: body.schema ?? 'unknown',
          version: body.version ?? 'unknown',
        });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setHealth({ state: 'error', message: error instanceof Error ? error.message : t('errors.network') });
        }
      });
    return () => controller.abort();
  }, [t]);

  return (
    <>
      <p className="eyebrow">{t('home.eyebrow')}</p>
      <h1>{t('home.title')}</h1>
      <p className="lede">{t('home.lede', { name: user.name })}</p>

      <section className="card" aria-live="polite">
        <h2>{t('home.statusTitle')}</h2>
        {health.state === 'loading' && <p className="muted">{t('home.checking')}</p>}
        {health.state === 'ok' && (
          <p>
            <span className="badge ok">{t('home.online')}</span>{' '}
            {t('home.statusLine', { version: health.version, database: health.database, schema: health.schema })}
          </p>
        )}
        {health.state === 'error' && (
          <p>
            <span className="badge attention">{t('home.offline')}</span> {health.message}
          </p>
        )}
      </section>
    </>
  );
}
