// MARKETPLACE → Provider updates (B4, Mohamad 2026-11-09; Q100; the canvas's D4): write once, and every provider
// chosen sees it on Today and in Notifications in the app, and by email. Who sees it: every approved provider, or those
// of some categories; the button says how many it reaches. A preview shows it as providers see it on Today. What was
// sent is listed with who it was for and how many have seen it. An update is never changed once sent.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PROVIDER_CATEGORIES } from '@petra-city/shared';
import type { ProviderCategory, ProviderUpdatesView } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { api, post } from '../api.ts';
import { ErrorNotice, Field, Notice, TextAreaField, fieldError, formatDate } from '../ui.tsx';

/** "All providers", or the categories in words. */
function audienceWords(t: TFunction, audience: readonly ProviderCategory[]): string {
  return audience.length === 0
    ? t('providerUpdates.all')
    : audience.map((c) => t(`providerUpdates.categories.${c}`)).join(', ');
}

export function ProviderUpdates() {
  const { t } = useTranslation();
  const [data, setData] = useState<ProviderUpdatesView | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<ProviderCategory[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<ProviderUpdatesView>('/provider-updates').then(
      (res) => active && setData(res),
      (e: unknown) => active && setLoadError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  const counts = data?.providers;
  const chosen: readonly ProviderCategory[] = audience.length === 0 ? PROVIDER_CATEGORIES : audience;
  const recipients = counts ? chosen.reduce((n, c) => n + (counts[c] ?? 0), 0) : 0;
  const toggle = (category: ProviderCategory) =>
    setAudience((current) =>
      current.includes(category)
        ? current.filter((c) => c !== category)
        : PROVIDER_CATEGORIES.filter((c) => c === category || current.includes(c)),
    );

  async function send(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await post<ProviderUpdatesView>('/provider-updates', { title, message, audience });
      setData(res);
      setDone(t('providerUpdates.done', { count: res.items[0]?.recipients ?? recipients }));
      setTitle('');
      setMessage('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.market')}</p>
          <h1>{t('providerUpdates.title')}</h1>
          <p className="lede">{t('providerUpdates.lede')}</p>
        </div>
      </div>
      {loadError !== null && <ErrorNotice error={loadError} />}
      {!data && loadError === null && <p className="muted">{t('app.loading')}</p>}

      {data && (
        <div className="updates-layout">
          <form className="card" onSubmit={(e) => void send(e)} aria-labelledby="update-new">
            <h2 id="update-new">{t('providerUpdates.new')}</h2>
            <Field
              id="update-title"
              label={t('providerUpdates.titleLabel')}
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              error={fieldError(error, 'title')}
            />
            <TextAreaField
              id="update-message"
              label={t('providerUpdates.message')}
              rows={6}
              value={message}
              maxLength={2000}
              onChange={(e) => setMessage(e.target.value)}
              error={fieldError(error, 'message')}
            />
            <fieldset className="audience" aria-describedby="audience-hint">
              <legend className="field-label">{t('providerUpdates.audience')}</legend>
              <button
                type="button"
                className="pill-toggle"
                aria-pressed={audience.length === 0}
                onClick={() => setAudience([])}
              >
                {t('providerUpdates.all')}
              </button>
              {PROVIDER_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="pill-toggle"
                  aria-pressed={audience.includes(c)}
                  onClick={() => toggle(c)}
                >
                  {t(`providerUpdates.categories.${c}`)} <span className="muted">· {data.providers[c]}</span>
                </button>
              ))}
              <p id="audience-hint" className="hint">
                {t('providerUpdates.emailToo')}
              </p>
              {fieldError(error, 'audience') && <p className="field-error">{fieldError(error, 'audience')}</p>}
            </fieldset>
            {done && <Notice kind="success">{done}</Notice>}
            {error !== null && !fieldError(error, 'title') && !fieldError(error, 'message') && (
              <ErrorNotice error={error} />
            )}
            <div className="actions">
              <button
                type="submit"
                className="primary"
                disabled={busy || title.trim() === '' || message.trim() === '' || recipients === 0}
              >
                {recipients === 0 ? t('providerUpdates.noOne') : t('providerUpdates.send', { count: recipients })}
              </button>
            </div>
          </form>

          <aside className="update-preview" aria-labelledby="update-preview-title">
            <p id="update-preview-title" className="eyebrow muted">
              {t('providerUpdates.preview')}
            </p>
            <div className="phone-frame">
              <p className="eyebrow">{t('providerUpdates.todayTitle')}</p>
              <div className="card update-card">
                <strong>{title.trim() || t('providerUpdates.titlePlaceholder')}</strong>
                <p className="muted pre-line">{message.trim() || t('providerUpdates.messagePlaceholder')}</p>
                <p className="hint">{t('providerUpdates.now')}</p>
              </div>
            </div>
          </aside>
        </div>
      )}

      {data && (
        <section className="card" aria-labelledby="updates-sent">
          <h2 id="updates-sent">{t('providerUpdates.sent')}</h2>
          {data.items.length === 0 ? (
            <p className="muted">{t('providerUpdates.none')}</p>
          ) : (
            <div className="table-scroll">
              <table className="sent-updates">
                <thead>
                  <tr>
                    <th scope="col">{t('providerUpdates.titleLabel')}</th>
                    <th scope="col">{t('providerUpdates.audience')}</th>
                    <th scope="col">{t('providerUpdates.date')}</th>
                    <th scope="col">{t('providerUpdates.seen')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u) => (
                    <tr key={u.id}>
                      <th scope="row">{u.title}</th>
                      <td>{audienceWords(t, u.audience)}</td>
                      <td className="muted">
                        {formatDate(u.created_at)}
                        {u.created_by_name ? ` · ${u.created_by_name}` : ''}
                      </td>
                      <td>{t('providerUpdates.seenOf', { seen: u.seen, count: u.recipients })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </>
  );
}
