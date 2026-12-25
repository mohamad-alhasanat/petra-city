// Our texts changed (Stage F6, Q209; canvas board 9, approved 2026-11-20): a signed-in visitor who accepted an earlier
// version of the Terms of Use sees once, on this phone, what changed, with both texts one tap away. OK closes it for
// good on this phone. Someone who signed up under these texts never sees it; an older server sends no version: nothing.
import { useRouter } from 'expo-router';
import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { LEGAL_VERSION, space } from '@petra-city/shared';
import type { Account } from '@petra-city/shared';
import { useTheme } from '../theme';
import { AppText, Button } from '../ui';
import { TextLink } from '../ui/detail';
import { Sheet } from '../ui/Sheet';
import { useAccount } from './AccountProvider';

const SEEN_KEY = 'petra_legal_notice_seen';
// What changed in the Terms of Use of 2026-12-25 (Stage H3): rides and shared departures.
const CHANGES = ['rides', 'shared'] as const;

function seenVersion(): string | null {
  try {
    return Storage.getItemSync(SEEN_KEY);
  } catch {
    return null;
  }
}

export function LegalNotice() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const { state } = useAccount();
  const [seen, setSeen] = useState(seenVersion);
  const account = state.status === 'signed_in' ? state.view.account : null;
  const accepted = account ? (account as Partial<Account>).terms_version : undefined;
  const due = accepted !== undefined && accepted !== LEGAL_VERSION && seen !== LEGAL_VERSION;

  function close() {
    try {
      Storage.setItemSync(SEEN_KEY, LEGAL_VERSION);
    } catch {
      // Not saved: it shows again next time, once.
    }
    setSeen(LEGAL_VERSION);
  }

  /** A text opens over the tabs: the notice closes first (it has done its job). */
  function open(doc: 'terms' | 'privacy') {
    close();
    router.push({ pathname: '/legal/[doc]', params: { doc } });
  }

  return (
    <Sheet
      visible={due}
      title={t('legalNotice.title')}
      onClose={close}
      footer={
        <View style={styles.grow}>
          <Button label={t('legalNotice.ok')} onPress={close} />
        </View>
      }
    >
      <View style={styles.list}>
        {CHANGES.map((key) => (
          <View key={key} style={styles.bullet}>
            <View style={[styles.dot, { backgroundColor: colors.highlight }]} />
            <AppText style={styles.grow}>{t(`legalNotice.changes.${key}`)}</AppText>
          </View>
        ))}
      </View>
      <View style={styles.links}>
        <TextLink label={t('legal.terms')} onPress={() => open('terms')} />
        <TextLink label={t('legal.privacy')} onPress={() => open('privacy')} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: space['3'] },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: space['3'] },
  dot: { width: space['2'], height: space['2'], borderRadius: space['1'], marginTop: space['2'] },
  grow: { flex: 1 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: space['6'], marginTop: space['6'], marginBottom: space['4'] },
});
