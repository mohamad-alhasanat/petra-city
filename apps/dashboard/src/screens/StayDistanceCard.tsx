// Distances on Accommodation (Stage F8; Q228 A, approved with the F8 canvas on 2026-11-25, board 8): the pin a place to
// stay's distance is measured from, picked once by the owner from the places and services in the app with a location
// (the Visitor Centre). Phones work each stay's straight-line distance out themselves, offline, from the content pack.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { PackResult, StayDistanceView } from '@petra-city/shared';
import { api, post } from '../api.ts';
import { ErrorNotice, Notice, SelectField } from '../ui.tsx';
import { PackResultNotice } from './PackNotices.tsx';

const keyOf = (from: StayDistanceView['from']): string => (from ? `${from.type}:${from.id}` : '');

export function StayDistanceCard() {
  const { t } = useTranslation();
  const [view, setView] = useState<StayDistanceView | null>(null);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [pack, setPack] = useState<PackResult | null>(null);

  useEffect(() => {
    let active = true;
    api<StayDistanceView>('/settings/stay-distance').then(
      (found) => {
        if (!active) return;
        setView(found);
        setChosen(keyOf(found.from));
      },
      (e: unknown) => active && setError(e),
    );
    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!view) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    setPack(null);
    const [type, id] = chosen.split(':');
    try {
      const next = await post<StayDistanceView & { pack: PackResult | null }>('/settings/stay-distance', {
        from: chosen === '' ? null : { type, id },
      });
      setView(next);
      setChosen(keyOf(next.from));
      setPack(next.pack);
      setSaved(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="stay-distance-title">
      <h2 className="card-title" id="stay-distance-title">
        {t('stayDistance.title')}
      </h2>
      <p className="hint block">{t('stayDistance.lede')}</p>
      {!view && error === null && <p className="muted">{t('app.loading')}</p>}
      {view && (
        <form className="stay-distance" onSubmit={(e) => void save(e)}>
          <SelectField
            id="stay-distance-from"
            label={t('stayDistance.from')}
            hint={t('stayDistance.fromHint')}
            value={chosen}
            disabled={busy}
            options={[
              { value: '', label: t('stayDistance.none') },
              ...view.choices.map((c) => ({ value: keyOf(c), label: c.name || t('list.untitled') })),
            ]}
            onChange={(e) => {
              setSaved(false);
              setChosen(e.target.value);
            }}
          />
          <button type="submit" className="primary" disabled={busy || chosen === keyOf(view.from)}>
            {busy ? t('edit.saving') : t('edit.save')}
          </button>
        </form>
      )}
      {saved && <Notice kind="success">{t('stayDistance.saved')}</Notice>}
      {error !== null && <ErrorNotice error={error} />}
      <PackResultNotice result={pack} />
    </section>
  );
}
