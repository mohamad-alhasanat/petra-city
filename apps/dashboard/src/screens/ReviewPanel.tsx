// The review panel beside MARKETPLACE → Listings to review (A4, Mohamad 2026-11-08): who sent it, what changed against
// the version in the app (the record's published copy, Q55) and the photos before and now, what stops publishing, the
// listing's quality (Q94, the rules the provider sees), and Publish or Send back with a reason the provider sees on
// Today and by email. The full record page stays one link away, for corrections before publishing.
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TOUR_GUIDE_KIND,
  formatJod,
  isListingType,
  kindListOf,
  listingFromRecord,
  listingQuality,
  offerFromRecord,
} from '@petra-city/shared';
import type { TFunction } from 'i18next';
import type {
  ContentAction,
  ContentDetail,
  ListingInput,
  ListingToReview,
  OptionList,
  OptionLists,
  PlaceMediaView,
  ProviderOfferInput,
  QualityTip,
} from '@petra-city/shared';
import { api, post } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { useOptions } from '../options.ts';
import { providerPath, recordPath, sectionByType } from '../router.ts';
import { ErrorNotice, TextAreaField, fieldError, fieldLabel, fieldMessage, formatDate } from '../ui.tsx';

type Values = Record<string, unknown>;

/** One field, as it is in the app and as it was sent now. */
interface Line {
  readonly key: string;
  readonly before: string;
  readonly now: string;
}

/** "Bedouin dinner" for the value bedouin_dinner (the provider chose it from the choice list). */
const words = (value: string) => value.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

/**
 * An option's words from its choice list (Q88), or the value made readable when the list has no such option. A
 * provider's own option waiting for review is marked (Part 4): it is decided in Choice lists.
 */
function optionWords(t: TFunction, lists: OptionLists | null, list: OptionList, value: string): string {
  const option = lists?.[list]?.find((o) => o.value === value);
  if (!option) return words(value);
  return option.waiting ? t('listingsReview.panel.suggested', { label: option.label }) : option.label;
}

/** The choice list of a listing's type: an experience's, or a place's or service's sub-type list (Q88). */
function kindListFor(type: string, record: Values): OptionList | null {
  if (type === 'activities') return 'activity_kind';
  if (type === 'places') return kindListOf('places', record.category as string | null);
  if (type === 'amenities') return kindListOf('amenities', record.type as string | null);
  return null;
}

/** A listing's type in words: its name in the choice lists, or the Tour Guides mark (Q149). */
function kindWords(t: TFunction, lists: OptionLists | null, list: OptionList | null, kind: string): string {
  if (kind === TOUR_GUIDE_KIND) return t('edit.tourGuideKind');
  return list ? optionWords(t, lists, list, kind) : words(kind);
}

function listingLines(
  t: TFunction,
  lists: OptionLists | null,
  listing: ListingInput,
  kindList: OptionList | null,
): Line[] {
  const price =
    listing.price_fils !== null
      ? `${formatJod(listing.price_fils)} JOD${listing.price_unit ? ` · ${t(`options.price_unit.${listing.price_unit}`, { defaultValue: words(listing.price_unit) })}` : ''}`
      : (listing.price_info ?? '');
  const contact = [listing.phone, listing.whatsapp && `WhatsApp ${listing.whatsapp}`, listing.website]
    .filter(Boolean)
    .join(' · ');
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  const several = (list: OptionList, values: readonly string[]) =>
    values.map((v) => optionWords(t, lists, list, v)).join(', ');
  const yesNo = (key: 'wheelchair' | 'stroller') =>
    listing[key] === null
      ? ''
      : `${t(`listingsReview.panel.fields.${key}`)}: ${t(listing[key] ? 'edit.yes' : 'edit.no')}`;
  const whoCanJoin = [yesNo('wheelchair'), yesNo('stroller')].filter(Boolean).join(' · ');
  // How it is booked (C1): when, until when, how many, and who confirms.
  const booking =
    listing.booking_timing === null
      ? ''
      : [
          listing.booking_timing === 'start_times'
            ? `${t('options.booking_timing.start_times')}: ${listing.start_times.join(', ')}`
            : t('options.booking_timing.opening_hours'),
          listing.book_until_hours !== null
            ? t('listingsReview.panel.bookUntil', { count: listing.book_until_hours })
            : null,
          listing.max_guests !== null ? t('listingsReview.panel.maxGuests', { count: listing.max_guests }) : null,
          listing.places !== null ? t('listingsReview.panel.places', { count: listing.places }) : null,
          listing.instant_confirm ? t('listingsReview.panel.instant') : t('listingsReview.panel.providerConfirms'),
        ]
          .filter(Boolean)
          .join(' · ');
  return [
    value('name', listing.name),
    value('description', listing.description),
    // A restaurant's, a place to stay's or a transport's types (Part 5); an experience's one kind.
    listing.kinds !== null
      ? value('kinds', listing.kinds.map((k) => kindWords(t, lists, kindList, k)).join(', '))
      : value('kind', listing.kind ? kindWords(t, lists, kindList, listing.kind) : ''),
    value('price', price),
    value(
      'duration',
      listing.duration_min !== null ? t('listingsReview.panel.minutes', { count: listing.duration_min }) : '',
    ),
    value('hours', listing.hours ? JSON.stringify(listing.hours) : ''),
    value(
      'location',
      listing.lng !== null && listing.lat !== null ? `${listing.lng.toFixed(5)}, ${listing.lat.toFixed(5)}` : '',
    ),
    value('included', several('included_item', listing.included)),
    value('not_included', several('included_item', listing.not_included)),
    value('languages', several('language', listing.languages)),
    value('who_can_join', whoCanJoin),
    value('booking', booking),
    value('meeting_point', listing.meeting_point ?? ''),
    value('contact', contact),
  ];
}

