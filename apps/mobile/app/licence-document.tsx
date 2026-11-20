// One licence document (Stage F6; canvas board 3): its photo, its type, what it is for and where it stands, with
// Replace the photo (it waits to be checked again) and Delete (asked once more; its file goes too, Q90). A PDF Petra
// City added is not shown here: the provider keeps their own copy. Deleting the last checked document does not take
// live listings out (Q211); a new listing then waits until another is checked.
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { radius, space } from '@petra-city/shared';
import type { ProviderDocumentsView } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { formText } from '../src/account/errors';
import { LoadError, Loading } from '../src/provider/cards';
import { documentFor, documentStatus, documentTitle, useLicenceDocuments } from '../src/provider/documents';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Problem } from '../src/ui/form';

/** The photo's box: large enough to read the document. */
const PHOTO_HEIGHT = space['24'] * 4;

export default function LicenceDocument() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { authed, authedSource } = useAccount();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, reload } = useLicenceDocuments();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<unknown>(null);
  const doc = data?.documents.find((d) => d.id === id) ?? null;

  async function remove() {
    if (!doc) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await authed<ProviderDocumentsView>(`/account/provider/documents/${doc.id}/delete`, { method: 'POST', body: {} });
      router.back();
    } catch (e) {
      setDeleteError(e);
    } finally {
      setBusy(false);
    }
  }

  const footer = doc ? (
    <View style={layout.gap}>
      <Button
        kind={doc.status === 'refused' ? 'primary' : 'outline'}
        label={t('documents.replace')}
        onPress={() => router.push({ pathname: '/licence-document-add', params: { replace: doc.id } })}
        disabled={busy}
      />
    </View>
  ) : undefined;

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: doc ? documentTitle(t, doc) : t('documents.title') }} />
      {loading && !data && <Loading />}
      {error !== null && <LoadError error={error} onRetry={() => void reload()} />}
      {data && !doc && <AppText tone="muted">{t('documents.gone')}</AppText>}

      {doc && (
        <>
          {doc.content_type === 'application/pdf' ? (
            <View style={[styles.photo, styles.pdf, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <FileText color={colors.highlight} size={32} strokeWidth={2} />
              <AppText tone="muted">{t('documents.pdf')}</AppText>
            </View>
          ) : (
            <Image
              // Its last change in the address, and never kept on the phone: a new photo shows at once, and a
              // private document leaves no copy behind.
              source={authedSource(
                `/account/provider/documents/${doc.id}/file?v=${encodeURIComponent(doc.updated_at ?? doc.created_at)}`,
              )}
              cachePolicy="none"
              style={[styles.photo, { backgroundColor: colors.surface, borderColor: colors.border }]}
              contentFit="contain"
              accessibilityLabel={documentTitle(t, doc)}
            />
          )}

          <Card style={styles.section}>
            <AppText variant="strong" tone="text">
              {documentTitle(t, doc)}
            </AppText>
            <AppText tone="muted">{documentFor(t, doc)}</AppText>
            <AppText variant="small" tone="muted">
              {doc.added_by === 'petra_city' ? t('documents.addedByUs') : t('documents.addedByYou')}
            </AppText>
            <AppText variant="strong" tone={doc.status === 'checked' ? 'highlight' : 'body'} style={styles.gap}>
              {documentStatus(t, doc)}
            </AppText>
            {doc.status === 'refused' && doc.note ? (
              <AppText style={styles.gap}>{t('documents.fromPetraCity', { note: doc.note })}</AppText>
            ) : null}
          </Card>

          <AppText variant="small" tone="muted" style={styles.section}>
            {doc.status === 'checked' ? t('documents.checkedHint') : t('documents.replaceHint')}
          </AppText>

          <View style={styles.section}>
            {asking ? (
              <Notice kind="attention">
                <AppText tone="onAttention">{t('documents.deleteQuestion')}</AppText>
                <View style={[layout.gap, styles.gap]}>
                  <Button
                    kind="secondary"
                    label={t('documents.deleteConfirm')}
                    onPress={() => void remove()}
                    disabled={busy}
                  />
                  <Button kind="outline" label={t('documents.keep')} onPress={() => setAsking(false)} disabled={busy} />
                </View>
              </Notice>
            ) : (
              <Button kind="outline" label={t('documents.delete')} onPress={() => setAsking(true)} />
            )}
            <Problem text={deleteError ? formText(t, deleteError) : null} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: {
    width: '100%',
    height: PHOTO_HEIGHT,
    borderRadius: radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  pdf: { alignItems: 'center', justifyContent: 'center', gap: space['2'] },
  section: { marginTop: space['6'] },
  gap: { marginTop: space['2'] },
});
