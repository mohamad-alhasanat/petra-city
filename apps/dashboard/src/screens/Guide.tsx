// The dashboard user guide (task 1.11; outline in docs/DASHBOARD_GUIDE.md → B), in English, with screenshots of the real
// screens (public/guide/). The texts are in the locale file like every other string.
import { useTranslation } from 'react-i18next';

interface GuideSection {
  readonly id: string;
  readonly title: string;
  readonly owner?: boolean;
  readonly pending?: boolean;
  readonly paragraphs?: readonly string[];
  readonly steps?: readonly string[];
  readonly points?: readonly string[];
  readonly images?: readonly { readonly src: string; readonly alt: string }[];
}

export function Guide() {
  const { t } = useTranslation();
  const sections = t('guide.sections', { returnObjects: true }) as unknown as readonly GuideSection[];
  const show = (id: string) => document.getElementById(`guide-${id}`)?.scrollIntoView({ behavior: 'smooth' });
  return (
    <>
      <p className="eyebrow">{t('guide.eyebrow')}</p>
      <h1>{t('guide.title')}</h1>
      <p className="lede">{t('guide.intro')}</p>
      <nav className="card guide-contents" aria-label={t('guide.contents')}>
        <h2>{t('guide.contents')}</h2>
        <ol>
          {sections.map((s) => (
            <li key={s.id}>
              <button type="button" className="text-button" onClick={() => show(s.id)}>
                {s.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {sections.map((s) => (
        <section key={s.id} id={`guide-${s.id}`} className="card guide-section" aria-labelledby={`guide-${s.id}-title`}>
          <h2 id={`guide-${s.id}-title`}>
            {s.title} {s.owner && <span className="badge">{t('guide.owner')}</span>}
          </h2>
          {s.paragraphs?.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          {s.steps && (
            <ol className="guide-steps">
              {s.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          )}
          {s.points && (
            <ul className="guide-points">
              {s.points.map((point, i) => (
                <li key={i}>{point}</li>
              ))}
            </ul>
          )}
          {s.images?.map((image) => (
            <figure key={image.src} className="guide-figure">
              <img src={`${import.meta.env.BASE_URL}guide/${image.src}.webp`} alt={image.alt} loading="lazy" />
              <figcaption>{image.alt}</figcaption>
            </figure>
          ))}
          {s.pending && <p className="hint">{t('guide.pending')}</p>}
        </section>
      ))}
    </>
  );
}