function offerLines(offer: ProviderOfferInput): Line[] {
  const value = (key: string, now: string): Line => ({ key, before: '', now });
  return [
    value('title', offer.title),
    value('details', offer.details ?? ''),
    value('starts_on', offer.starts_on ?? ''),
    value('ends_on', offer.ends_on),
  ];
}

/** The fields of the version sent now, next to the version in the app when there is one. */
function linesOf(t: TFunction, lists: OptionLists | null, type: string, record: Values): Line[] {
  const published = (record.published_data ?? null) as Values | null;
  const read = (r: Values) =>
    isListingType(type)
      ? listingLines(t, lists, listingFromRecord(type, r), kindListFor(type, r))
      : offerLines(offerFromRecord(r));
  const now = read(record);
  if (!published) return now;
  const before = read(published);
  return now.map((line, i) => ({ ...line, before: before[i]?.now ?? '' }));
}

/** How a field shows in the table: hours and a pin as "set", empty as a dash. */
function shown(t: TFunction, key: string, value: string): string {
  if (value === '') return '—';
  if (key === 'hours') return t('listingsReview.panel.hoursSet');
  return value;
}

function tipText(t: TFunction, tip: QualityTip): string {
  return tip.kind === 'photos' || tip.kind === 'characters'
    ? t(`quality.tips.${tip.kind}`, { count: tip.count })
    : t(`quality.tips.${tip.kind}`);
}

