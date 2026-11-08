// The service-provider parts of the Account tab (M1.2, M2; moved here 2026-11-08): the gold "Become a Service Provider
// in Petra" banner, the application's status, and for an approved provider the Provider Mode switch and card.
import { useRouter } from 'expo-router';
import { ChevronRight, Store } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import type { ProviderApplication } from '@petra-city/shared';
import { radius, space } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button, Card, layout } from '../ui';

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

/** Tourist Mode: the banner, or the application's status once sent. */
export function ProviderStatus({ provider }: { provider: ProviderApplication | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const open = () => router.push('/provider-apply');
  if (!provider) return <ProviderBanner onPress={open} />;
  const what = t('account.provider.business', {
    name: provider.business_name,
    category: t(`apply.categories.${provider.category}`),
  });
  if (provider.status === 'approved') {
    return (
      <Card>
        <AppText variant="title" tone="text">
          {t('account.provider.approvedTitle')}
        </AppText>
        <AppText tone="muted">{what}</AppText>
        <AppText>{t('account.provider.approvedText')}</AppText>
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
      {provider.status === 'pending' ? (
        <AppText>{t('account.provider.pending')}</AppText>
      ) : (
        <>
          {provider.review_note && <AppText>{t('apply.reason', { note: provider.review_note })}</AppText>}
          <View style={layout.section}>
            <Button kind="secondary" label={t('account.provider.again')} onPress={open} />
          </View>
        </>
      )}
    </Card>
  );
}

/** The switch at the top of the tab, for an approved provider. */
export function ModeSwitch({ provider, onChange }: { provider: boolean; onChange: (provider: boolean) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Card>
      <View style={layout.row}>
        <View style={styles.grow}>
          <AppText variant="strong" tone="text">
            {provider ? t('account.mode.provider') : t('account.mode.tourist')}
          </AppText>
          <AppText variant="small" tone="muted">
            {provider ? t('account.mode.switchToTourist') : t('account.mode.switchToProvider')}
          </AppText>
        </View>
        <Switch
          value={provider}
          onValueChange={onChange}
          accessibilityLabel={t('account.mode.switchToProvider')}
          trackColor={{ false: colors.border, true: colors.highlightFill }}
          thumbColor={provider ? colors.onHighlightFill : colors.textMuted}
        />
      </View>
    </Card>
  );
}

/** Provider Mode: the approved business and its listings and offers (M2). Bookings and earnings come with step M3. */
export function ProviderModeCard({ provider }: { provider: ProviderApplication }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Card>
      <AppText variant="eyebrow" tone="highlight">
        {t(`apply.categories.${provider.category}`)}
      </AppText>
      <AppText variant="title" tone="text">
        {provider.business_name}
      </AppText>
      <AppText tone="muted">{provider.location}</AppText>
      <View style={layout.section}>
        <Button label={t('account.provider.listings')} onPress={() => router.push('/provider/listings')} />
      </View>
      <AppText tone="muted" style={layout.section}>
        {t('account.provider.next')}
      </AppText>
    </Card>
  );
}

const styles = StyleSheet.create({
  grow: { flex: 1, gap: space['1'] },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3'],
    padding: space['4'],
    borderRadius: radius['2xl'],
  },
});
