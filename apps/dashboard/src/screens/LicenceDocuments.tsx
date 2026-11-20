// A provider's licence documents (Stage F6; Mohamad, 2026-11-20, Q162, Q173, Q202–Q211; canvas boards 6–7): on their
// page, only for the owner (editors never see them). Each document opens here, in a window over the page (a photo with
// zoom and rotate, or a PDF in the browser's viewer); it is checked, un-checked, not accepted with what to fix, or
// deleted (asked once more). A file a provider emailed is uploaded for them, checked at once if chosen (Q210).
// One checked document lets Approve go ahead on Tour Guides, Transportation and Accommodation (Q206), and brings a
// business's listings back if its 30 days ran out (Q173).
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FileTextIcon,
  ImageIcon,
  RotateCwIcon,
  ShieldCheckIcon,
  UploadIcon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from 'lucide-react';
import { DASHBOARD_DOCUMENT_MAX_BYTES, PETRA_TIME_ZONE, documentDaysLeft } from '@petra-city/shared';
import type { AdminDocumentView, DocumentsSummary, ProviderDetail } from '@petra-city/shared';
import { ApiError, post, uploadFile } from '../api.ts';
import { marketplaceChanged } from '../marketplace.ts';
import { choicesOf, useOptions } from '../options.ts';
import { CheckField, ErrorNotice, Notice, SelectField, TextAreaField, fieldError, formatDateOnly } from '../ui.tsx';

/** What the document actions answer: the documents and their numbers. */
interface DocumentsAnswer {
  readonly documents: AdminDocumentView[];
  readonly summary: DocumentsSummary;
}

/** The file types the dashboard uploads (Q210). */
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';

/** "Thursday 3 December", in Petra. */
const dayWords = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PETRA_TIME_ZONE,
  });

/**
 * The 30 days of a business with listings live when F6 started (Q173, Q208): how many days are left and when its
 * listings leave the app, or that they are out of the app until a document is checked.
 */
export function DocumentsDue({ provider }: { provider: ProviderDetail }) {
  const { t } = useTranslation();
  const { documents } = provider;
  if (!documents.due_at || provider.status !== 'approved') return null;
  // The app's page, as the provider's app and emails name it ("Transportation").
  const page = t(`documents.page.${provider.category}`);
  const live = provider.items.listings.filter((l) => l.state === 'live' || l.state === 'change_waiting').length;
  if (documents.paused) {
    return (
      <Notice kind="error">
        <strong>{t('documents.due.pausedTitle', { count: live })}</strong>{' '}
        {t('documents.due.paused', { count: live, page })}
      </Notice>
    );
  }
  const days = documentDaysLeft(new Date(documents.due_at), new Date());
  return (
    <Notice kind="warning">
      <strong>{t('documents.due.title', { count: days })}</strong>{' '}
      {t('documents.due.text', { count: live, page, date: dayWords(documents.due_at) })}{' '}
      {t(documents.waiting > 0 ? 'documents.due.waiting' : 'documents.due.told')}
    </Notice>
  );
}

