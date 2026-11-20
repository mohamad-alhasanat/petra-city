// Licence documents in the app (Stage F6; Mohamad, 2026-11-20, Q162, Q173, Q202–Q211; canvas boards 1–5): an
// applicant's and an approved provider's photos of their licence documents, which only Petra City sees (Q207). A photo
// is taken or chosen on the phone, made at most 2048 px on its long side and turned into WebP here (the server never
// processes images, Q210), then sent. A PDF is emailed to Petra City, which adds it in the dashboard.
import { useFocusEffect } from 'expo-router';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { TFunction } from 'i18next';
import { useCallback, useState } from 'react';
import { MAX_IMAGE_EDGE, PETRA_TIME_ZONE, PHONE_DOCUMENT_MAX_BYTES, needsDocuments } from '@petra-city/shared';
import type {
  DocumentsSummary,
  ProviderApplication,
  ProviderDocumentView,
  ProviderDocumentsView,
} from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';

/** A document's numbers when the reply has none (a saved account from before F6, or an older server). */
export function summaryOf(provider: ProviderApplication): DocumentsSummary {
  const sent = (provider as Partial<ProviderApplication>).documents;
  return (
    sent ?? {
      required: needsDocuments(provider.category),
      checked: 0,
      waiting: 0,
      refused: 0,
      due_at: null,
      paused: false,
    }
  );
}

/** "Thursday 3 December", in Petra. */
export const dayWords = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: PETRA_TIME_ZONE,
  });

/** "21 Nov", in Petra. */
export const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: PETRA_TIME_ZONE });

/** A document's name: its type's words, or "Licence document" while Petra City's list is empty. */
export const documentTitle = (t: TFunction, doc: ProviderDocumentView): string =>
  doc.type_label ?? doc.type ?? t('documents.untyped');

/** What a document is for: one of the business's listings, or the whole business (Q203). */
export const documentFor = (t: TFunction, doc: ProviderDocumentView): string =>
  doc.listing_name ? t('documents.forListing', { name: doc.listing_name }) : t('documents.business');

/** Where a document stands, in a few words. */
export function documentStatus(t: TFunction, doc: ProviderDocumentView): string {
  if (doc.status === 'checked') {
    return doc.checked_at
      ? t('documents.status.checkedOn', { date: shortDay(doc.checked_at) })
      : t('documents.status.checked');
  }
  return t(`documents.status.${doc.status}`);
}

/** The line of a business's documents: covered, being checked, or none checked yet. */
export function summaryLine(t: TFunction, summary: DocumentsSummary): string {
  if (summary.checked > 0) return t('documents.summary.covered', { count: summary.checked });
  if (summary.waiting > 0) return t('documents.summary.checking', { count: summary.waiting });
  return summary.required ? t('documents.summary.none') : t('documents.summary.optional');
}

export type PhotoSource = 'camera' | 'library';

/**
 * Takes or picks one photo of a document and makes it ready to send: WebP, at most MAX_IMAGE_EDGE on its long side,
 * under the 2 MB the server takes. Null when cancelled; throws 'camera_denied' when the camera is not allowed.
 */
export async function pickDocumentPhoto(source: PhotoSource): Promise<{ uri: string } | null> {
  if (source === 'camera') {
    const allowed = await ImagePicker.requestCameraPermissionsAsync();
    if (!allowed.granted) throw new Error('camera_denied');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const picked =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return null;
  const long = Math.max(asset.width, asset.height);
  // Every word must stay readable: a high quality first, a lower one only if the photo would be too big.
  for (const compress of [0.85, 0.7, 0.55]) {
    const context = ImageManipulator.manipulate(asset.uri);
    if (long > MAX_IMAGE_EDGE) {
      context.resize(asset.width >= asset.height ? { width: MAX_IMAGE_EDGE } : { height: MAX_IMAGE_EDGE });
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.WEBP, compress });
    const size = (await (await fetch(saved.uri)).blob()).size;
    if (size <= PHONE_DOCUMENT_MAX_BYTES) return { uri: saved.uri };
  }
  throw new Error('photo_too_big');
}

/** The query of a new document: its type (a value of the Document types list) and the listing it names, if any. */
export function documentQuery(type: string | null, listing: string | null): string {
  const query = new URLSearchParams();
  if (type) query.set('type', type);
  if (listing) query.set('listing', listing);
  const text = query.toString();
  return text ? `?${text}` : '';
}

/** Sends a photo made ready on the phone: a new document, or a new photo for one (`replace`). */
export async function sendDocumentPhoto(
  upload: <T>(path: string, data: Blob, contentType: string) => Promise<T>,
  uri: string,
  {
    type = null,
    listing = null,
    replace = null,
  }: { type?: string | null; listing?: string | null; replace?: string | null },
): Promise<ProviderDocumentsView> {
  const blob = await (await fetch(uri)).blob();
  const path = replace
    ? `/account/provider/documents/${replace}/replace`
    : `/account/provider/documents${documentQuery(type, listing)}`;
  return upload<ProviderDocumentsView>(path, blob, 'image/webp');
}

/** The business's documents, read each time a screen that shows them opens (Petra City's decision may have come). */
export function useLicenceDocuments() {
  const { authed } = useAccount();
  const [data, setData] = useState<ProviderDocumentsView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await authed<ProviderDocumentsView>('/account/provider/documents'));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [authed]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, error, loading, reload, setData };
}
