// Account settings (step M1.3; new look 2026-11-08): the name, the email used to sign in, the password, signing out,
// and deleting the account (Apple and Google ask for deletion inside the app). Deleting asks for the password and then
// once more. Google sign-in (M1.4; the canvas, board 5): the linked Google account; an account made with Google has no
// password until it sets one with an emailed code, and is deleted by picking its Google account again (Q273 A).
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';
import { ACCOUNT_PASSWORD_MIN_LENGTH, PETRA_TIME_ZONE, internationalPhone, space } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { pickGoogleAccount } from '../src/account/google';
import { fieldText, formText } from '../src/account/errors';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Problem, TextField } from '../src/ui/form';
import { Monogram } from '../src/ui/rows';

export default function AccountSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { state, updateName, updatePhone, changePassword, signOut, deleteAccount } = useAccount();
  const signed = state.status === 'signed_in' ? state.view.account : null;
  const [name, setName] = useState(signed?.name ?? '');
  const [phone, setPhone] = useState(signed?.phone ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState<'name' | 'phone' | 'password' | 'delete' | 'signout' | null>(null);
  const [error, setError] = useState<{ part: string; error: unknown } | null>(null);
  const [done, setDone] = useState<string | null>(null);

  /** The day Google was linked: "Wed, 2 Dec 2026". */
  const linkedOn = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: PETRA_TIME_ZONE,
    });

  if (!signed) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('settings.title') }} />
        <AppText>{t('settings.signedOut')}</AppText>
      </Screen>
    );
  }
  const errorOf = (part: string) => (error?.part === part ? error.error : null);
  const deleteProblem = (e: unknown) => {
    if (e instanceof Error && ['no_account', 'no_play_services', 'unavailable'].includes(e.message)) {
      const key = { no_account: 'noAccount', no_play_services: 'noPlayServices', unavailable: 'unavailable' }[
        e.message
      ];
      return t(`google.problemsHere.${key}`);
    }
    return formText(t, e);
  };

  async function run(
    part: 'name' | 'phone' | 'password' | 'delete' | 'signout',
    action: () => Promise<void>,
    message?: string,
  ) {
    setBusy(part);
    setError(null);
    setDone(null);
    try {
      await action();
      if (message) setDone(message);
    } catch (e) {
      setError({ part, error: e });
    } finally {
      setBusy(null);
    }
  }

  // An account saved on the phone before M1.4 has no password_set: it has a password.
  const hasPassword = signed.password_set !== false;

  function confirmDelete(proof: { readonly password: string } | { readonly id_token: string }) {
    Alert.alert(t('settings.deleteConfirmTitle'), t('settings.deleteConfirm'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteYes'),
        style: 'destructive',
        onPress: () =>
          void run('delete', async () => {
            await deleteAccount(proof);
            router.dismissTo('/account');
          }),
      },
    ]);
  }

  /** No password: Google's sheet first, then "Delete your account?" as today (Q273 A). */
  function deleteWithGoogle() {
    void run('delete', async () => {
      const pick = await pickGoogleAccount();
      if (pick.kind === 'cancelled') return;
      if (pick.kind === 'problem') throw new Error(pick.problem);
      confirmDelete({ id_token: pick.idToken });
    });
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: t('settings.title') }} />
      <View style={styles.who}>
        <Monogram name={signed.name} size={space['16']} />
        <View style={styles.grow}>
          <AppText variant="title" tone="text" numberOfLines={2}>
            {signed.name}
          </AppText>
          <AppText tone="muted">{signed.email}</AppText>
        </View>
      </View>
      {done && (
        <Notice>
          <AppText>{done}</AppText>
        </Notice>
      )}

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('settings.profile')}
      </AppText>
      <Card>
        <TextField
          label={t('settings.name')}
          value={name}
          onChangeText={setName}
          autoComplete="name"
          textContentType="name"
          error={fieldText(t, errorOf('name'), 'name')}
        />
        <Problem text={formText(t, errorOf('name'), ['name'])} />
        <Button
          kind="outline"
          label={t('settings.saveName')}
          onPress={() => void run('name', () => updateName(name.trim()), t('settings.saved'))}
          disabled={busy !== null || name.trim() === '' || name.trim() === signed.name}
        />
        {/* Their phone for their bookings' contact details (C4, Q266). */}
        <View style={[styles.email, { borderTopColor: colors.border }]}>
          <TextField
            label={t('accountPhone.title')}
            hint={t('accountPhone.hint')}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={32}
            error={fieldText(t, errorOf('phone'), 'phone')}
          />
          <Problem text={formText(t, errorOf('phone'), ['phone'])} />
          <Button
            kind="outline"
            label={t('accountPhone.save')}
            onPress={() =>
              void run(
                'phone',
                async () => {
                  await updatePhone(phone.trim());
                  setPhone(internationalPhone(phone) ?? phone.trim());
                },
                t('accountPhone.saved'),
              )
            }
            disabled={
              busy !== null || phone.trim() === '' || (internationalPhone(phone) ?? phone.trim()) === signed.phone
            }
          />
        </View>
        <View style={[styles.email, { borderTopColor: colors.border }]}>
          <AppText variant="small" tone="muted">
            {t('settings.email')}
          </AppText>
          <AppText tone="text">{signed.email}</AppText>
          <AppText variant="small" tone="muted">
            {t('settings.emailHint')}
          </AppText>
        </View>
      </Card>

      <AppText variant="eyebrow" tone="highlight" style={styles.heading}>
        {t('settings.signInTitle')}
      </AppText>
      {signed.google_linked_at ? (
        <Card>
          <AppText variant="title" tone="text" style={styles.cardTitle}>
            {t('settings.googleTitle')}
          </AppText>
          <AppText tone="text">{signed.email}</AppText>
          <AppText variant="small" tone="muted">
            {t('settings.googleAdded', { date: linkedOn(signed.google_linked_at) })}
          </AppText>
        </Card>
      ) : null}
      {hasPassword ? null : (
        <Card style={signed.google_linked_at ? styles.cardGap : undefined}>
          <AppText variant="title" tone="text" style={styles.cardTitle}>
            {t('settings.passwordNone')}
          </AppText>
          <AppText style={layout.gapBelow}>{t('settings.passwordNoneText')}</AppText>
          <Button
            kind="outline"
            label={t('settings.setPassword')}
            onPress={() => router.push({ pathname: '/forgot-password', params: { email: signed.email, set: '1' } })}
            disabled={busy !== null}
          />
        </Card>
      )}
      {hasPassword ? (
        <Card style={signed.google_linked_at ? styles.cardGap : undefined}>
          <AppText variant="title" tone="text" style={layout.gapBelow}>
            {t('settings.passwordTitle')}
          </AppText>
          <TextField
            label={t('settings.current')}
            value={current}
            onChangeText={setCurrent}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            error={fieldText(t, errorOf('password'), 'current_password')}
          />
          <TextField
            label={t('settings.new')}
            hint={t('signUp.passwordHint', { count: ACCOUNT_PASSWORD_MIN_LENGTH })}
            value={next}
            onChangeText={setNext}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={fieldText(t, errorOf('password'), 'new_password')}
          />
          <Problem text={formText(t, errorOf('password'), ['current_password', 'new_password'])} />
          <Button
            kind="outline"
            label={t('settings.savePassword')}
            onPress={() =>
              void run(
                'password',
                async () => {
                  await changePassword(current, next);
                  setCurrent('');
                  setNext('');
                },
                t('settings.passwordChanged'),
              )
            }
            disabled={busy !== null || current === '' || next === ''}
          />
        </Card>
      ) : null}

      <View style={styles.section}>
        <Button
          kind="outline"
          label={t('settings.signOut')}
          onPress={() =>
            void run('signout', async () => {
              await signOut();
              router.dismissTo('/account');
            })
          }
          disabled={busy !== null}
        />
      </View>

      <View style={[styles.section, styles.danger, { borderTopColor: colors.border }]}>
        <AppText variant="title" tone="text">
          {t('settings.deleteTitle')}
        </AppText>
        <AppText style={layout.gapBelow}>{t('settings.deleteText')}</AppText>
        {hasPassword ? (
          <>
            <TextField
              label={t('settings.deletePassword')}
              value={deletePassword}
              onChangeText={setDeletePassword}
              secureTextEntry
              autoComplete="current-password"
              textContentType="password"
              error={fieldText(t, errorOf('delete'), 'password')}
            />
            <Problem text={formText(t, errorOf('delete'), ['password'])} />
            <Button
              kind="attention"
              label={t('settings.delete')}
              onPress={() => confirmDelete({ password: deletePassword })}
              disabled={busy !== null || deletePassword === ''}
            />
          </>
        ) : (
          <>
            <AppText variant="small" tone="muted" style={layout.gapBelow}>
              {t('settings.deleteWithGoogle')}
            </AppText>
            {deleteProblem(errorOf('delete')) ? (
              <View style={styles.problemGap}>
                <Problem text={deleteProblem(errorOf('delete'))} />
              </View>
            ) : null}
            <Button kind="attention" label={t('settings.delete')} onPress={deleteWithGoogle} disabled={busy !== null} />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: space['4'], marginBottom: space['2'] },
  grow: { flex: 1, gap: space['1'] },
  heading: { marginTop: space['8'], marginBottom: space['3'] },
  email: { marginTop: space['5'], paddingTop: space['4'], borderTopWidth: StyleSheet.hairlineWidth, gap: space['1'] },
  section: { marginTop: space['8'] },
  cardGap: { marginTop: space['4'] },
  cardTitle: { marginBottom: space['2'] },
  problemGap: { marginBottom: space['3'] },
  danger: { paddingTop: space['6'], borderTopWidth: StyleSheet.hairlineWidth, gap: space['1'] },
});
