// A provider's business profile on their page (B3, Mohamad 2026-11-09; Q95; the canvas's provider page, D3): the
// "Hosted by" card as visitors will see it, the cover and the about, what changed against the version in the app, the
// check for phone numbers, links and emails (Q89), and Publish or Send back with a reason the provider sees in the app
// and by email.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { OptionLists, ProfileReview, ProfileVersion, ProviderDetail } from '@petra-city/shared';
import type { TFunction } from 'i18next';
import { ApiError, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { choicesOf, useOptions } from '../options.ts';
import { ErrorNotice, Notice, TextAreaField, fieldError, fieldLabel, fieldMessage } from '../ui.tsx';

/** "English", "English and Arabic", "English, Arabic and French". */
function listWords(t: TFunction, items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')}${t('providers.profile.and')}${items.at(-1)}`;
}

/** The languages in the Languages list's words (Q88). */
function languageWords(lists: OptionLists | null, values: readonly string[]): string[] {
  const choices = choicesOf(lists, 'language') ?? [];
  return values.map((v) => choices.find((c) => c.value === v)?.label ?? v);
}

/** Initials for a name without a logo: "Test Host" → "TH". */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

const photoUrl = (id: string) => `/api/media/${id}/file`;

/** The card on the provider's listings in the app. */
function HostCard({ version, lists }: { version: ProfileVersion; lists: OptionLists | null }) {
  const { t } = useTranslation();
  const languages = languageWords(lists, version.languages);
  return (
    <div className="host-card">
      {version.logo_media_id ? (
        <img className="host-logo" src={photoUrl(version.logo_media_id)} alt={t('providers.profile.logo')} />
      ) : (
        <span className="host-logo host-initials" aria-hidden="true">
          {initials(version.display_name)}
        </span>
      )}
      <span className="host-text">
        <span className="muted">{t('providers.profile.hostedBy')}</span>
        <strong>{version.display_name}</strong>
        {languages.length > 0 && (
          <span className="muted">{t('providers.profile.speaks', { languages: listWords(t, languages) })}</span>
        )}
      </span>
    </div>
  );
}

/** One field of the version in the app and the version sent, as the review compares them. */
function changes(t: TFunction, lists: OptionLists | null, live: ProfileVersion, now: ProfileVersion) {
  const photo = (id: string | null) => (id ? t('providers.profile.photoSet') : t('providers.profile.noPhoto'));
  const rows = [
    { key: 'display_name', before: live.display_name, after: now.display_name },
    { key: 'about', before: live.about, after: now.about },
    {
      key: 'languages',
      before: listWords(t, languageWords(lists, live.languages)),
      after: listWords(t, languageWords(lists, now.languages)),
    },
    {
      key: 'logo',
      before: photo(live.logo_media_id),
      after: photo(now.logo_media_id),
      changed: live.logo_media_id !== now.logo_media_id,
    },
    {
      key: 'cover',
      before: photo(live.cover_media_id),
      after: photo(now.cover_media_id),
      changed: live.cover_media_id !== now.cover_media_id,
    },
  ];
  return rows.filter((r) => ('changed' in r ? r.changed : r.before !== r.after));
}

const LOOK = {
  none: 'draft',
  draft: 'draft',
  sent_back: 'draft',
  waiting: 'in_review',
  change_waiting: 'in_review',
  live: 'published',
} as const;

export function ProfileCard({
  providerId,
  profile,
  onChanged,
}: {
  providerId: string;
  profile: ProfileReview;
  onChanged: (provider: ProviderDetail) => void;
}) {
  const { t } = useTranslation();
  const lists = useOptions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const waiting = profile.state === 'waiting' || profile.state === 'change_waiting';
  const { current, live } = profile;
  const changed = live && waiting ? changes(t, lists, live, current) : [];

  async function decide(action: 'publish' | 'send_back', event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const res = await post<{ provider: ProviderDetail }>(`/providers/${providerId}/profile/${action}`, {
        revision: profile.revision,
        ...(action === 'send_back' ? { note } : {}),
      });
      onChanged(res.provider);
      marketplaceChanged();
      setAsking(false);
      setNote('');
      setDone(t(`providers.profile.done.${action}`));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const conflict = error instanceof ApiError && error.code === 'revision_conflict';
  return (
    <section className="card profile-review" aria-labelledby="profile-title">
      <div className="profile-head">
        <h2 id="profile-title">{t('providers.profile.title')}</h2>
        <span className={`badge status-${LOOK[profile.state]}`}>{t(`providers.profile.state.${profile.state}`)}</span>
      </div>
      <p className="muted">
        {profile.state === 'sent_back' && profile.review_note
          ? t('providers.profile.sentBackNote', { note: profile.review_note })
          : t(`providers.profile.explain.${profile.state}`)}
      </p>

      <HostCard version={current} lists={lists} />
      {current.cover_media_id && (
        <img className="profile-cover" src={photoUrl(current.cover_media_id)} alt={t('providers.profile.cover')} />
      )}
      {current.about && <p className="pre-line profile-about">{current.about}</p>}

      {waiting &&
        (profile.problems.length === 0 ? (
          <p className="ok-line">{t('providers.profile.checksOk')}</p>
        ) : (
          <ul className="problems">
            {profile.problems.map((p) => (
              <li key={`${p.field}:${p.message}`}>
                <strong>{fieldLabel(p.field)}: </strong>
                {fieldMessage(p.message)}
              </li>
            ))}
          </ul>
        ))}

      {changed.length > 0 && (
        <div className="diff-wrap">
          <table className="diff">
            <thead>
              <tr>
                <th scope="col">{t('listingsReview.panel.field')}</th>
                <th scope="col">{t('listingsReview.panel.inApp')}</th>
                <th scope="col">{t('listingsReview.panel.now')}</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{t(`providers.profile.fields.${row.key}`)}</th>
                  <td className="muted" data-label={t('listingsReview.panel.inApp')}>
                    {row.before || '—'}
                  </td>
                  <td data-label={t('listingsReview.panel.now')}>{row.after || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {done && <Notice kind="success">{done}</Notice>}
      {error !== null && (
        <ErrorNotice error={error}>
          {conflict && (
            <button type="button" className="ghost on-notice" onClick={() => window.location.reload()}>
              {t('edit.reload')}
            </button>
          )}
        </ErrorNotice>
      )}

      {waiting && !asking && (
        <div className="actions">
          <button
            type="button"
            className="primary"
            disabled={busy || profile.problems.length > 0}
            onClick={() => void decide('publish')}
          >
            {t('providers.profile.publish')}
          </button>
          <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(true)}>
            {t('providers.profile.sendBack')}
          </button>
        </div>
      )}
      {waiting && asking && (
        <form onSubmit={(e) => void decide('send_back', e)} className="reject-form">
          <TextAreaField
            id="profile-note"
            label={t('providers.profile.reasonLabel')}
            hint={t('providers.profile.reasonHint')}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            error={fieldError(error, 'note')}
          />
          <div className="actions">
            <button type="submit" className="primary" disabled={busy || note.trim() === ''}>
              {t('providers.profile.sendBackConfirm')}
            </button>
            <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>
              {t('providers.cancel')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
