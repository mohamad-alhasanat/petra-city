// On a record's page (task 1.9): when the version in the app was last verified too long ago, say so and what to do.
import { useTranslation } from 'react-i18next';
import { STALE_TYPES, daysSince, isStale, staleLimit } from '@petra-city/shared';
import type { ContentType } from '@petra-city/shared';
import { Notice, formatDay } from '../../ui.tsx';

export function StaleNote({ type, record }: { type: ContentType; record: Readonly<Record<string, unknown>> }) {
  const { t } = useTranslation();
  const published = record.published_data as Record<string, unknown> | null;
  if (!published || record.status === 'archived' || !(STALE_TYPES as readonly string[]).includes(type)) return null;
  const now = new Date();
  const shown = (published.last_verified as string | null) ?? null;
  if (!isStale(type, shown, now)) return null;
  const current = typeof record.last_verified === 'string' ? record.last_verified.slice(0, 10) : null;
  if (current && shown && current > shown) {
    return <Notice kind="success">{t('stale.checkedAgain', { date: formatDay(current) })}</Notice>;
  }
  return (
    <Notice kind="error">
      {shown
        ? t('stale.note', { date: formatDay(shown), days: daysSince(shown, now), limit: staleLimit(type) })
        : t('stale.never')}
    </Notice>
  );
}
