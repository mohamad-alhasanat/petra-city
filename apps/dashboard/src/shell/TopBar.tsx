// The top bar (E1): where you are, the search box (Ctrl K from anywhere, Q135), the theme and the guide. On a phone:
// the menu button, the mark, and search as a button.
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpenIcon, MenuIcon, MoonIcon, SearchIcon, SunIcon } from 'lucide-react';
import { SEARCH_MAX } from '@petra-city/shared';
import { go, searchPath } from '../router.ts';
import type { Crumb } from './menu.ts';

interface TopBarProps {
  readonly crumbs: readonly Crumb[];
  /** The words of the search on screen, so the box shows them. */
  readonly query: string;
  readonly theme: 'dark' | 'light';
  readonly onToggleTheme: () => void;
  readonly mark: ReactNode;
  readonly menuOpen: boolean;
  readonly onOpenMenu: () => void;
}

export function TopBar({ crumbs, query, theme, onToggleTheme, mark, menuOpen, onOpenMenu }: TopBarProps) {
  const { t } = useTranslation();
  const [q, setQ] = useState(query);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => setQ(query), [query]);

  // Ctrl K (⌘K on a Mac) puts the cursor in the search box from anywhere in the dashboard.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    go(searchPath(q));
  };
  const themeLabel = theme === 'dark' ? t('app.themeLight') : t('app.themeDark');

  return (
    <header className="topbar">
      <button
        type="button"
        className="icon-button topbar-phone"
        aria-label={t('nav.menu')}
        aria-expanded={menuOpen}
        aria-controls="main-menu"
        onClick={onOpenMenu}
      >
        <MenuIcon size={20} aria-hidden="true" />
      </button>
      <a href="#/" className="topbar-mark topbar-phone" aria-label={t('nav.home')}>
        {mark}
      </a>
      <nav aria-label={t('nav.youAreHere')} className="crumbs">
        <ol>
          {crumbs.map((crumb, index) => (
            <li key={`${crumb.label}-${index}`}>
              {crumb.href ? (
                <a href={crumb.href}>{t(crumb.label)}</a>
              ) : (
                <span aria-current={index === crumbs.length - 1 ? 'page' : undefined}>{t(crumb.label)}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <form role="search" className="topbar-search" onSubmit={submit}>
        {/* The whole box puts the cursor in the search: the icon and the Ctrl K hint too. */}
        <label className="topbar-search-box">
          <SearchIcon size={18} aria-hidden="true" />
          <input
            ref={box}
            type="search"
            value={q}
            maxLength={SEARCH_MAX}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') event.currentTarget.blur();
            }}
            aria-label={t('search.label')}
            placeholder={t('search.placeholder')}
          />
          <kbd aria-hidden="true">Ctrl K</kbd>
        </label>
      </form>
      <a href={`#${searchPath('')}`} className="icon-button topbar-phone" aria-label={t('search.title')}>
        <SearchIcon size={20} aria-hidden="true" />
      </a>
      <button type="button" className="icon-button" aria-label={themeLabel} title={themeLabel} onClick={onToggleTheme}>
        {theme === 'dark' ? <SunIcon size={20} aria-hidden="true" /> : <MoonIcon size={20} aria-hidden="true" />}
      </button>
      <a href="#/guide" className="icon-button topbar-wide" aria-label={t('guide.title')} title={t('guide.title')}>
        <BookOpenIcon size={20} aria-hidden="true" />
      </a>
    </header>
  );
}
