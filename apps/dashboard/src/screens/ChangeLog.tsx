import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChangeLogEntry } from '@petra-city/shared';
import { api } from '../api.ts';
import { recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, formatDate } from '../ui.tsx';

interface Page {
  entries: ChangeLogEntry[];
  next: number | null;
}

/** Who changed what, and when (audit_log), newest first. Filters and export come in task 1.7. */
export function ChangeLog() {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<ChangeLogEntry[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback((before: number | null) => {
    setBusy(true);
    api<Page>(`/audit${before ? `?before=${before}` : ''}`)
      .then(
        (page) => {
          setEntries((current) => [...(before ? (current ?? []) : []), ...page.entries]);
          setNext(page.next);
        },
        (e: unknown) => setError(e),
      )
      .finally(() => setBusy(false));
  }, []);
  useEffect(() => load(null), [load]);

  return (
    <>
      <p className="eyebrow">{t('changes.eyebrow')}</p>
      <h1>{t('changes.title')}</h1>
      <p className="lede">{t('changes.lede')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {!entries && error === null && <p className="muted">{t('app.loading')}</p>}
      {entries?.length === 0 && (
        <section className="card empty">
          <p>{t('changes.empty')}</p>
        </section>
      )}
      {entries && entries.length > 0 && (
        <ol className="log">
          {entries.map((entry) => (
            <LogLine key={entry.id} entry={entry} />
          ))}
        </ol>
      )}
      {next !== null && (
        <button type="button" className="ghost" disabled={busy} onClick={() => load(next)}>
          {busy ? t('app.loading') : t('changes.more')}
        </button>
      )}
    </>
  );
}

function LogLine({ entry }: { entry: ChangeLogEntry }) {
  const { t } = useTranslation();
  const section = sectionByType(entry.entity_type);
  // An app visual is named by its slot ("Tour Guides cover").
  const title =
    entry.entity_type === 'app_visuals' && entry.title
      ? t(`visuals.slots.${entry.title.replace('.', '_')}`, { defaultValue: entry.title })
      : entry.title;
  // A system summary (the weekly check) is about no single record.
  const item = title ?? (entry.entity_id ? t('changes.removedItem') : null);
  const weekly = entry.action === 'stale.weekly';
  // Choice lists and app visuals have a page of their own rather than one per record.
  const page =
    entry.entity_type === 'options'
      ? '#/options'
      : entry.entity_type === 'app_visuals'
        ? '#/visuals'
        : entry.entity_type === 'provider_updates'
          ? '#/updates'
          : entry.entity_type === 'bookings' && entry.entity_id
            ? `#/bookings/${entry.entity_id}`
            : null;
  const href = !entry.entity_id ? null : section ? `#${recordPath(section, entry.entity_id)}` : title ? page : null;
  // A provider's changes from the app have no dashboard user: the note names the provider. Their replies to reviews
  // and their reports too (D2); the owner's decisions on reviews carry the owner's name (D3).
  const fromProvider =
    entry.action.startsWith('listing.') || entry.action.startsWith('profile.') || entry.action.startsWith('review.');
  const who = entry.user_name ?? (fromProvider ? t('changes.provider') : t('changes.system'));
  return (
    <li className="log-line">
      <span className="log-when muted">{formatDate(entry.at)}</span>
      <span className="log-what">
        <strong>{who}</strong>{' '}
        {weekly
          ? t('changes.weeklyCheck', { count: Number(entry.note ?? 0) })
          : t(`changes.action.${entry.action}`, { defaultValue: entry.action })}{' '}
        <span className="muted">{t(`changes.type.${entry.entity_type}`, { defaultValue: entry.entity_type })}</span>{' '}
        {item !== null && (href ? <a href={href}>{item}</a> : <span>{item}</span>)}
        {entry.fields.length > 0 && (
          <span className="log-detail muted">
            {t('changes.fields', {
              fields: entry.fields.map((f) => t(`field.${f}`, { defaultValue: f })).join(', '),
            })}
          </span>
        )}
        {entry.note && !weekly && <span className="log-detail">{t('changes.note', { note: entry.note })}</span>}
      </span>
    </li>
  );
}
