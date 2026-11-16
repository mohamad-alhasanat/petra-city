// SYSTEM → App visuals (Mohamad, 2026-11-07): the photos the app shows for its category covers, its section covers and
// the Account tab's photo of the moment (morning, sunset, night; Q145 A). A photo uploaded here replaces the image built
// into the app at the next content update; "Back to the built-in image" undoes it. Photos are made WebP in the browser
// before upload (CLAUDE.md: the server never processes images). Owner only.
import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BUILT_IN_VISUALS } from '@petra-city/shared';
import type { AppVisualView, PackResult } from '@petra-city/shared';
import { api, post } from '../api.ts';
import { uploadPhoto } from '../media/convert.ts';
import { ErrorNotice } from '../ui.tsx';
import { PackResultNotice } from './PackNotices.tsx';

/** The app's built-in images, from the app's own files (the same approved art the phones carry). */
const BUILT_IN_FILES = import.meta.glob(
  [
    '../../../mobile/assets/images/cover-archaeological-site.webp',
    '../../../mobile/assets/images/cover-experiences-events.webp',
    '../../../mobile/assets/images/cover-nature-viewpoints.webp',
    '../../../mobile/assets/images/cover-services.webp',
    '../../../mobile/assets/images/cover-trails.webp',
    '../../../mobile/assets/images/cover-my-trip.webp',
    '../../../mobile/assets/images/home-morning.webp',
    '../../../mobile/assets/images/home-sunset.webp',
    '../../../mobile/assets/images/home-night.webp',
  ],
  { eager: true, query: '?url', import: 'default' },
) as Record<string, string>;

const builtInUrl = (slot: AppVisualView['slot']): string | null => {
  const name = BUILT_IN_VISUALS[slot];
  return name ? (BUILT_IN_FILES[`../../../mobile/assets/images/${name}.webp`] ?? null) : null;
};

export function AppVisuals() {
  const { t } = useTranslation();
  const [visuals, setVisuals] = useState<AppVisualView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [pack, setPack] = useState<PackResult | null>(null);

  useEffect(() => {
    let active = true;
    api<{ visuals: AppVisualView[] }>('/visuals').then(
      (res) => active && setVisuals(res.visuals),
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  async function change(slot: string, run: () => Promise<{ visuals: AppVisualView[]; pack: PackResult | null }>) {
    setBusy(slot);
    setError(null);
    setPack(null);
    try {
      const res = await run();
      setVisuals(res.visuals);
      setPack(res.pack);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function upload(slot: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await change(slot, async () => {
      const media = await uploadPhoto(file);
      return post(`/visuals/${slot}`, { media_id: media.id });
    });
  }

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{t('nav.groups.settings')}</p>
          <h1>{t('visuals.title')}</h1>
          <p className="lede">{t('visuals.lede')}</p>
        </div>
      </div>
      {error !== null && <ErrorNotice error={error} />}
      <PackResultNotice result={pack} />
      {!visuals && error === null && <p className="muted">{t('app.loading')}</p>}
      {visuals && (
        <ul className="visual-grid">
          {visuals.map((v) => {
            const own = v.media?.url ?? null;
            const builtIn = builtInUrl(v.slot);
            const shown = own ?? builtIn;
            return (
              <li key={v.slot} className="card visual-card">
                {shown ? (
                  <img src={shown} alt="" className="visual-image" loading="lazy" />
                ) : (
                  <div className="visual-image visual-empty">{t('visuals.none')}</div>
                )}
                <div className="visual-body">
                  <h2 className="visual-name">{t(`visuals.slots.${v.slot.replace('.', '_')}`)}</h2>
                  <p className="muted small">
                    {own ? t('visuals.own') : builtIn ? t('visuals.builtIn') : t('visuals.noneYet')}
                  </p>
                  <div className="actions wrap">
                    <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
                      {busy === v.slot ? t('visuals.working') : own ? t('visuals.replace') : t('visuals.upload')}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy !== null}
                        onChange={(e) => void upload(v.slot, e)}
                      />
                    </label>
                    {own && (
                      <ResetButton
                        hasBuiltIn={builtIn !== null}
                        disabled={busy !== null}
                        onReset={() => void change(v.slot, () => post(`/visuals/${v.slot}/reset`, {}))}
                      />
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * Back to the built-in image, or to no image where the app has none built in: asks once more, since the uploaded photo
 * is deleted (Q90).
 */
function ResetButton({
  hasBuiltIn,
  disabled,
  onReset,
}: {
  hasBuiltIn: boolean;
  disabled: boolean;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const words = hasBuiltIn
    ? { button: 'visuals.reset', question: 'visuals.resetQuestion', confirm: 'visuals.resetConfirm' }
    : { button: 'visuals.remove', question: 'visuals.removeQuestion', confirm: 'visuals.removeConfirm' };
  if (!asking) {
    return (
      <button type="button" className="text-button" disabled={disabled} onClick={() => setAsking(true)}>
        {t(words.button)}
      </button>
    );
  }
  return (
    <span className="ask-inline">
      <span>{t(words.question)}</span>
      <button
        type="button"
        className="text-button strong"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onReset();
        }}
      >
        {t(words.confirm)}
      </button>
      <button type="button" className="text-button" onClick={() => setAsking(false)}>
        {t('edit.cancel')}
      </button>
    </span>
  );
}
