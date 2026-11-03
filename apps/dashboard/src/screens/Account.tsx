import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { User } from '@petra-city/shared';
import { post } from '../api.ts';
import { Field, Notice, errorMessage, fieldError } from '../ui.tsx';

export function Account({ user }: { user: User }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setDone(false);
    setMismatch(next !== confirm);
    if (next !== confirm) return;
    setBusy(true);
    try {
      await post('/auth/password', { current_password: current, new_password: next });
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirm('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="eyebrow">{t('account.eyebrow')}</p>
      <h1>{t('account.title')}</h1>
      <p className="lede">
        {user.name} · {user.email} · {t(`nav.roles.${user.role}`)}
      </p>

      <form className="card" onSubmit={submit} noValidate>
        <h2>{t('account.passwordTitle')}</h2>
        {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
        {done && <Notice kind="success">{t('account.changed')}</Notice>}
        <Field
          id="current-password"
          label={t('account.current')}
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <Field
          id="new-password"
          label={t('account.new')}
          hint={t('account.newHint')}
          type="password"
          autoComplete="new-password"
          required
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={fieldError(error, 'new_password')}
        />
        <Field
          id="confirm-password"
          label={t('account.confirm')}
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch ? t('errors.passwords_differ') : undefined}
        />
        <button type="submit" className="primary" disabled={busy}>
          {busy ? t('account.working') : t('account.submit')}
        </button>
      </form>
    </>
  );
}
