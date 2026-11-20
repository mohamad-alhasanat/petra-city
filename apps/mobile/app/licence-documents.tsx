// Licence documents (Stage F6; canvas board 3, approved 2026-11-20): a business's photos of its licence documents, which
// only Petra City sees (Q207). An applicant opens it from Your application, an approved provider from Provider Mode →
// Account, Today and Notifications. Each document says where it stands (checked, waiting, not accepted with what to
// fix) and opens with its photo, Replace and Delete. Up to 10; a PDF is emailed to Petra City, which adds it (Q210).
import { Stack, useRouter } from 'expo-router';
import { FileText, ImageIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { MAX_DOCUMENTS, documentDaysLeft, radius, space } from '@petra-city/shared';
import type { ProviderDocumentView } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { Chip, LoadError, Loading } from '../src/provider/cards';
import { pageName } from '../src/provider/DocumentsCard';
import {
  dayWords,
  documentFor,
  documentStatus,
  documentTitle,
  summaryLine,
  useLicenceDocuments,
} from '../src/provider/documents';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';

const LOOK = { checked: 'gold', waiting: 'line', refused: 'ember' } as const;

function DocumentCard({ doc, onPress }: { doc: ProviderDocumentView; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const Icon = doc.content_type === 'application/pdf' ? FileText : ImageIcon;
  const title = documentTitle(t, doc);
  return (
    <Card onPress={onPress} label={`${title}. ${documentStatus(t, doc)}`}>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: colors.bg }]}>
          <Icon color={colors.highlight} size={22} strokeWidth={2} />
        </View>
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {title}
          </AppText>
          <AppText variant="small" tone="muted">
            {doc.added_by === 'petra_city'
              ? `${documentFor(t, doc)} · ${t('documents.addedByUs')}`
              : documentFor(t, doc)}
          </AppText>
          <View style={styles.chips}>
            <Chip label={documentStatus(t, doc)} look={LOOK[doc.status]} />
          </View>
        </View>
      </View>
      {doc.status === 'refused' && doc.note ? (
        <AppText style={styles.note}>{t('documents.fromPetraCity', { note: doc.note })}</AppText>
      ) : null}
    </Card>
  );
}

export default function LicenceDocuments() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state } = useAccount();
  const { data, error, loading, reload } = useLicenceDocuments();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const full = (data?.documents.length ?? 0) >= MAX_DOCUMENTS;

  if (!provider || provider.status === 'rejected') {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('documents.title') }} />
        <AppText tone="muted">{t('documents.applyFirst')}</AppText>
      </Screen>
    );
  }

  const page = pageName(t, provider.category);
  const summary = data?.summary ?? null;
  const add = () => router.push('/licence-document-add');
  const footer = data ? <Button label={t('documents.add')} onPress={add} disabled={full} /> : undefined;

  return (
    <Screen footer={footer}>
      <Stack.Screen options={{ title: t('documents.title') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {summary?.required === false
          ? t('documents.ledeOptional')
          : provider.status === 'pending'
            ? t('documents.ledeApplicant')
            : t('documents.lede', { page })}
      </AppText>

      {loading && !data && <Loading />}
      {error !== null && <LoadError error={error} onRetry={() => void reload()} />}

      {data && summary && (
        <>
          {summary.due_at && summary.checked === 0 && (
            <Notice kind="attention">
              <AppText tone="onAttention">
                {summary.paused
                  ? t('documents.due.paused', { page })
                  : t('documents.due.text', {
                      page,
                      date: dayWords(summary.due_at),
                      count: documentDaysLeft(new Date(summary.due_at), new Date()),
                    })}
              </AppText>
            </Notice>
          )}
          <View style={[styles.summary, layout.gapBelow]}>
            <AppText variant="eyebrow" tone="highlight">
              {summaryLine(t, summary)}
            </AppText>
          </View>

          {data.documents.length === 0 ? (
            <Card>
              <AppText variant="title" tone="text">
                {t('documents.emptyTitle')}
              </AppText>
              <AppText tone="muted" style={styles.gap}>
                {summary.required ? t('documents.emptyText') : t('documents.emptyOptional')}
              </AppText>
            </Card>
          ) : (
            <View style={layout.gap}>
              {data.documents.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  onPress={() => router.push({ pathname: '/licence-document', params: { id: doc.id } })}
                />
              ))}
            </View>
          )}
          <AppText variant="small" tone="muted" style={styles.section}>
            {full ? t('documents.full') : t('documents.hint')}
          </AppText>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  icon: {
    width: space['10'],
    height: space['10'],
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  grow: { flex: 1, gap: space['1'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], marginTop: space['1'] },
  note: { marginTop: space['3'] },
  summary: { marginTop: space['4'] },
  gap: { marginTop: space['2'] },
  section: { marginTop: space['6'] },
});
