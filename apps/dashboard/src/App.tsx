import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { can } from '@petra-city/shared';
import type { AuthStatus, User } from '@petra-city/shared';
import lockupDark from '../../../brand/logo/lockup-horizontal-dark.svg';
import lockupLight from '../../../brand/logo/lockup-horizontal-light.svg';
import markDark from '../../../brand/logo/mark-dark.svg';
import markLight from '../../../brand/logo/mark-light.svg';
import { api, post, setSessionEndedHandler } from './api.ts';
import { useWaiting } from './marketplace.ts';
import type { Page, Route } from './router.ts';
import { useRoute } from './router.ts';
import { AcceptInvitation } from './screens/AcceptInvitation.tsx';
import { Account } from './screens/Account.tsx';
import { ChangeLog } from './screens/ChangeLog.tsx';
import { Guide } from './screens/Guide.tsx';
import { RouteTestScreen } from './screens/RouteTest.tsx';
import { StorageScreen } from './screens/Storage.tsx';
import { ContentEdit } from './screens/content/ContentEdit.tsx';
import { ContentList } from './screens/content/ContentList.tsx';
import { Editors } from './screens/Editors.tsx';
import { Home } from './screens/Home.tsx';
import { Setup } from './screens/Setup.tsx';
import { SignIn } from './screens/SignIn.tsx';
import { AppVisuals } from './screens/AppVisuals.tsx';
import { ChoiceLists } from './screens/ChoiceLists.tsx';
import { TripPlanner } from './screens/TripPlanner.tsx';
import { SafePoints } from './screens/SafePoints.tsx';
import { BookingPage, BookingsList } from './screens/Bookings.tsx';
import { MarkPaidPage, MoneyBookingPage, MoneyPage } from './screens/Money.tsx';
import { ReviewPage, ReviewsList } from './screens/Reviews.tsx';
import { ListingsToReview } from './screens/ListingsToReview.tsx';
import { ProviderUpdates } from './screens/ProviderUpdates.tsx';
import { ProviderList, ProviderPage } from './screens/Providers.tsx';
import { SearchScreen } from './screens/Search.tsx';
import { Menu } from './shell/Menu.tsx';
import { TopBar } from './shell/TopBar.tsx';
import type { MenuEntry } from './shell/menu.ts';
import { crumbsOf, menuKeyOf, menuOf } from './shell/menu.ts';
import { ErrorNotice, Notice, ThemeContext, ThemeToggle, useTheme } from './ui.tsx';

