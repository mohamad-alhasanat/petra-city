import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { AuthStatus, User } from '@petra-city/shared';
import { post } from '../api.ts';
import { Field, Notice, errorMessage, fieldError } from '../ui.tsx';

/** The one-time page that creates the owner account (only while no account exists). */
export function Setup({ status, onDone }: { status: AuthStatus; onDone: (user: User) => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ setup_code: '', name: '', email: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [mismatch, setMismatch] = useState(false);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  if (!status.setup_enabled) {
    return (
      <section className="card auth-card">
        <p className="eyebrow">{t('setup.eyebrow')}</p>
        <h1>{t('setup.disabledTitle')}</h1>
        <ol className="steps">
          <li>{t('setup.disabledStep1')}</li>
          <li>{t('setup.disabledStep2')}</li>
          <li>{t('setup.disabledStep3')}</li>
          <li>{t('setup.disabledStep4')}</li>
        </ol>
        <button type="button" className="primary" onClick={() => window.location.reload()}>
          {t('setup.reload')}
        </button>
      </section>
    );
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMismatch(form.password !== form.confirm);
    if (form.password !== form.confirm) return;
    setBusy(true);
    try {
      const { confirm: _confirm, ...body } = form;
      const { user } = await post<{ user: User }>('/auth/setup', body);
      onDone(user);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card auth-card" onSubmit={submit} noValidate>
      <p className="eyebrow">{t('setup.eyebrow')}</p>
      <h1>{t('setup.title')}</h1>
      <p className="lede">{t('setup.lede')}</p>
      {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
      <Field
        id="setup-code"
        label={t('setup.code')}
        hint={t('setup.codeHint')}
        type="password"
        autoComplete="off"
        required
        value={form.setup_code}
        onChange={set('setup_code')}
      />
      <Field
        id="name"
        label={t('setup.name')}
        autoComplete="name"
        required
        value={form.name}
        onChange={set('name')}
        error={fieldError(error, 'name')}
      />
      <Field
        id="email"
        label={t('setup.email')}
        type="email"
        autoComplete="username"
        required
        value={form.email}
        onChange={set('email')}
        error={fieldError(error, 'email')}
      />
      <Field
        id="password"
        label={t('setup.password')}
        hint={t('setup.passwordHint')}
        type="password"
        autoComplete="new-password"
        required
        value={form.password}
        onChange={set('password')}
        error={fieldError(error, 'password')}
      />
      <Field
        id="confirm"
        label={t('setup.confirm')}
        type="password"
        autoComplete="new-password"
        required
        value={form.confirm}
        onChange={set('confirm')}
        error={mismatch ? t('errors.passwords_differ') : undefined}
      />
      <button type="submit" className="primary" disabled={busy}>
        {busy ? t('setup.working') : t('setup.submit')}
      </button>
    </form>
  );
}
