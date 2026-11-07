// A place's photos and audio guide (task 1.6). Photos are converted in this browser before upload; the first photo
// opens the place in the app and must be a real photo (uploads here always are). Each photo needs a description for
// screen readers before the place can be published.
import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { MediaView, PlaceMediaView } from '@petra-city/shared';
import { api, post } from '../../api.ts';
import { MediaError, uploadAudio, uploadPhoto } from '../../media/convert.ts';
import { ErrorNotice, Field, Notice } from '../../ui.tsx';

/** A file size in KB, or in MB from 1 MB. */
const fileSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const AUDIO_ACCEPT = 'audio/mpeg,audio/mp4,audio/aac,audio/ogg,.mp3,.m4a,.aac,.ogg';

export function MediaSection({
  type,
  recordId,
  editable,
  onChanged,
}: {
  /** Places, experiences and services have photos (M2.4); only places have recordings. */
  type: 'places' | 'activities' | 'amenities';
  recordId: string;
  editable: boolean;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const [media, setMedia] = useState<PlaceMediaView | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(() => {
    api<PlaceMediaView>(`/${type}/${recordId}/media`).then(setMedia, setError);
  }, [type, recordId]);
  useEffect(load, [load]);

  const changed = (next: PlaceMediaView) => {
    setMedia(next);
    onChanged();
  };

  async function addFiles(event: ChangeEvent<HTMLInputElement>, kind: 'photo' | 'audio') {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    if (files.length === 0) return;
    setError(null);
    setMessage(null);
    let added = 0;
    try {
      for (const [i, file] of files.entries()) {
        setBusy(t(kind === 'photo' ? 'media.preparing' : 'media.uploadingAudio', { n: i + 1, total: files.length }));
        const uploaded = kind === 'photo' ? await uploadPhoto(file) : await uploadAudio(file);
        const next = await post<PlaceMediaView>(`/${type}/${recordId}/media`, {
          media_id: uploaded.id,
          role: kind === 'photo' ? 'gallery' : 'audio_guide',
        });
        added++;
        changed(next);
      }
      setMessage(t('media.added', { count: added }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function act(work: () => Promise<PlaceMediaView>) {
    setError(null);
    setMessage(null);
    setBusy(t('edit.saving'));
    try {
      changed(await work());
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  const move = (from: number, to: number) => {
    if (!media) return;
    const ids = media.gallery.map((m) => m.id);
    const [item] = ids.splice(from, 1);
    ids.splice(to, 0, item as string);
    void act(() => post(`/${type}/${recordId}/media/order`, { media_ids: ids }));
  };

  return (
    <section className="card" aria-labelledby="media-title">
      <h2 id="media-title" className="card-title">
        {t('media.title')}
      </h2>
      {/* Places, experiences and services each have their own words (a place needs a photo; the others may have none). */}
      <p className="hint block">{t('media.intro', { context: type })}</p>
      {busy && (
        <p className="muted" role="status">
          {busy}
        </p>
      )}
      {message && <Notice kind="success">{message}</Notice>}
      {error !== null &&
        (error instanceof MediaError ? (
          <Notice kind="error">{t(`media.errors.${error.message}`)}</Notice>
        ) : (
          <ErrorNotice error={error} />
        ))}

      <h3>{t('media.photos')}</h3>
      {media && media.gallery.length === 0 && <p className="muted">{t('media.noPhotos', { context: type })}</p>}
      <ol className="gallery">
        {media?.gallery.map((m, i) => (
          <li key={m.id} className="gallery-item">
            <img src={m.url} alt={m.alt} className="gallery-thumb" loading="lazy" />
            <div className="gallery-details">
              {i === 0 && <span className="badge status-published">{t('media.opensPlace', { context: type })}</span>}
              <span className="muted">
                {' '}
                {m.width}×{m.height} · {fileSize(m.bytes)}
              </span>
              <MediaText media={m} editable={editable} onSaved={load} onError={setError} />
              {editable && (
                <div className="actions wrap">
                  <button
                    type="button"
                    className="text-button"
                    disabled={i === 0 || busy !== null}
                    onClick={() => move(i, i - 1)}
                  >
                    {t('media.earlier')}
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    disabled={i === media.gallery.length - 1 || busy !== null}
                    onClick={() => move(i, i + 1)}
                  >
                    {t('media.later')}
                  </button>
                  <RemoveButton
                    type={type}
                    disabled={busy !== null}
                    onRemove={() => void act(() => post(`/${type}/${recordId}/media/${m.id}/remove`, {}))}
                  />
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      {editable && (
        <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
          {t('media.addPhotos')}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy !== null}
            onChange={(e) => void addFiles(e, 'photo')}
          />
        </label>
      )}

      {type === 'places' && (
        <>
          <h3>{t('media.audio')}</h3>
          {media && media.audio.length === 0 && <p className="muted">{t('media.noAudio')}</p>}
          <ul className="gallery">
            {media?.audio.map((m) => (
              <li key={m.id} className="gallery-item audio">
                <audio controls preload="none" src={m.url} aria-label={m.alt || t('media.audio')} />
                <div className="gallery-details">
                  <span className="muted">
                    {Math.round(m.duration_s ?? 0)} s · {fileSize(m.bytes)}
                  </span>
                  <MediaText media={m} editable={editable} onSaved={load} onError={setError} />
                  {editable && (
                    <RemoveButton
                      type={type}
                      disabled={busy !== null}
                      onRemove={() => void act(() => post(`/${type}/${recordId}/media/${m.id}/remove`, {}))}
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
          {editable && (
            <label className={`ghost file-button${busy ? ' disabled' : ''}`}>
              {t('media.addAudio')}
              <input
                type="file"
                accept={AUDIO_ACCEPT}
                disabled={busy !== null}
                onChange={(e) => void addFiles(e, 'audio')}
              />
            </label>
          )}
        </>
      )}
    </section>
  );
}

/** A photo's description and credit, saved on their own. */
function MediaText({
  media,
  editable,
  onSaved,
  onError,
}: {
  media: MediaView;
  editable: boolean;
  onSaved: () => void;
  onError: (e: unknown) => void;
}) {
  const { t } = useTranslation();
  const [alt, setAlt] = useState(media.alt);
  const [credit, setCredit] = useState(media.credit ?? '');
  const [busy, setBusy] = useState(false);
  const dirty = alt !== media.alt || credit !== (media.credit ?? '');

  async function save() {
    setBusy(true);
    try {
      await post(`/media/${media.id}`, {
        revision: media.revision,
        data: {
          alt: alt.trim() ? { en: alt } : null,
          credit: credit.trim() || null,
          source_id: null,
          source_url: null,
          verified_by: null,
          last_verified: null,
          confidence: 'needs_check',
        },
      });
      onSaved();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="media-text">
      <Field
        id={`alt-${media.id}`}
        label={media.kind === 'image' ? t('media.alt') : t('media.audioTitle')}
        hint={media.kind === 'image' ? t('media.altHint') : undefined}
        value={alt}
        readOnly={!editable}
        onChange={(e) => setAlt(e.target.value)}
      />
      <Field
        id={`credit-${media.id}`}
        label={t('media.credit')}
        value={credit}
        readOnly={!editable}
        onChange={(e) => setCredit(e.target.value)}
      />
      {editable && dirty && (
        <button type="button" className="ghost strong" onClick={() => void save()} disabled={busy}>
          {busy ? t('edit.saving') : t('edit.save')}
        </button>
      )}
    </div>
  );
}

/** Remove a photo or recording: asks once more, since a file nothing else uses is deleted permanently (Q90). */
function RemoveButton({ type, disabled, onRemove }: { type: string; disabled: boolean; onRemove: () => void }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="text-button" disabled={disabled} onClick={() => setAsking(true)}>
        {t('media.detach', { context: type })}
      </button>
    );
  }
  return (
    <span className="ask-inline">
      <span>{t('media.removeQuestion')}</span>
      <button
        type="button"
        className="text-button strong"
        disabled={disabled}
        onClick={() => {
          setAsking(false);
          onRemove();
        }}
      >
        {t('media.removeConfirm')}
      </button>
      <button type="button" className="text-button" onClick={() => setAsking(false)}>
        {t('edit.cancel')}
      </button>
    </span>
  );
}
