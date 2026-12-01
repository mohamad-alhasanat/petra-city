// Account settings (step M1.3; new look 2026-11-08): the name, the email used to sign in, the password, signing out,
// and deleting the account (Apple and Google ask for deletion inside the app). Deleting asks for the password and then
// once more.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, View } from 'react-native';
import { ACCOUNT_PASSWORD_MIN_LENGTH, internationalPhone, space } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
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

  if (!signed) {
    return (
      <Screen>
        <Stack.Screen options={{ title: t('settings.title') }} />
        <AppText>{t('settings.signedOut')}</AppText>
      </Screen>
    );
  }
  const errorOf = (part: string) => (error?.part === part ? error.error : null);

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

  function confirmDelete() {
    Alert.alert(t('settings.deleteConfirmTitle'), t('settings.deleteConfirm'), [
      { text: t('settings.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteYes'),
        style: 'destructive',
        onPress: () =>
          void run('delete', async () => {
            await deleteAccount(deletePassword);
            router.dismissTo('/account');
          }),
      },
    ]);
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
      <Card>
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
          onPress={confirmDelete}
          disabled={busy !== null || deletePassword === ''}
        />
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
  danger: { paddingTop: space['6'], borderTopWidth: StyleSheet.hairlineWidth, gap: space['1'] },
});
