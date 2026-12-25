// Change-log lines as a short list with an icon for what was done (E2 Home's Recent activity, E4 a provider's Activity),
// worded like the change log itself.
import { useTranslation } from 'react-i18next';
import type { LucideIcon } from 'lucide-react';
import {
  CalendarDaysIcon,
  CalendarXIcon,
  CircleCheckIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  StarIcon,
  Trash2Icon,
  Undo2Icon,
  UserCheckIcon,
  UserXIcon,
} from 'lucide-react';
import type { ChangeLogEntry } from '@petra-city/shared';
import { formatDate } from '../ui.tsx';
import { entryWords } from './ChangeLog.tsx';

/** An icon for a change, by what was done: published, sent back, deleted, approved, created, or changed. */
function activityLook(action: string): {
  readonly icon: LucideIcon;
  readonly tone: 'highlight' | 'attention' | 'muted';
} {
  if (action === 'pack.build') return { icon: RefreshCwIcon, tone: 'highlight' };
  if (action === 'booking.cancel') return { icon: CalendarXIcon, tone: 'attention' };
  if (action === 'listing.calendar' || action === 'listing.rooms') return { icon: CalendarDaysIcon, tone: 'muted' };
  // A driver's shared departures (Stage H3): one cancelled with its bookings needs a look.
  if (action === 'listing.departure_cancel') return { icon: CalendarXIcon, tone: 'attention' };
  if (action === 'listing.departure') return { icon: CalendarDaysIcon, tone: 'muted' };
  if (action === 'provider.approve') return { icon: UserCheckIcon, tone: 'highlight' };
  if (action === 'provider.reject' || action === 'provider.purge') return { icon: UserXIcon, tone: 'attention' };
  if (action.endsWith('.publish')) return { icon: CircleCheckIcon, tone: 'highlight' };
  if (action.endsWith('send_back')) return { icon: Undo2Icon, tone: 'attention' };
  if (/(delete|remove|purge|cleanup|discard)/.test(action)) return { icon: Trash2Icon, tone: 'attention' };
  if (action.startsWith('review.')) return { icon: StarIcon, tone: 'muted' };
  if (action.endsWith('create') || action.endsWith('upload') || action.endsWith('add')) {
    return { icon: PlusIcon, tone: 'muted' };
  }
  return { icon: PencilIcon, tone: 'muted' };
}

export function ActivityList({ entries }: { entries: readonly ChangeLogEntry[] }) {
  const { t } = useTranslation();
  return (
    <ol className="activity-list">
      {entries.map((entry) => {
        const words = entryWords(entry, t);
        const look = activityLook(entry.action);
        const Icon = look.icon;
        return (
          <li key={entry.id} className="activity-row">
            <span className={`round-icon ${look.tone}`} aria-hidden="true">
              <Icon size={18} />
            </span>
            <span className="activity-text">
              <span>
                <strong>{words.who}</strong> {words.what}{' '}
                {words.item !== null && (words.href ? <a href={words.href}>{words.item}</a> : words.item)}
              </span>
              <span className="activity-sub">{words.kind}</span>
            </span>
            <time className="activity-when" dateTime={entry.at}>
              {formatDate(entry.at)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
