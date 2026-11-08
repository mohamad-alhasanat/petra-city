// The top of the Account tab (redesigned 2026-11-08): the way in for a guest, the signed-in visitor's own card, and a
// quiet placeholder while the phone reads the saved session.
import { useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import type { AccountView } from '@petra-city/shared';
import { PETRA_TIME_ZONE, radius, space } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button, Card, layout } from '../ui';
import { Monogram } from '../ui/rows';
import { useAccount } from './AccountProvider';

/** Not signed in: what an account is for, and the way in. */
export function GuestCard() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Card style={styles.roomy}>
      <AppText variant="title" tone="text">
        {t('account.guest.title')}
      </AppText>
      <AppText tone="muted" style={styles.lede}>
        {t('account.guest.text')}
      </AppText>
      <View style={[layout.gap, styles.actions]}>
        <Button label={t('account.guest.signIn')} onPress={() => router.push('/sign-in')} />
        <Button kind="outline" label={t('account.guest.create')} onPress={() => router.push('/sign-up')} />
      </View>
    </Card>
  );
}

/** "November 2026": the month the account was made, or null if the date cannot be read. */
function memberSince(createdAt: string): string | null {
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: PETRA_TIME_ZONE });
}

/** The signed-in visitor: the monogram, the name, since when, and the way to the account settings. */
export function ProfileCard({ view, offline }: { view: AccountView; offline: boolean }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const since = memberSince(view.account.created_at);
  return (
    <Card onPress={() => router.push('/account-settings')} label={t('account.settingsLink')}>
      <View style={styles.profile}>
        <Monogram name={view.account.name} />
        <View style={styles.grow}>
          <AppText variant="title" tone="text" numberOfLines={2}>
            {view.account.name}
          </AppText>
          {since && (
            <AppText variant="small" tone="muted">
              {t('account.memberSince', { date: since })}
            </AppText>
          )}
          {offline && (
            <AppText variant="small" tone="muted">
              {t('account.offline')}
            </AppText>
          )}
        </View>
        <View style={[styles.edit, { borderColor: colors.border }]}>
          <Pencil color={colors.highlight} size={16} strokeWidth={2} />
          <AppText variant="small" tone="highlight">
            {t('account.edit')}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

/** Signing out from the Account tab itself (both modes); the phone forgets the session even offline. */
export function SignOutButton() {
  const { t } = useTranslation();
  const { signOut } = useAccount();
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.signOut}>
      <Button
        kind="outline"
        label={t('settings.signOut')}
        disabled={busy}
        onPress={() => {
          setBusy(true);
          void signOut().finally(() => setBusy(false));
        }}
      />
    </View>
  );
}

/** While the phone reads the saved session (a moment at launch). */
export function ProfileSkeleton() {
  const { colors } = useTheme();
  return (
    <Card>
      <View style={styles.profile} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.dot, { backgroundColor: colors.bg }]} />
        <View style={styles.grow}>
          <View style={[styles.bar, styles.barWide, { backgroundColor: colors.bg }]} />
          <View style={[styles.bar, { backgroundColor: colors.bg }]} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  roomy: { padding: space['5'] },
  lede: { marginTop: space['2'] },
  actions: { marginTop: space['5'] },
  profile: { flexDirection: 'row', alignItems: 'center', gap: space['4'] },
  grow: { flex: 1, gap: space['1'] },
  edit: {
    minHeight: space['8'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['1'] + space['1'] / 2,
    paddingHorizontal: space['3'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  signOut: { marginTop: space['8'] },
  dot: { width: space['12'] + space['2'], height: space['12'] + space['2'], borderRadius: radius.full },
  bar: { height: space['3'], width: '40%', borderRadius: radius.full },
  barWide: { width: '70%', height: space['4'] },
});
