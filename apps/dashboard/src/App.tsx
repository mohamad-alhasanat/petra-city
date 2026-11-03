import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { can } from '@petra-city/shared';
import type { AuthStatus, User } from '@petra-city/shared';
import lockupDark from '../../../brand/logo/lockup-horizontal-dark.svg';
import lockupLight from '../../../brand/logo/lockup-horizontal-light.svg';
import { api, post, setSessionEndedHandler } from './api.ts';
import { AcceptInvitation } from './screens/AcceptInvitation.tsx';
import { Account } from './screens/Account.tsx';
import { Editors } from './screens/Editors.tsx';
import { Home } from './screens/Home.tsx';
import { Setup } from './screens/Setup.tsx';
import { SignIn } from './screens/SignIn.tsx';
import { Notice, ThemeToggle, errorMessage, useTheme } from './ui.tsx';

type View =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'invitation'; token: string }
  | { kind: 'setup'; status: AuthStatus }
  | { kind: 'signIn' }
  | { kind: 'app'; user: User };

type Page = 'home' | 'editors' | 'account';

/** An invitation link opens the dashboard as …/admin/#invite=TOKEN (the token never reaches the server's logs). */
function invitationToken(): string | null {
  const match = /^#invite=([A-Za-z0-9_-]+)$/.exec(window.location.hash);
  return match?.[1] ?? null;
}

function forgetInvitationLink() {
  window.history.replaceState(null, '', window.location.pathname);
}

export function App() {
  const { t } = useTranslation();
  const [theme, toggleTheme] = useTheme();
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [page, setPage] = useState<Page>('home');

  const refresh = useCallback(() => {
    const token = invitationToken();
    if (token) return setView({ kind: 'invitation', token });
    api<AuthStatus>('/auth/status').then(
      (status) => {
        if (status.user) setView({ kind: 'app', user: status.user });
        else if (status.setup_required) setView({ kind: 'setup', status });
        else setView({ kind: 'signIn' });
      },
      (error: unknown) => setView({ kind: 'error', error }),
    );
  }, []);

  useEffect(refresh, [refresh]);
  useEffect(() => {
    setSessionEndedHandler(() => setView({ kind: 'signIn' }));
    return () => setSessionEndedHandler(null);
  }, []);

  const signedIn = (user: User) => {
    setPage('home');
    setView({ kind: 'app', user });
  };

  async function signOut() {
    try {
      await post('/auth/logout');
    } finally {
      setView({ kind: 'signIn' });
    }
  }

  const lockup = <img src={theme === 'dark' ? lockupDark : lockupLight} alt={t('app.name')} className="lockup" />;

  if (view.kind !== 'app') {
    return (
      <div className="shell">
        <header className="top">
          {lockup}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </header>
        <main className="content auth">
          {view.kind === 'loading' && <p className="muted">{t('app.loading')}</p>}
          {view.kind === 'error' && <Notice kind="error">{errorMessage(view.error)}</Notice>}
          {view.kind === 'signIn' && <SignIn onSignedIn={signedIn} />}
          {view.kind === 'setup' && <Setup status={view.status} onDone={signedIn} />}
          {view.kind === 'invitation' && (
            <AcceptInvitation
              token={view.token}
              onDone={(user) => {
                forgetInvitationLink();
                signedIn(user);
              }}
              onLeave={() => {
                forgetInvitationLink();
                refresh();
              }}
            />
          )}
        </main>
      </div>
    );
  }

  const { user } = view;
  const pages: Page[] = can(user.role, 'users.manage') ? ['home', 'editors', 'account'] : ['home', 'account'];

  return (
    <div className="shell">
      <header className="top">
        {lockup}
        <nav aria-label={t('nav.label')} className="nav">
          {pages.map((p) => (
            <button
              key={p}
              type="button"
              className="nav-item"
              aria-current={page === p ? 'page' : undefined}
              onClick={() => setPage(p)}
            >
              {t(`nav.${p}`)}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button type="button" className="ghost" onClick={signOut}>
            {t('nav.signOut')}
          </button>
        </div>
      </header>
      <main className="content">
        {page === 'home' && <Home user={user} />}
        {page === 'editors' && can(user.role, 'users.manage') && <Editors me={user} />}
        {page === 'account' && <Account user={user} />}
      </main>
    </div>
  );
}