export function ReviewPanel({ item, onDone }: { item: ListingToReview; onDone: (message: string) => void }) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<ContentDetail | null>(null);
  const [photos, setPhotos] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState('');
  const listing = isListingType(item.type);

  useEffect(() => {
    let active = true;
    setDetail(null);
    setPhotos(null);
    setLoadError(null);
    setError(null);
    setAsking(false);
    setNote('');
    api<ContentDetail>(`/content/${item.type}/${item.id}`).then(
      (res) => active && setDetail(res),
      (e: unknown) => active && setLoadError(e),
    );
    if (listing) {
      api<PlaceMediaView>(`/${item.type}/${item.id}/media`).then(
        (res) => active && setPhotos(res.gallery.length),
        () => active && setPhotos(null),
      );
    }
    return () => {
      active = false;
    };
  }, [item.type, item.id, listing]);

  async function act(action: ContentAction, event?: FormEvent) {
    event?.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await post(`/content/${item.type}/${item.id}/${action}`, {
        revision: detail.record.revision,
        ...(action === 'send_back' ? { note: note.trim() } : {}),
      });
      marketplaceChanged();
      onDone(t(`listingsReview.panel.done.${action}`, { title: item.title || t('list.untitled') }));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const section = sectionByType(item.type);
  const what = `${listing ? 'listing' : 'offer'}${item.live ? 'Change' : 'New'}`;

  return (
    <section className="card review-panel" aria-labelledby="review-panel-title" aria-live="polite">
      <p className="eyebrow">{t(`listingsReview.panel.kind.${what}`)}</p>
      <h2 id="review-panel-title">{item.title || t('list.untitled')}</h2>
      <p className="muted">
        {t('listingsReview.panel.sentBy', {
          name: item.provider_name,
          category: t(`options.provider_category.${item.provider_category}`),
          date: formatDate(item.sent_at),
        })}
      </p>

      {loadError !== null && <ErrorNotice error={loadError} />}
      {!detail && loadError === null && <p className="muted">{t('app.loading')}</p>}

      {detail && (
        <>
          <Changes item={item} record={detail.record as unknown as Values} photos={photos} />

          <h3>{t('listingsReview.panel.checks')}</h3>
          {detail.problems.length === 0 ? (
            <p className="ok-line">{t('listingsReview.panel.checksOk')}</p>
          ) : (
            <ul className="problems">
              {detail.problems.map((p) => {
                const label = fieldLabel(p.field);
                // Licence documents (Stage F6): checked on the provider's page, which only the owner opens.
                const owner = p.field === 'provider_id' && detail.provider?.contact ? detail.provider : null;
                return (
                  <li key={`${p.field}:${p.message}`}>
                    {label && <strong>{label}: </strong>}
                    {fieldMessage(p.message)}
                    {owner && (
                      <>
                        {' '}
                        <a className="text-button" href={`#${providerPath(owner.id)}`}>
                          {t('documents.openFor', { name: owner.business_name })}
                        </a>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {listing && photos !== null && (
            <Quality item={item} record={detail.record as unknown as Values} photos={photos} />
          )}

          {error !== null && <ErrorNotice error={error} />}
          {asking ? (
            <form className="send-back" onSubmit={(e) => void act('send_back', e)}>
              <TextAreaField
                id="review-note"
                label={t('edit.noteLabelProvider')}
                hint={t('edit.noteHintProvider')}
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                error={fieldError(error, 'note')}
              />
              <div className="actions">
                <button type="submit" className="primary" disabled={busy || note.trim() === ''}>
                  {t('edit.action.send_back')}
                </button>
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(false)}>
                  {t('edit.cancel')}
                </button>
              </div>
            </form>
          ) : (
            <div className="actions wrap review-actions">
              {detail.actions.includes('publish') && (
                <button type="button" className="primary" disabled={busy} onClick={() => void act('publish')}>
                  {t('edit.action.publish')}
                </button>
              )}
              {detail.actions.includes('send_back') && (
                <button type="button" className="ghost" disabled={busy} onClick={() => setAsking(true)}>
                  {t('listingsReview.panel.sendBack')}
                </button>
              )}
              {section && (
                <a className="text-link" href={`#${recordPath(section, item.id)}`}>
                  {t('listingsReview.panel.open')}
                </a>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** What changed (a change to a live listing), or what was sent (a new one); the photos before and now. */
function Changes({ item, record, photos }: { item: ListingToReview; record: Values; photos: number | null }) {
  const { t } = useTranslation();
  const lists = useOptions();
  const lines = linesOf(t, lists, item.type, record);
  const published = (record.published_data ?? null) as Values | null;
  const photosBefore = ((published?.media as { gallery?: unknown[] } | undefined)?.gallery ?? []).length;
  const changed = item.live ? lines.filter((l) => l.before !== l.now) : lines.filter((l) => l.now !== '');
  const unchanged = item.live ? lines.length - changed.length : 0;
  const label = (key: string) => t(`listingsReview.panel.fields.${key}`);
  // On a phone the table stacks, and each value says which version it is.
  const nowLabel = item.live ? t('listingsReview.panel.now') : t('listingsReview.panel.sent');
  return (
    <>
      <h3>{item.live ? t('listingsReview.panel.whatChanged') : t('listingsReview.panel.whatSent')}</h3>
      {changed.length === 0 ? (
        <p className="muted">{t('listingsReview.panel.nothingChanged')}</p>
      ) : (
        <div className="diff-wrap">
          <table className="diff">
            <thead>
              <tr>
                <th scope="col">{t('listingsReview.panel.field')}</th>
                {item.live && <th scope="col">{t('listingsReview.panel.inApp')}</th>}
                <th scope="col">{item.live ? t('listingsReview.panel.now') : t('listingsReview.panel.sent')}</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((line) => (
                <tr key={line.key}>
                  <th scope="row">{label(line.key)}</th>
                  {item.live && (
                    <td className="before" data-label={t('listingsReview.panel.inApp')}>
                      {shown(t, line.key, line.before)}
                    </td>
                  )}
                  <td className="pre-line" data-label={nowLabel}>
                    {line.key === 'hours' && item.live && line.before !== '' && line.now !== ''
                      ? t('listingsReview.panel.hoursChanged')
                      : shown(t, line.key, line.now)}
                  </td>
                </tr>
              ))}
              {isListingType(item.type) && photos !== null && (!item.live || photos !== photosBefore) && (
                <tr>
                  <th scope="row">{t('listingsReview.panel.photos')}</th>
                  {item.live && (
                    <td className="before" data-label={t('listingsReview.panel.inApp')}>
                      {photosBefore}
                    </td>
                  )}
                  <td data-label={nowLabel}>{photos}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {unchanged > 0 && <p className="hint">{t('listingsReview.panel.unchanged', { count: unchanged })}</p>}
    </>
  );
}

/** The listing's quality and what it still needs, with the rules the provider sees in the app. */
function Quality({ item, record, photos }: { item: ListingToReview; record: Values; photos: number }) {
  const { t } = useTranslation();
  if (!isListingType(item.type)) return null;
  const quality = listingQuality(item.provider_category, listingFromRecord(item.type, record), photos);
  return (
    <>
      <h3>{t('listingsReview.panel.quality')}</h3>
      <p>
        <span className={`badge quality-${quality.level}`}>{t(`quality.${quality.level}`)}</span>
        {quality.next && quality.tips.length > 0 && (
          <span className="muted">{t('quality.toNext', { level: t(`quality.${quality.next}`) })}</span>
        )}
      </p>
      {quality.tips.length > 0 && (
        <ul className="tips">
          {quality.tips.map((tip) => (
            <li key={tip.kind}>{tipText(t, tip)}</li>
          ))}
        </ul>
      )}
    </>
  );
}
