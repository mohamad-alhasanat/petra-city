import { useTranslation } from 'react-i18next';

/** A menu page whose screen is built in a later task of Phase 1. */
export function ComingSoon({ page }: { page: 'storage' | 'guide' }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="eyebrow">{t('soon.eyebrow')}</p>
      <h1>{t(`soon.${page}.title`)}</h1>
      <section className="card">
        <p>{t(`soon.${page}.text`)}</p>
      </section>
    </>
  );
}
