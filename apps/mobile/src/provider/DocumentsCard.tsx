// Today: licence documents needed (Stage F6, Q173, Q208; canvas board 2, approved 2026-11-20). A business on Tour
// Guides, Transportation or Accommodation with listings live when F6 started has 30 days to get a document checked:
// the card says when its listings leave the app, how many days are left, and that nothing is deleted. With a document
// waiting, it says Petra City is checking it; after the day, that the listings are out of the app until one is checked.
import { useRouter } from 'expo-router';
import { ShieldAlert } from 'lucide-react-native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { documentDaysLeft, space } from '@petra-city/shared';
import type { ProviderApplication, ProviderCategory } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button, Card } from '../ui';
import { PROVIDER_APP_CATEGORY } from './cards';
import { dayWords, summaryOf, useLicenceDocuments } from './documents';

/** The app's page a business's listings are on ("Transportation"). */
export const pageName = (t: TFunction, category: ProviderCategory): string =>
  t(`categories.names.${PROVIDER_APP_CATEGORY[category]}`);

export function DocumentsCard({ provider, live }: { provider: ProviderApplication; live: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  // Read again each time Today opens: Petra City's check may have come.
  const { data } = useLicenceDocuments();
  const summary = data?.summary ?? summaryOf(provider);
  if (!summary.due_at || summary.checked > 0) return null;
  const page = pageName(t, provider.category);
  const days = documentDaysLeft(new Date(summary.due_at), new Date());
  return (
    <Card style={[styles.card, { borderColor: colors.attention }]}>
      <View style={styles.head}>
        <ShieldAlert color={colors.attention} size={22} strokeWidth={2} />
        <AppText variant="title" tone="text" style={styles.grow}>
          {summary.paused ? t('documents.today.pausedTitle', { count: live }) : t('documents.today.title')}
        </AppText>
      </View>
      <AppText style={styles.gap}>
        {summary.paused
          ? t('documents.today.paused', { count: live, page })
          : t('documents.today.text', { count: live, page, date: dayWords(summary.due_at) })}
      </AppText>
      <AppText variant="small" tone="muted" style={styles.gap}>
        {summary.waiting > 0
          ? t('documents.today.checking')
          : summary.paused
            ? t('documents.today.nothingDeleted', { count: live })
            : t('documents.today.days', { count: days, kept: t('documents.today.kept', { count: live }) })}
      </AppText>
      {summary.waiting === 0 && (
        <View style={styles.action}>
          <Button label={t('documents.add')} onPress={() => router.push('/licence-document-add')} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: space['6'], borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  grow: { flex: 1 },
  gap: { marginTop: space['2'] },
  action: { marginTop: space['4'] },
});
