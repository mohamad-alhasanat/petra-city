import { Suspense, lazy, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { PETRA_DISTRICT, containsPosition } from '@petra-city/shared';
import type { Pin } from '../../map/DistrictMap.tsx';
import { MapFallback } from '../../map/MapFallback.tsx';
import { Field, fieldError, useCurrentTheme } from '../../ui.tsx';
import { PastePlace } from './PastePlace.tsx';

/** The map code (MapLibre) loads only when a location is shown, so the rest of the dashboard stays light. */
const DistrictMap = lazy(() => import('../../map/DistrictMap.tsx').then((m) => ({ default: m.DistrictMap })));

/** Map points are kept to 6 decimals (about 10 cm), well within GPS accuracy. */
const DECIMALS = 6;

/**
 * A record's location: click the district map or drag the pin, or paste a Plus Code, coordinates or a map link (Part 3);
 * the numbers stay editable.
 */
export function LocationSection({
  lng,
  lat,
  editable,
  busy,
  error,
  onChange,
}: {
  lng: string;
  lat: string;
  editable: boolean;
  busy: boolean;
  error: unknown;
  onChange: (lng: string, lat: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useCurrentTheme();

  const pin = useMemo<Pin | null>(() => {
    if (lng.trim() === '' || lat.trim() === '') return null;
    const x = Number(lng);
    const y = Number(lat);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { lng: x, lat: y, outside: !containsPosition(PETRA_DISTRICT, [x, y]) };
  }, [lng, lat]);

  const canPick = editable && !busy;

  return (
    <fieldset className="card" disabled={!editable || busy}>
      <legend className="card-title">{t('edit.location')}</legend>
      <p className="hint block">{editable ? t('edit.locationHint') : t('map.viewOnly')}</p>
      <MapFallback>
        <Suspense fallback={<div className="district-map" aria-busy="true" />}>
          <DistrictMap
            theme={theme}
            pin={pin}
            label={t('map.label')}
            onPick={canPick ? (x, y) => onChange(x.toFixed(DECIMALS), y.toFixed(DECIMALS)) : undefined}
          />
        </Suspense>
      </MapFallback>
      {pin?.outside && (
        <p className="field-error map-warning" role="alert">
          {t('map.outside')}
        </p>
      )}
      {editable && <PastePlace onPlace={(x, y) => onChange(x.toFixed(DECIMALS), y.toFixed(DECIMALS))} />}
      <div className="row location-numbers">
        <Field
          id="lng"
          label={t('field.lng')}
          inputMode="decimal"
          value={lng}
          onChange={(e) => onChange(e.target.value, lat)}
          error={fieldError(error, 'lng')}
        />
        <Field
          id="lat"
          label={t('field.lat')}
          inputMode="decimal"
          value={lat}
          onChange={(e) => onChange(lng, e.target.value)}
          error={fieldError(error, 'lat')}
        />
      </div>
      {editable && (lng !== '' || lat !== '') && (
        <button type="button" className="text-button" onClick={() => onChange('', '')}>
          {t('map.clear')}
        </button>
      )}
    </fieldset>
  );
}
