// Account settings (step M1.3): the name, the password, signing out, and deleting the account (Apple and Google ask
// for deletion inside the app). Deleting asks for the password and then once more.
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, View } from 'react-native';
import { ACCOUNT_PASSWORD_MIN_LENGTH } from '@petra-city/shared';
import { useAccount } from '../src/account/AccountProvider';
import { fieldText, formText } from '../src/account/errors';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Problem, TextField } from '../src/ui/form';

export default function AccountSettings() {
  const { t } = useTranslation();
  const router = useRouter();
  const { state, updateName, changePassword, signOut, deleteAccount } = useAccount();
  const signed = state.status === 'signed_in' ? state.view.account : null;
  const [name, setName] = useState(signed?.name ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState<'name' | 'password' | 'delete' | 'signout' | null>(null);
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

  async function run(part: 'name' | 'password' | 'delete' | 'signout', action: () => Promise<void>, message?: string) {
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
      <AppText tone="muted" style={layout.gapBelow}>
        {t('settings.signedInAs', { email: signed.email })}
      </AppText>
      {done && (
        <Notice>
          <AppText>{done}</AppText>
        </Notice>
      )}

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
          kind="secondary"
          label={t('settings.saveName')}
          onPress={() => void run('name', () => updateName(name.trim()), t('settings.saved'))}
          disabled={busy !== null || name.trim() === '' || name.trim() === signed.name}
        />
      </Card>

      <Card style={layout.section}>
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
          kind="secondary"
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

      <View style={layout.section}>
        <Button
          kind="secondary"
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

      <Card style={layout.section}>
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
          kind="secondary"
          label={t('settings.delete')}
          onPress={confirmDelete}
          disabled={busy !== null || deletePassword === ''}
        />
      </Card>
    </Screen>
  );
}
