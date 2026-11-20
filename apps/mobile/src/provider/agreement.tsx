// The new Provider Agreement (Stage F6, Q209; canvas board 8): a provider who accepted an earlier version accepts the
// one in force once, before their next send. It opens by itself the first time they open Add a listing, a listing or
// an offer in this run of the app; closing it is fine: Send stays off, with a way back to it, until they accept.
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LEGAL_VERSION, space } from '@petra-city/shared';
import type { ProviderApplication } from '@petra-city/shared';
import { useAccount } from '../account/AccountProvider';
import { AppText } from '../ui';
import { TextLink } from '../ui/detail';

/** Opened by itself once per run of the app; after that, only from the line above Send. */
let openedThisRun = false;

/**
 * Whether this provider accepted an earlier Provider Agreement than the one in force. An older server sends no
 * version: nothing is asked then.
 */
export function agreementOutdated(provider: ProviderApplication | null): boolean {
  if (provider?.status !== 'approved') return false;
  const version = (provider as Partial<ProviderApplication>).agreement_version;
  return version === undefined ? false : version !== LEGAL_VERSION;
}

/** Send stays off until the provider accepts the Provider Agreement in force; the screen opens once by itself. */
export function useAgreementGate() {
  const router = useRouter();
  const { state } = useAccount();
  const provider = state.status === 'signed_in' ? state.view.provider : null;
  const outdated = agreementOutdated(provider);
  useEffect(() => {
    if (!outdated || openedThisRun) return;
    openedThisRun = true;
    router.push('/provider/agreement');
  }, [outdated, router]);
  return { outdated, open: () => router.push('/provider/agreement') };
}

/** The line above Send while the new Provider Agreement waits, with the way to read and accept it. */
export function AgreementLine({ gate }: { gate: ReturnType<typeof useAgreementGate> }) {
  const { t } = useTranslation();
  if (!gate.outdated) return null;
  return (
    <View style={styles.line}>
      <AppText variant="small" tone="muted">
        {t('agreement.sendOff')}
      </AppText>
      <TextLink label={t('agreement.open')} onPress={gate.open} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { gap: space['1'] },
});
