import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { InviteResponse, PendingInvitation, User } from '@petra-city/shared';
import { api, post } from '../api.ts';
import { Field, Notice, errorMessage, fieldError, formatDate } from '../ui.tsx';

interface People {
  users: User[];
  invitations: PendingInvitation[];
}

/** Owner only: invite editors with a one-time link, and disable or enable them. */
export function Editors({ me }: { me: User }) {
  const { t } = useTranslation();
  const [people, setPeople] = useState<People | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [created, setCreated] = useState<{ link: string; name: string; expires: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    api<People>('/users').then(setPeople, setLoadError);
  }, []);
  useEffect(load, [load]);

  async function invite(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await post<InviteResponse>('/users/invite', { name, email });
      // The link is built here, from this dashboard's own address; only the token comes from the API.
      const link = `${window.location.origin}${import.meta.env.BASE_URL}#invite=${res.token}`;
      setCreated({ link, name: res.user.name, expires: res.expires_at });
      setName('');
      setEmail('');
      load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      // Clipboard blocked: the link stays selectable in the box.
    }
  }

  async function toggle(user: User) {
    try {
      await post(`/users/${user.id}/${user.status === 'disabled' ? 'enable' : 'disable'}`);
      load();
    } catch (e) {
      setLoadError(e);
    }
  }

  return (
    <>
      <p className="eyebrow">{t('editors.eyebrow')}</p>
      <h1>{t('editors.title')}</h1>
      <p className="lede">{t('editors.lede')}</p>

      <form className="card" onSubmit={invite} noValidate>
        <h2>{t('editors.inviteTitle')}</h2>
        {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
        <div className="row">
          <Field
            id="invite-name"
            label={t('editors.name')}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldError(error, 'name')}
          />
          <Field
            id="invite-email"
            label={t('editors.email')}
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldError(error, 'email')}
          />
        </div>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t('editors.working') : t('editors.submit')}
        </button>

        {created && (
          <div className="link-box" aria-live="polite">
            <h3>{t('editors.linkTitle', { name: created.name })}</h3>
            <input
              readOnly
              value={created.link}
              aria-label={t('editors.linkTitle', { name: created.name })}
              onFocus={(e) => e.target.select()}
            />
            <p className="hint">{t('editors.linkHelp', { name: created.name, date: formatDate(created.expires) })}</p>
            <button type="button" className="ghost" onClick={() => copy(created.link)}>
              {copied ? t('editors.copied') : t('editors.copy')}
            </button>
          </div>
        )}
      </form>

      <section className="card">
        <h2>{t('editors.peopleTitle')}</h2>
        {loadError !== null && <Notice kind="error">{errorMessage(loadError)}</Notice>}
        {!people && loadError === null && <p className="muted">{t('app.loading')}</p>}
        {people && (
          <ul className="people">
            {people.users.map((user) => (
              <li key={user.id}>
                <div>
                  <strong>{user.name}</strong>
                  {user.id === me.id && <span className="muted"> ({t('editors.you')})</span>}
                  <div className="muted">
                    {user.email} · {t(`nav.roles.${user.role}`)} ·{' '}
                    {user.last_login_at
                      ? t('editors.lastLogin', { date: formatDate(user.last_login_at) })
                      : t('editors.neverSignedIn')}
                  </div>
                </div>
                <div className="actions">
                  <span className={`badge ${user.status === 'active' ? 'ok' : 'attention'}`}>
                    {t(`editors.status.${user.status}`)}
                  </span>
                  {user.id !== me.id && (
                    <button type="button" className="ghost" onClick={() => toggle(user)}>
                      {user.status === 'disabled' ? t('editors.enable') : t('editors.disable')}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <h3>{t('editors.pendingTitle')}</h3>
        {people && people.invitations.length === 0 && <p className="muted">{t('editors.noPending')}</p>}
        {people && people.invitations.length > 0 && (
          <ul className="people">
            {people.invitations.map((invitation) => (
              <li key={invitation.id}>
                <span>{invitation.email}</span>
                <span className="muted">{t('editors.expiresOn', { date: formatDate(invitation.expires_at) })}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
