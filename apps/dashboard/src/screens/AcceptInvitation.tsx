import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { InvitationDetails, User } from '@petra-city/shared';
import { post } from '../api.ts';
import { Field, Notice, errorMessage, fieldError, formatDate } from '../ui.tsx';

/** Opened from an invitation link (…/admin/#invite=TOKEN): the editor chooses a password. */
export function AcceptInvitation({
  token,
  onDone,
  onLeave,
}: {
  token: string;
  onDone: (user: User) => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  const [details, setDetails] = useState<InvitationDetails | null>(null);
  const [lookupError, setLookupError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    post<InvitationDetails>('/auth/invitation', { token })
      .then((found) => {
        if (!active) return;
        setDetails(found);
        setName(found.name);
      })
      .catch((e: unknown) => active && setLookupError(e));
    return () => {
      active = false;
    };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMismatch(password !== confirm);
    if (password !== confirm) return;
    setBusy(true);
    try {
      const { user } = await post<{ user: User }>('/auth/invitation/accept', { token, name, password });
      onDone(user);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  if (lookupError !== null) {
    return (
      <section className="card auth-card">
        <p className="eyebrow">{t('invitation.eyebrow')}</p>
        <h1>{t('invitation.title')}</h1>
        <Notice kind="error">{errorMessage(lookupError)}</Notice>
        <button type="button" className="primary" onClick={onLeave}>
          {t('invitation.toSignIn')}
        </button>
      </section>
    );
  }

  if (!details) {
    return (
      <section className="card auth-card" aria-busy="true">
        <p className="muted">{t('invitation.checking')}</p>
      </section>
    );
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow">{t('invitation.eyebrow')}</p>
      <h1>{t('invitation.title')}</h1>
      <p className="lede">{t('invitation.lede')}</p>
      {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
      <Field
        id="email"
        label={t('invitation.email')}
        type="email"
        autoComplete="username"
        value={details.email}
        readOnly
      />
      <Field
        id="name"
        label={t('invitation.name')}
        autoComplete="name"
        required
        value={name}
        onChange={(e) => setName(e.target.value)}
        error={fieldError(error, 'name')}
      />
      <Field
        id="password"
        label={t('invitation.password')}
        hint={t('invitation.passwordHint')}
        type="password"
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={fieldError(error, 'password')}
      />
      <Field
        id="confirm"
        label={t('invitation.confirm')}
        type="password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={mismatch ? t('errors.passwords_differ') : undefined}
      />
      <p className="hint">{t('invitation.expires', { date: formatDate(details.expires_at) })}</p>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? t('invitation.working') : t('invitation.submit')}
      </button>
    </form>
  );
}
