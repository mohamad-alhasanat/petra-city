import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { User } from '@petra-city/shared';
import { post } from '../api.ts';
import { Field, Notice, errorMessage, fieldError } from '../ui.tsx';

export function SignIn({ onSignedIn }: { onSignedIn: (user: User) => void }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await post<{ user: User }>('/auth/login', { email, password });
      onSignedIn(user);
    } catch (e) {
      setError(e);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow">{t('signIn.eyebrow')}</p>
      <h1>{t('signIn.title')}</h1>
      {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
      <Field
        id="email"
        label={t('signIn.email')}
        type="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError(error, 'email')}
      />
      <Field
        id="password"
        label={t('signIn.password')}
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" className="primary" disabled={busy}>
        {busy ? t('signIn.working') : t('signIn.submit')}
      </button>
    </form>
  );
}
