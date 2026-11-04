// Records to check again (task 1.9) on Home: every record in the app last verified more than 90 days ago (events:
// 30), most overdue first, with what to do. The list is always fresh; the weekly check is shown for its history.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StaleReport } from '@petra-city/shared';
import { api } from '../api.ts';
import { SECTIONS } from '../router.ts';
import { ErrorNotice, formatDate, formatDay } from '../ui.tsx';
import { useSectionName } from './PackNotices.tsx';

export function StaleCard() {
  const { t } = useTranslation();
  const sectionName = useSectionName();
  const [report, setReport] = useState<StaleReport | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    api<StaleReport>('/stale-records').then(setReport, setError);
  }, []);

  const linkOf = (type: string, id: string) => {
    const section = SECTIONS.find((s) => s.type === type);
    return section ? `#/${section.slug}/${id}` : '#/';
  };

  return (
    <section className="card" aria-labelledby="stale-title">
      <h2 id="stale-title">{t('stale.title')}</h2>
      <p className="hint block">{t('stale.intro')}</p>
      {error !== null && <ErrorNotice error={error} />}
      {!report && error === null && <p className="muted">{t('app.loading')}</p>}
      {report && report.items.length === 0 && <p>{t('stale.none')}</p>}
      {report && report.items.length > 0 && (
        <>
          <p>
            <strong>{t('stale.count', { count: report.items.length })}</strong>
          </p>
          <ul className="stale-list">
            {report.items.map((item) => (
              <li key={`${item.type}:${item.id}`}>
                <a href={linkOf(item.type, item.id)}>{item.title || t('list.untitled')}</a>{' '}
                <span className="muted">({sectionName(item.type)})</span>
                <br />
                <span className="badge stale">{t('stale.badge')}</span>{' '}
                {item.last_verified
                  ? t('stale.lastVerified', {
                      date: formatDay(item.last_verified),
                      days: item.days,
                      limit: item.limit,
                    })
                  : t('stale.never')}
                {item.checked_again && (
                  <>
                    <br />
                    <span className="muted">{t('stale.checkedAgain', { date: formatDay(item.checked_again) })}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="hint">{t('stale.howTo')}</p>
        </>
      )}
      {report && (
        <p className="muted">
          {report.last_weekly
            ? t('stale.lastWeekly', { date: formatDate(report.last_weekly.at), count: report.last_weekly.count })
            : t('stale.noWeekly')}
        </p>
      )}
    </section>
  );
}