type View =
  | { kind: 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'invitation'; token: string }
  | { kind: 'setup'; status: AuthStatus }
  | { kind: 'signIn' }
  | { kind: 'app'; user: User };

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

  // After signing in, the dashboard opens the screen whose link was followed (or Home).
  const signedIn = (user: User) => setView({ kind: 'app', user });

  async function signOut() {
    try {
      await post('/auth/logout');
    } finally {
      setView({ kind: 'signIn' });
    }
  }

  const lockup = <img src={theme === 'dark' ? lockupDark : lockupLight} alt={t('app.name')} className="lockup" />;
  const mark = <img src={theme === 'dark' ? markDark : markLight} alt={t('app.name')} className="mark" />;

  if (view.kind !== 'app') {
    return (
      <div className="shell">
        <header className="top">
          {lockup}
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </header>
        <main className="content auth">
          {view.kind === 'loading' && <p className="muted">{t('app.loading')}</p>}
          {view.kind === 'error' && <ErrorNotice error={view.error} />}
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

  return (
    <ThemeContext.Provider value={theme}>
      <SignedInShell
        user={view.user}
        lockup={lockup}
        mark={mark}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignOut={signOut}
      />
    </ThemeContext.Provider>
  );
}

/** A phone or a narrow window: the menu slides in from the side instead of staying beside the screen. */
const PHONE = '(max-width: 900px)';

function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const onChange = () => setPhone(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return phone;
}

/** The menu folded to icons is kept in this browser (E1); without storage it lasts for the visit. */
const FOLDED_KEY = 'petra-dashboard-menu-folded';

function readFolded(): boolean {
  try {
    return window.localStorage.getItem(FOLDED_KEY) === '1';
  } catch {
    return false;
  }
}

function keepFolded(folded: boolean) {
  try {
    window.localStorage.setItem(FOLDED_KEY, folded ? '1' : '0');
  } catch {
    // Not kept: the menu opens in full next time.
  }
}

function SignedInShell({
  user,
  lockup,
  mark,
  theme,
  onToggleTheme,
  onSignOut,
}: {
  user: User;
  lockup: ReactNode;
  mark: ReactNode;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const route = useRoute();
  const phone = usePhone();
  const [menuOpen, setMenuOpen] = useState(false);
  const [folded, setFolded] = useState(readFolded);
  const [recordPage, setRecordPage] = useState<Page | null>(null);
  const aside = useRef<HTMLElement>(null);
  // What waits in the Marketplace (A4): read again on each screen, and after a decision taken in place.
  const waiting = useWaiting(can(user.role, 'providers.review'), route);
  const entries = useMemo(() => menuOf(user.role, waiting), [user.role, waiting]);
  const current = menuKeyOf(route, recordPage);

  // On a phone the menu closes when a screen opens, and with Escape.
  useEffect(() => setMenuOpen(false), [route]);
  useEffect(() => {
    if (!menuOpen) return;
    // The menu's close button takes the focus, so the keyboard starts in the menu.
    aside.current?.querySelector<HTMLElement>('.menu-top button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const fold = (next: boolean) => {
    setFolded(next);
    keepFolded(next);
  };

  return (
    <div className="app" data-folded={folded && !phone}>
      <aside ref={aside} id="main-menu" className="sidebar" data-open={menuOpen}>
        <Menu
          user={user}
          entries={entries}
          current={current}
          lockup={lockup}
          mark={mark}
          folded={folded}
          onFold={fold}
          phone={phone}
          onClose={() => setMenuOpen(false)}
          onSignOut={onSignOut}
        />
      </aside>
      {phone && menuOpen && (
        <button
          type="button"
          className="backdrop"
          tabIndex={-1}
          aria-label={t('nav.closeMenu')}
          onClick={() => setMenuOpen(false)}
        />
      )}
      <div className="main">
        <TopBar
          crumbs={crumbsOf(route, recordPage, entries)}
          query={route.page === 'search' ? route.q : ''}
          theme={theme}
          onToggleTheme={onToggleTheme}
          mark={mark}
          menuOpen={menuOpen}
          onOpenMenu={() => setMenuOpen(true)}
        />
        <main className="content wide">
          <Screen route={route} user={user} entries={entries} onRecordPage={setRecordPage} />
        </main>
      </div>
    </div>
  );
}

function Screen({
  route,
  user,
  entries,
  onRecordPage,
}: {
  route: Route;
  user: User;
  entries: readonly MenuEntry[];
  onRecordPage: (page: Page | null) => void;
}) {
  const { t } = useTranslation();
  switch (route.page) {
    case 'home':
      return <Home user={user} />;
    case 'search':
      return <SearchScreen q={route.q} entries={entries} />;
    case 'list':
      return (
        <ContentList
          key={`${route.view.slug}:${route.tab.slug}`}
          view={route.view}
          tab={route.tab}
          status={route.status}
        />
      );
    case 'record':
      return (
        <ContentEdit
          key={route.section.slug}
          section={route.section}
          id={route.id}
          me={user}
          preset={route.preset}
          step={route.step}
          onPage={onRecordPage}
        />
      );
    case 'changes':
      return <ChangeLog />;
    case 'storage':
      return <StorageScreen me={user} />;
    case 'guide':
      return <Guide />;
    case 'routes':
      return <RouteTestScreen />;
    case 'editors':
      return can(user.role, 'users.manage') ? (
        <Editors me={user} />
      ) : (
        <Notice kind="error">{t('errors.forbidden')}</Notice>
      );
    case 'account':
      return <Account user={user} />;
    case 'providers':
    case 'provider':
      if (!can(user.role, 'providers.review')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return route.page === 'providers' ? (
        <ProviderList status={route.status} />
      ) : (
        <ProviderPage key={route.id} id={route.id} tab={route.tab} />
      );
    case 'listings':
      if (!can(user.role, 'providers.review')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <ListingsToReview />;
    case 'updates':
      if (!can(user.role, 'providers.review')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <ProviderUpdates />;
    case 'bookings':
    case 'booking':
      if (!can(user.role, 'bookings.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return route.page === 'bookings' ? (
        <BookingsList key={JSON.stringify(route.filters)} filters={route.filters} />
      ) : (
        <BookingPage key={route.id} id={route.id} />
      );
    case 'money':
    case 'moneyBooking':
    case 'payout':
      if (!can(user.role, 'bookings.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return route.page === 'money' ? (
        <MoneyPage key={JSON.stringify(route.filters)} filters={route.filters} />
      ) : route.page === 'moneyBooking' ? (
        <MoneyBookingPage key={route.id} id={route.id} />
      ) : (
        <MarkPaidPage key={route.providerId} providerId={route.providerId} />
      );
    case 'reviews':
    case 'review':
      if (!can(user.role, 'reviews.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return route.page === 'reviews' ? (
        <ReviewsList key={JSON.stringify(route.filters)} filters={route.filters} />
      ) : (
        <ReviewPage key={route.id} id={route.id} />
      );
    case 'visuals':
      if (!can(user.role, 'visuals.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <AppVisuals />;
    case 'planner':
      if (!can(user.role, 'settings.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <TripPlanner />;
    case 'safePoints':
      return <SafePoints key={route.id ?? 'all'} id={route.id} role={user.role} />;
    case 'options':
      if (!can(user.role, 'options.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <ChoiceLists key={route.list} list={route.list} />;
    case 'notFound':
      return <Notice kind="error">{t('errors.not_found')}</Notice>;
  }
}
