// The places a trail links to (task 1.5b): where it starts, what it passes, where it ends.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TRAIL_PLACE_ROLES } from '@petra-city/shared';
import type { ContentListItem, TrailPlaceLink } from '@petra-city/shared';
import { api, post } from '../../api.ts';
import { Notice, SelectField, StatusBadge, errorMessage } from '../../ui.tsx';

export function TrailPlaces({
  trailId,
  editable,
  onChanged,
}: {
  trailId: string;
  editable: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [links, setLinks] = useState<TrailPlaceLink[] | null>(null);
  const [places, setPlaces] = useState<ContentListItem[]>([]);
  const [placeId, setPlaceId] = useState('');
  const [role, setRole] = useState<string>('along');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    api<{ places: TrailPlaceLink[] }>(`/trails/${trailId}/places`).then((r) => setLinks(r.places), setError);
    api<{ items: ContentListItem[] }>('/content/places').then(
      (r) => setPlaces(r.items.filter((p) => p.status !== 'archived')),
      setError,
    );
  }, [trailId]);
  useEffect(load, [load]);

  async function change(path: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ places: TrailPlaceLink[] }>(path, body);
      setLinks(r.places);
      setPlaceId('');
      onChanged();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const roles = TRAIL_PLACE_ROLES.map((value) => ({ value, label: t(`options.place_role.${value}`) }));
  const linked = new Set((links ?? []).map((l) => l.place_id));
  const available = places.filter((p) => !linked.has(p.id));

  return (
    <section className="card" aria-labelledby="trail-places-title">
      <h2 id="trail-places-title" className="card-title">
        {t('trailPlaces.title')}
      </h2>
      <p className="hint block">{t('trailPlaces.intro')}</p>
      {error !== null && <Notice kind="error">{errorMessage(error)}</Notice>}
      {links && links.length === 0 && <p className="muted">{t('trailPlaces.none')}</p>}
      {links && links.length > 0 && (
        <ul className="people">
          {links.map((link) => (
            <li key={link.place_id}>
              <span>
                <a href={`#/places/${link.place_id}`}>{link.title || t('list.untitled')}</a>{' '}
                <StatusBadge status={link.status} />
              </span>
              <span className="actions">
                <select
                  aria-label={t('trailPlaces.role')}
                  className="inline-select"
                  value={link.role}
                  disabled={!editable || busy}
                  onChange={(e) =>
                    void change(`/trails/${trailId}/places`, { place_id: link.place_id, role: e.target.value })
                  }
                >
                  {roles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {editable && (
                  <button
                    type="button"
                    className="ghost"
                    disabled={busy}
                    onClick={() => void change(`/trails/${trailId}/places/${link.place_id}/remove`, {})}
                  >
                    {t('trailPlaces.unlink')}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <div className="row trail-place-add">
          <SelectField
            id="trail-place"
            label={t('trailPlaces.place')}
            value={placeId}
            onChange={(e) => setPlaceId(e.target.value)}
            options={[
              { value: '', label: available.length > 0 ? t('edit.choose') : t('trailPlaces.noPlaces') },
              ...available.map((p) => ({ value: p.id, label: p.title || t('list.untitled') })),
            ]}
          />
          <SelectField
            id="trail-place-role"
            label={t('trailPlaces.role')}
            value={role}
            onChange={(e) => setRole(e.target.value)}
            options={roles}
          />
          <div className="field">
            <span className="field-spacer" aria-hidden="true">
              &nbsp;
            </span>
            <button
              type="button"
              className="ghost strong"
              disabled={busy || placeId === ''}
              onClick={() => void change(`/trails/${trailId}/places`, { place_id: placeId, role })}
            >
              {t('trailPlaces.link')}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
