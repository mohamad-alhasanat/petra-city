// What happened to the app's content after a publish, an archive or a closure (task 1.7), and why a record was left
// out. Every reason is put into words (Mohamad, 2026-11-04: every refusal says why).
import { useTranslation } from 'react-i18next';
import type { PackExclusion, PackResult } from '@petra-city/shared';
import { SECTIONS } from '../router.ts';
import { Notice } from '../ui.tsx';

/** "Places", "Services"…: a record type as the dashboard names it. */
export function useSectionName() {
  const { t } = useTranslation();
  return (type: string) => {
    const section = SECTIONS.find((s) => s.type === type);
    return section ? t(`sections.${section.slug}.title`) : type;
  };
}

/** The records left out of the app, each with its reasons. */
export function ExclusionList({ excluded }: { excluded: readonly PackExclusion[] }) {
  const { t } = useTranslation();
  const sectionName = useSectionName();
  return (
    <ul className="problems">
      {excluded.map((x) => (
        <li key={`${x.type}:${x.id}`}>
          <strong>
            {x.title || t('list.untitled')} ({sectionName(x.type)}):
          </strong>{' '}
          {x.reasons.map((r, i) => (
            <span key={i}>
              {i > 0 && '; '}
              {t(`pack.rule.${r.rule}`, { defaultValue: r.rule })} <span className="muted">({r.detail})</span>
            </span>
          ))}
        </li>
      ))}
    </ul>
  );
}

/** The result of building the app's content: its new version, or why it could not be built. */
export function PackResultNotice({ result }: { result: PackResult | null | undefined }) {
  const { t } = useTranslation();
  if (!result) return null;
  if (!result.ok) {
    return (
      <Notice kind="error">
        <p>{t('pack.failed')}</p>
        <ul className="problems">
          <li>{result.error}</li>
        </ul>
        <p>{t('pack.failedNext')}</p>
      </Notice>
    );
  }
  return (
    <>
      <Notice kind="success">{t('pack.updated', { version: result.version })}</Notice>
      {result.excluded.length > 0 && (
        <Notice kind="error">
          <p>{t('pack.excludedTitle', { count: result.excluded.length })}</p>
          <ExclusionList excluded={result.excluded} />
        </Notice>
      )}
      {result.missing_media.length > 0 && (
        <Notice kind="error">{t('pack.missingMedia', { count: result.missing_media.length })}</Notice>
      )}
    </>
  );
}
