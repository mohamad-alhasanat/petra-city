import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { can } from '@petra-city/shared';
import type { AuthStatus, User } from '@petra-city/shared';
import lockupDark from '../../../brand/logo/lockup-horizontal-dark.svg';
import lockupLight from '../../../brand/logo/lockup-horizontal-light.svg';
import { api, post, setSessionEndedHandler } from './api.ts';
import { useWaiting } from './marketplace.ts';
import type { Page, Route } from './router.ts';
import { PAGES, listPath, useRoute } from './router.ts';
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
import { BookingPage, BookingsList } from './screens/Bookings.tsx';
import { ReviewPage, ReviewsList } from './screens/Reviews.tsx';
import { ListingsToReview } from './screens/ListingsToReview.tsx';
import { ProviderUpdates } from './screens/ProviderUpdates.tsx';
import { ProviderList, ProviderReview } from './screens/Providers.tsx';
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
      <SignedInShell user={view.user} lockup={lockup} theme={theme} onToggleTheme={toggleTheme} onSignOut={signOut} />
    </ThemeContext.Provider>
  );
}

/** Which menu entry a screen belongs to: a record's is the page that lists it (`recordPage`, known once it loads). */
function menuKey(route: Route, recordPage: Page | null): string | null {
  if (route.page === 'list') return route.view.slug;
  if (route.page === 'record') return recordPage?.slug ?? null;
  if (route.page === 'provider') return 'providers';
  if (route.page === 'booking') return 'bookings';
  if (route.page === 'review') return 'reviews';
  return route.page;
}

function SignedInShell({
  user,
  lockup,
  theme,
  onToggleTheme,
  onSignOut,
}: {
  user: User;
  lockup: ReactNode;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignOut: () => void;
}) {
  const { t } = useTranslation();
  const route = useRoute();
  const [menuOpen, setMenuOpen] = useState(false);
  const [recordPage, setRecordPage] = useState<Page | null>(null);
  const current = menuKey(route, recordPage);
  const reviews = can(user.role, 'providers.review');
  // What waits in MARKETPLACE (A4): read again on each screen, and after a decision taken in place.
  const waiting = useWaiting(reviews, route);

  // On a phone the menu closes when a screen opens.
  useEffect(() => setMenuOpen(false), [route]);

  const link = (key: string, href: string, label: string, count?: number) => (
    <a
      key={key}
      className="nav-item"
      href={href}
      aria-current={current === key ? 'page' : undefined}
      aria-label={count ? `${label}, ${t('nav.waiting', { count })}` : undefined}
    >
      {label}
      {count ? (
        <span className="nav-count" aria-hidden="true">
          {count}
        </span>
      ) : null}
    </a>
  );

  return (
    <div className="app">
      <aside className="sidebar" data-open={menuOpen}>
        <div className="sidebar-top">
          <a href="#/" className="home-link" aria-label={t('nav.home')}>
            {lockup}
          </a>
          <button
            type="button"
            className="ghost menu-button"
            aria-expanded={menuOpen}
            aria-controls="main-menu"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? t('nav.closeMenu') : t('nav.menu')}
          </button>
        </div>
        <div id="main-menu" className="sidebar-menu">
          <nav aria-label={t('nav.label')} className="nav">
            {link('home', '#/', t('nav.home'))}
            {/* MARKETPLACE first (A4, 2026-11-08): what providers sent waits for the owner. */}
            {reviews && (
              <>
                <p className="nav-group">{t('nav.marketplace')}</p>
                {link('listings', '#/listings', t('listingsReview.title'), waiting?.listings)}
                {link(
                  'providers',
                  '#/providers',
                  t('providers.title'),
                  waiting ? waiting.applications + waiting.profiles : undefined,
                )}
                {link('updates', '#/updates', t('providerUpdates.title'))}
                {/* Bookings (C2.3): counted when a provider has not answered one after 20 hours. */}
                {can(user.role, 'bookings.manage') &&
                  link('bookings', '#/bookings', t('bookingsAdmin.title'), waiting?.bookings || undefined)}
                {/* Reviews (D3): counted when a provider reported one and it waits for a decision. */}
                {can(user.role, 'reviews.manage') &&
                  link('reviews', '#/reviews', t('reviewsAdmin.title'), waiting?.reviews || undefined)}
              </>
            )}
            <p className="nav-group">{t('nav.categories')}</p>
            {PAGES.filter((page) => page.group === 'categories').map((page) =>
              link(page.slug, `#${listPath(page)}`, t(`pages.${page.slug}.title`)),
            )}
            <p className="nav-group">{t('nav.map')}</p>
            {PAGES.filter((page) => page.group === 'map').map((page) =>
              link(page.slug, `#${listPath(page)}`, t(`pages.${page.slug}.title`)),
            )}
            {link('routes', '#/routes', t('routeTest.title'))}
            <p className="nav-group">{t('nav.records')}</p>
            {link('changes', '#/changes', t('changes.title'))}
            <p className="nav-group">{t('nav.system')}</p>
            {link('storage', '#/storage', t('storage.title'))}
            {can(user.role, 'options.manage') && link('options', '#/options', t('choiceLists.title'))}
            {can(user.role, 'visuals.manage') && link('visuals', '#/visuals', t('visuals.title'))}
            {link('guide', '#/guide', t('guide.title'))}
          </nav>
          <div className="sidebar-foot">
            <p className="who">
              <strong>{user.name}</strong>
              <span className="muted"> · {t(`nav.roles.${user.role}`)}</span>
            </p>
            <nav aria-label={t('nav.accountLabel')} className="nav">
              {can(user.role, 'users.manage') && link('editors', '#/editors', t('nav.editors'))}
              {link('account', '#/account', t('nav.account'))}
            </nav>
            <div className="top-actions">
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
              <button type="button" className="ghost" onClick={onSignOut}>
                {t('nav.signOut')}
              </button>
            </div>
          </div>
        </div>
      </aside>
      <main className="main">
        <div className="content wide">
          <Screen route={route} user={user} onRecordPage={setRecordPage} />
        </div>
      </main>
    </div>
  );
}

function Screen({
  route,
  user,
  onRecordPage,
}: {
  route: Route;
  user: User;
  onRecordPage: (page: Page | null) => void;
}) {
  const { t } = useTranslation();
  switch (route.page) {
    case 'home':
      return <Home user={user} />;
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
      return route.page === 'providers' ? <ProviderList status={route.status} /> : <ProviderReview id={route.id} />;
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
    case 'options':
      if (!can(user.role, 'options.manage')) return <Notice kind="error">{t('errors.forbidden')}</Notice>;
      return <ChoiceLists key={route.list} list={route.list} />;
    case 'notFound':
      return <Notice kind="error">{t('errors.not_found')}</Notice>;
  }
}