/** The document, large, over the page: a photo with zoom and rotate, or a PDF in the browser's own viewer. */
function DocumentViewer({
  providerId,
  doc,
  title,
  onClose,
}: {
  providerId: string;
  doc: AdminDocumentView;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    dialog.current?.showModal();
    let made: string | null = null;
    let active = true;
    // Fetched with the dashboard's sign-in and shown from this browser's memory: never a link that could be shared.
    fetch(`/api/providers/${providerId}/documents/${doc.id}/file`, { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        made = URL.createObjectURL(await res.blob());
        if (active) setUrl(made);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [providerId, doc.id]);

  const pdf = doc.content_type === 'application/pdf';
  return (
    <dialog
      ref={dialog}
      className="document-viewer"
      aria-labelledby="document-viewer-title"
      onClose={onClose}
      onCancel={onClose}
    >
      <div className="document-viewer-head">
        <h2 id="document-viewer-title">{title}</h2>
        {!pdf && (
          <div className="document-viewer-tools">
            <button
              type="button"
              className="icon-button"
              aria-label={t('documents.viewer.zoomOut')}
              disabled={zoom <= 0.5}
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            >
              <ZoomOutIcon size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t('documents.viewer.zoomIn')}
              disabled={zoom >= 3}
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            >
              <ZoomInIcon size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={t('documents.viewer.rotate')}
              onClick={() => setTurn((r) => (r + 90) % 360)}
            >
              <RotateCwIcon size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        <button type="button" className="icon-button" aria-label={t('documents.viewer.close')} onClick={onClose}>
          <XIcon size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="document-viewer-body">
        {failed && <Notice kind="error">{t('documents.viewer.failed')}</Notice>}
        {!url && !failed && <p className="muted">{t('app.loading')}</p>}
        {url && pdf && <iframe className="document-pdf" src={url} title={title} />}
        {url && !pdf && (
          <img
            className="document-photo"
            src={url}
            alt={title}
            style={{ transform: `rotate(${turn}deg) scale(${zoom})` }}
          />
        )}
      </div>
      <p className="hint">{t('documents.viewer.private')}</p>
    </dialog>
  );
}

/** Upload a file for them: a PDF they emailed, or a photo (Q210). */
function UploadForm({
  provider,
  onDone,
}: {
  provider: ProviderDetail;
  onDone: (answer: DocumentsAnswer, checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const lists = useOptions();
  const types = choicesOf(lists, 'document_type') ?? [];
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState('');
  const [listing, setListing] = useState('');
  const [checked, setChecked] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const input = useRef<HTMLInputElement>(null);
  const tooBig = file !== null && file.size > DASHBOARD_DOCUMENT_MAX_BYTES;
  const typeMissing = types.length > 0 && type === '';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file || tooBig || typeMissing) return;
    setBusy(true);
    setError(null);
    try {
      const query = new URLSearchParams();
      if (type) query.set('type', type);
      if (listing) query.set('listing', listing);
      if (checked) query.set('checked', '1');
      query.set('name', file.name);
      const answer = await uploadFile<DocumentsAnswer>(
        `/providers/${provider.id}/documents?${query.toString()}`,
        file,
        file.type || 'application/octet-stream',
      );
      onDone(answer, checked);
      setFile(null);
      setType('');
      setListing('');
      if (input.current) input.current.value = '';
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const fileProblem = tooBig
    ? t('documents.upload.tooBig')
    : (fieldError(error, 'file') ??
      (error instanceof ApiError && error.status === 415 ? t('documents.upload.wrongType') : null));
  return (
    <form className="document-upload" onSubmit={(e) => void submit(e)} aria-labelledby="document-upload-title">
      <h3 id="document-upload-title">{t('documents.upload.title')}</h3>
      <p className="hint">{t('documents.upload.hint')}</p>
      <div className="field">
        <label htmlFor="document-file">{t('documents.upload.file')}</label>
        <input
          ref={input}
          id="document-file"
          type="file"
          accept={ACCEPT}
          aria-invalid={fileProblem ? true : undefined}
          aria-describedby={fileProblem ? 'document-file-error' : undefined}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        {fileProblem && (
          <p id="document-file-error" className="field-error">
            {fileProblem}
          </p>
        )}
      </div>
      {types.length > 0 ? (
        <SelectField
          id="document-type"
          label={t('documents.upload.type')}
          value={type}
          onChange={(e) => setType(e.target.value)}
          options={[{ value: '', label: t('documents.upload.choose') }, ...types]}
          error={fieldError(error, 'type')}
        />
      ) : (
        <p className="hint">{t('documents.upload.noTypes')}</p>
      )}
      <SelectField
        id="document-listing"
        label={t('documents.upload.for')}
        value={listing}
        onChange={(e) => setListing(e.target.value)}
        options={[
          { value: '', label: t('documents.business') },
          ...provider.items.listings.map((l) => ({ value: `${l.type}:${l.id}`, label: l.title || t('list.untitled') })),
        ]}
        error={fieldError(error, 'listing')}
      />
      <CheckField id="document-checked" label={t('documents.upload.checked')} checked={checked} onChange={setChecked} />
      {error !== null && !fieldError(error, 'file') && !fieldError(error, 'type') && !fieldError(error, 'listing') && (
        <ErrorNotice error={error} />
      )}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || !file || tooBig || typeMissing}>
          <UploadIcon size={18} aria-hidden="true" />
          {busy ? t('documents.upload.busy') : t('documents.upload.submit')}
        </button>
      </div>
    </form>
  );
}

export function LicenceDocuments({
  provider,
  onChanged,
}: {
  provider: ProviderDetail;
  onChanged: (provider: ProviderDetail) => void;
}) {
  const { t } = useTranslation();
  const lists = useOptions();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refusing, setRefusing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [open, setOpen] = useState<AdminDocumentView | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const documents = provider.licence_documents;
  const summary = provider.documents;

  const titleOf = (doc: AdminDocumentView) =>
    doc.type_label ??
    (doc.type ? (choicesOf(lists, 'document_type')?.find((o) => o.value === doc.type)?.label ?? doc.type) : null) ??
    t('documents.untyped');

  function apply(answer: DocumentsAnswer, message: string | null) {
    onChanged({ ...provider, licence_documents: answer.documents, documents: answer.summary });
    marketplaceChanged();
    setDone(message);
  }

  async function act(doc: AdminDocumentView, action: 'check' | 'uncheck' | 'refuse' | 'delete', event?: FormEvent) {
    event?.preventDefault();
    setBusy(doc.id);
    setError(null);
    setDone(null);
    try {
      const answer = await post<DocumentsAnswer>(
        `/providers/${provider.id}/documents/${doc.id}/${action}`,
        action === 'refuse' ? { note } : {},
      );
      setRefusing(null);
      setDeleting(null);
      setNote('');
      apply(answer, t(`documents.done.${action}`));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  const statusLine = (doc: AdminDocumentView) => {
    if (doc.status === 'checked') {
      return doc.checked_at
        ? t('documents.status.checkedOn', {
            name: doc.checked_by_name ?? t('documents.someone'),
            date: formatDateOnly(doc.checked_at),
          })
        : t('documents.status.checked');
    }
    return t(`documents.status.${doc.status}`);
  };

  return (
    <section className="card documents-card" aria-labelledby="documents-title">
      <div className="section-head">
        <h2 id="documents-title">{t('documents.title')}</h2>
        {summary.required && (
          <span className={summary.checked > 0 ? 'badge status-published' : 'badge status-in_review'}>
            {summary.checked > 0 ? t('documents.covered') : t('documents.notCovered')}
          </span>
        )}
      </div>
      <p className="hint">{t(summary.required ? 'documents.lede' : 'documents.ledeOptional')}</p>
      {done && <Notice kind="success">{done}</Notice>}
      {error !== null && refusing === null && <ErrorNotice error={error} />}

      {documents.length === 0 ? (
        <div className="documents-empty">
          <ShieldCheckIcon size={22} aria-hidden="true" />
          <p className="muted">{t(summary.required ? 'documents.none' : 'documents.noneOptional')}</p>
        </div>
      ) : (
        <ul className="documents">
          {documents.map((doc) => {
            const title = titleOf(doc);
            const forWhat = doc.listing_name
              ? t('documents.forListing', { name: doc.listing_name })
              : t('documents.business');
            const added = t(doc.added_by === 'petra_city' ? 'documents.addedByUs' : 'documents.addedFromApp', {
              date: formatDateOnly(doc.created_at),
            });
            return (
              <li key={doc.id} className={`document document-${doc.status}`}>
                <span className="tile-icon" aria-hidden="true">
                  {doc.content_type === 'application/pdf' ? <FileTextIcon size={20} /> : <ImageIcon size={20} />}
                </span>
                <div className="document-text">
                  <p className="document-title">{title}</p>
                  <p className="document-meta">
                    {forWhat} · {added}
                    {doc.file_name ? ` · ${doc.file_name}` : ''}
                  </p>
                  <p className={`document-status status-${doc.status}`}>{statusLine(doc)}</p>
                  {doc.status === 'refused' && doc.note && (
                    <p className="document-note">{t('documents.reason', { note: doc.note })}</p>
                  )}
                </div>
                <div className="document-actions">
                  <button type="button" className="ghost" onClick={() => setOpen(doc)}>
                    {t('documents.open')}
                  </button>
                  {doc.status === 'checked' ? (
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy !== null}
                      onClick={() => void act(doc, 'uncheck')}
                    >
                      {t('documents.uncheck')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary"
                      disabled={busy !== null}
                      onClick={() => void act(doc, 'check')}
                    >
                      {t('documents.check')}
                    </button>
                  )}
                  {doc.status !== 'refused' && (
                    <button
                      type="button"
                      className="ghost"
                      disabled={busy !== null}
                      aria-expanded={refusing === doc.id}
                      onClick={() => {
                        setRefusing(refusing === doc.id ? null : doc.id);
                        setDeleting(null);
                        setNote('');
                        setError(null);
                      }}
                    >
                      {t('documents.refuse')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ghost"
                    disabled={busy !== null}
                    aria-expanded={deleting === doc.id}
                    onClick={() => {
                      setDeleting(deleting === doc.id ? null : doc.id);
                      setRefusing(null);
                    }}
                  >
                    {t('documents.delete')}
                  </button>
                </div>
                {refusing === doc.id && (
                  <form className="document-refuse" onSubmit={(e) => void act(doc, 'refuse', e)}>
                    <TextAreaField
                      id={`refuse-${doc.id}`}
                      label={t('documents.refuseLabel')}
                      hint={t('documents.refuseHint')}
                      rows={3}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      error={fieldError(error, 'note')}
                    />
                    {error !== null && !fieldError(error, 'note') && <ErrorNotice error={error} />}
                    <div className="actions">
                      <button type="submit" className="primary" disabled={busy !== null || note.trim() === ''}>
                        {t('documents.refuseSend')}
                      </button>
                      <button type="button" className="ghost" onClick={() => setRefusing(null)}>
                        {t('providers.cancel')}
                      </button>
                    </div>
                  </form>
                )}
                {deleting === doc.id && (
                  <div className="document-refuse">
                    <Notice kind="warning">{t('documents.deleteWarning')}</Notice>
                    <div className="actions">
                      <button
                        type="button"
                        className="danger"
                        disabled={busy !== null}
                        onClick={() => void act(doc, 'delete')}
                      >
                        {t('documents.deleteConfirm')}
                      </button>
                      <button type="button" className="ghost" onClick={() => setDeleting(null)}>
                        {t('providers.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <UploadForm
        provider={provider}
        onDone={(answer, checked) =>
          apply(answer, t(checked ? 'documents.done.uploadChecked' : 'documents.done.upload'))
        }
      />

      {open && (
        <DocumentViewer providerId={provider.id} doc={open} title={titleOf(open)} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}
