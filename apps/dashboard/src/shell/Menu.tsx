// The side menu (E1): six groups, each with its icon (shell/menu.ts). A group opens in place and the group of the open
// page stays open; a number shows what waits. On a computer the menu folds to its icons (kept in this browser); on a
// phone it slides in from the side, opened from the top bar.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDownIcon, LogOutIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, XIcon } from 'lucide-react';
import type { User } from '@petra-city/shared';
import { Glyph } from './icons.tsx';
import type { GroupKey, MenuEntry, MenuGroup, MenuItem } from './menu.ts';
import { groupCount, groupOf } from './menu.ts';

type OpenGroups = Readonly<Partial<Record<GroupKey, boolean>>>;

/** Open at first: the Marketplace (what waits) and the group of the open page. */
function firstOpen(entries: readonly MenuEntry[], current: string | null): OpenGroups {
  const holding = groupOf(entries, current);
  return { market: true, ...(holding ? { [holding]: true } : {}) };
}

interface MenuProps {
  readonly user: User;
  readonly entries: readonly MenuEntry[];
  /** The menu entry of the open screen. */
  readonly current: string | null;
  /** The full logo, and the mark alone for the folded menu. */
  readonly lockup: ReactNode;
  readonly mark: ReactNode;
  /** Folded to icons (a computer only: a phone always shows the words). */
  readonly folded: boolean;
  readonly onFold: (folded: boolean) => void;
  /** A phone: the menu slides in, with a close button. */
  readonly phone: boolean;
  readonly onClose: () => void;
  readonly onSignOut: () => void;
}

export function Menu({ user, entries, current, lockup, mark, folded, onFold, phone, onClose, onSignOut }: MenuProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<OpenGroups>(() => firstOpen(entries, current));
  const holding = groupOf(entries, current);
  const small = folded && !phone;

  // Opening a page in a closed group (from a link or Back) opens its group.
  useEffect(() => {
    if (holding) setOpen((o) => (o[holding] ? o : { ...o, [holding]: true }));
  }, [holding]);

  const label = (entry: MenuItem | MenuGroup, count: number) =>
    count > 0 ? `${t(entry.label)}, ${t('nav.waiting', { count })}` : t(entry.label);

  const link = (item: MenuItem, sub: boolean) => (
    <a
      className={sub ? 'menu-item sub' : 'menu-item'}
      href={item.href}
      aria-current={current === item.key ? 'page' : undefined}
      aria-label={small || item.count > 0 ? label(item, item.count) : undefined}
      title={small ? t(item.label) : undefined}
    >
      <Glyph name={item.icon} size={sub ? 18 : 20} />
      {!small && <span className="menu-label">{t(item.label)}</span>}
      {item.count > 0 && (
        <span className="menu-count" aria-hidden="true">
          {item.count}
        </span>
      )}
    </a>
  );

  const group = (g: MenuGroup) => {
    const isOpen = open[g.key] === true;
    const total = groupCount(g);
    const press = () => {
      if (small) {
        // Folded: a group's icon opens the full menu on that group.
        setOpen((o) => ({ ...o, [g.key]: true }));
        onFold(false);
      } else {
        setOpen((o) => ({ ...o, [g.key]: !isOpen }));
      }
    };
    return (
      <>
        <button
          type="button"
          className="menu-group"
          data-holds={holding === g.key}
          aria-expanded={small ? undefined : isOpen}
          aria-controls={small ? undefined : `menu-${g.key}`}
          aria-label={small ? label(g, total) : undefined}
          title={small ? t(g.label) : undefined}
          onClick={press}
        >
          <Glyph name={g.icon} />
          {!small && <span className="menu-label">{t(g.label)}</span>}
          {(small || !isOpen) && total > 0 && (
            <span className="menu-count" aria-hidden="true">
              {total}
            </span>
          )}
          {!small && <ChevronDownIcon className="menu-chevron" size={18} aria-hidden="true" data-open={isOpen} />}
        </button>
        {!small && isOpen && (
          <ul id={`menu-${g.key}`} className="menu-sub">
            {g.items.map((i) => (
              <li key={i.key}>{link(i, true)}</li>
            ))}
          </ul>
        )}
      </>
    );
  };

  const initial = user.name.trim().charAt(0).toUpperCase() || '·';

  return (
    <div className="menu" data-folded={small}>
      <div className="menu-top">
        <a href="#/" className="menu-brand" aria-label={t('nav.home')}>
          {small ? mark : lockup}
        </a>
        {phone ? (
          <button type="button" className="icon-button" aria-label={t('nav.closeMenu')} onClick={onClose}>
            <XIcon size={20} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            className="icon-button menu-fold"
            aria-label={small ? t('nav.unfold') : t('nav.fold')}
            title={small ? t('nav.unfold') : t('nav.fold')}
            onClick={() => onFold(!small)}
          >
            {small ? (
              <PanelLeftOpenIcon size={20} aria-hidden="true" />
            ) : (
              <PanelLeftCloseIcon size={20} aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      <nav aria-label={t('nav.label')} className="menu-nav">
        <ul className="menu-list">
          {entries.map((entry) => (
            <li key={entry.kind === 'item' ? entry.item.key : entry.group.key}>
              {entry.kind === 'item' ? link(entry.item, false) : group(entry.group)}
            </li>
          ))}
        </ul>
      </nav>

      <div className="menu-user">
        <span className="menu-monogram" aria-hidden="true">
          {initial}
        </span>
        {!small && (
          <a href="#/account" className="menu-user-link" aria-current={current === 'account' ? 'page' : undefined}>
            <span className="menu-user-name">{user.name}</span>
            <span className="menu-user-role">
              {t(`nav.roles.${user.role}`)} · {t('nav.account')}
            </span>
          </a>
        )}
        <button
          type="button"
          className="icon-button"
          aria-label={t('nav.signOut')}
          title={t('nav.signOut')}
          onClick={onSignOut}
        >
          <LogOutIcon size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
