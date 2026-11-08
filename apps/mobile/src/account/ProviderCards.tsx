// The service-provider parts of the visitor's Account tab (M1.2, M2; moved here 2026-11-08): the gold "Become a
// Service Provider in Petra" banner, the application's status, and for an approved provider the business and the
// switch to Provider Mode, which has its own tabs (Q91).
import { useRouter } from 'expo-router';
import { ChevronRight, Store } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ProviderApplication } from '@petra-city/shared';
import { radius, space } from '@petra-city/shared';
import { BusinessCard } from '../provider/cards';
import { useTheme } from '../theme';
import { AppText, Button, Card, layout } from '../ui';
import { Segmented } from '../ui/choices';
import type { AccountMode } from './storage';

/** The gold banner: a guest signs in first; a signed-in visitor opens the application. */
export function ProviderBanner({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const ink = { color: colors.onHighlightFill };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('account.provider.title')}
      style={({ pressed }) => [styles.banner, { backgroundColor: colors.highlightFill, opacity: pressed ? 0.85 : 1 }]}
    >
      <Store color={colors.onHighlightFill} size={28} strokeWidth={2} />
      <View style={styles.grow}>
        <AppText variant="title" style={ink}>
          {t('account.provider.title')}
        </AppText>
        <AppText variant="small" style={ink}>
          {t('account.provider.text')}
        </AppText>
      </View>
      <ChevronRight color={colors.onHighlightFill} size={22} strokeWidth={2} />
    </Pressable>
  );
}

/** Tourist Mode: the banner, the application's status once sent, or the approved business. */
export function ProviderStatus({ provider }: { provider: ProviderApplication | null }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const open = () => router.push('/provider-apply');
  if (!provider) return <ProviderBanner onPress={open} />;
  if (provider.status === 'approved') {
    return (
      <View style={layout.gap}>
        <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
          {t('account.business.title')}
        </AppText>
        <BusinessCard provider={provider} note={t('account.business.approved')} />
        <AppText variant="small" tone="muted">
          {t('account.mode.providerHint')}
        </AppText>
      </View>
    );
  }
  const what = t('account.provider.business', {
    name: provider.business_name,
    category: t(`apply.categories.${provider.category}`),
  });
  if (provider.status === 'pending') {
    // Waiting: the card opens "Your application" (what happens next, what was sent).
    return (
      <Card onPress={() => router.push('/provider-application')} label={t('apply.statusTitle')}>
        <AppText variant="eyebrow" tone="highlight">
          {t('account.provider.status.pending')}
        </AppText>
        <AppText variant="title" tone="text">
          {what}
        </AppText>
        <AppText>{t('account.provider.pending')}</AppText>
        <View style={[layout.row, styles.more]}>
          <AppText variant="strong" tone="highlight">
            {t('apply.open')}
          </AppText>
          <ChevronRight color={colors.highlight} size={18} strokeWidth={2} />
        </View>
      </Card>
    );
  }
  return (
    <Card>
      <AppText variant="eyebrow" tone="highlight">
        {t(`account.provider.status.${provider.status}`)}
      </AppText>
      <AppText variant="title" tone="text">
        {what}
      </AppText>
      {provider.review_note && <AppText>{t('apply.reason', { note: provider.review_note })}</AppText>}
      <View style={layout.section}>
        <Button kind="secondary" label={t('account.provider.again')} onPress={open} />
      </View>
    </Card>
  );
}

/** Tourist Mode | Provider Mode, for an approved provider: the mode opens its own tabs. */
export function ModeSwitch({ mode, onChange }: { mode: AccountMode; onChange: (mode: AccountMode) => void }) {
  const { t } = useTranslation();
  return (
    <Segmented
      label={t('account.mode.label')}
      items={[
        { key: 'tourist', label: t('account.mode.tourist') },
        { key: 'provider', label: t('account.mode.provider') },
      ]}
      selected={mode}
      onSelect={onChange}
    />
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: space['1'] },
  heading: { marginTop: space['4'] },
  more: { marginTop: space['3'] },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius['2xl'],
  },
});
