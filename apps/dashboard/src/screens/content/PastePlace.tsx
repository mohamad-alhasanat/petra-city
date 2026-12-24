// "Paste a place" (Part 3; Mohamad's point 7, 2026-11-14): a Plus Code, coordinates or a Google Maps link with the
// numbers in it moves the pin. Read in the browser by the shared reader (packages/shared/src/place-paste.ts), without
// the internet; only a spot inside Petra District is used. On a record's Location card and on the Safe points page.
// A driver's meeting and drop-off points (Stage H) take a spot anywhere in Jordan instead.
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { inJordan, readPlace } from '@petra-city/shared';
import type { PlaceProblem, Position } from '@petra-city/shared';

/** Map points are kept to 6 decimals, as the Location card's boxes are. */
const DECIMALS = 6;

export function PastePlace({
  disabled = false,
  jordan = null,
  onPlace,
}: {
  disabled?: boolean;
  /** A point anywhere in Jordan (Stage H), with a short Plus Code read near this spot; else inside the district. */
  jordan?: { readonly near: Position } | null;
  /** The spot read, inside the district (or Jordan). */
  onPlace: (lng: number, lat: number) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<PlaceProblem | null>(null);
  const [moved, setMoved] = useState<{ lng: string; lat: string } | null>(null);

  function read(value: string) {
    if (value.trim() === '') return;
    const reading = readPlace(value, jordan ? { within: inJordan, near: jordan.near } : {});
    if (!reading.ok) {
      setProblem(reading.problem);
      setMoved(null);
      return;
    }
    const [lng, lat] = reading.position;
    setProblem(null);
    setText('');
    setMoved({ lng: lng.toFixed(DECIMALS), lat: lat.toFixed(DECIMALS) });
    onPlace(lng, lat);
  }

  const noteId = `${id}-note`;
  return (
    <div className="field paste-place">
      <label htmlFor={id}>{t('paste.label')}</label>
      <div className="paste-row">
        <input
          id={id}
          type="text"
          value={text}
          disabled={disabled}
          placeholder={t('paste.placeholder')}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={problem ? true : undefined}
          aria-describedby={noteId}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          // Pasting reads it at once; typed text is read with Enter or the button.
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text');
            if (pasted.trim() === '') return;
            e.preventDefault();
            setText(pasted);
            read(pasted);
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            // Enter reads the box; it never sends the record's form.
            e.preventDefault();
            read(text);
          }}
        />
        <button type="button" className="ghost" disabled={disabled || text.trim() === ''} onClick={() => read(text)}>
          {t('paste.move')}
        </button>
      </div>
      {problem ? (
        <p id={noteId} className="field-error" role="alert">
          {t(`paste.problem.${problem === 'outside' && jordan ? 'outsideJordan' : problem}`)}
        </p>
      ) : (
        <p id={noteId} className="hint" aria-live="polite">
          {moved ? t('paste.moved', moved) : t(jordan ? 'paste.hintJordan' : 'paste.hint')}
        </p>
      )}
    </div>
  );
}
