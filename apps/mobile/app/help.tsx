// Help & contact (Account, 2026-11-08, Q99): write to Petra City, report a problem with the app (the email carries the
// app's version and the phone's system), and the legal texts. The address is the one of "Report an error" (Q59).
// Share and Rate come once the app is in the stores.
import { Stack, useRouter } from 'expo-router';
import { Bug, Mail, ScrollText } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { LEGAL_DOCUMENTS, space } from '@petra-city/shared';
import type { LegalDocument } from '@petra-city/shared';
import { appVersion, reportEmail } from '../src/config';
import { AppText, Notice, Screen, layout } from '../src/ui';
import { Row, RowGroup } from '../src/ui/rows';

/** The phone's system for the report: "Android, API 35" or "iOS 18.1". */
const PHONE =
  Platform.OS === 'android'
    ? `Android, API ${Platform.Version}`
    : Platform.OS === 'ios'
      ? `iOS ${Platform.Version}`
      : Platform.OS;

export default function Help() {
  const { t } = useTranslation();
  const router = useRouter();
  const [noEmailApp, setNoEmailApp] = useState(false);

  function write(subject: string, body?: string) {
    if (!reportEmail) return;
    const query = [`subject=${encodeURIComponent(subject)}`, body ? `body=${encodeURIComponent(body)}` : null]
      .filter(Boolean)
      .join('&');
    setNoEmailApp(false);
    Linking.openURL(`mailto:${reportEmail}?${query}`).catch(() => setNoEmailApp(true));
  }

  const open = (doc: LegalDocument) => router.push({ pathname: '/legal/[doc]', params: { doc } });
  return (
    <Screen>
      <Stack.Screen options={{ title: t('account.help.title') }} />
      <AppText tone="muted" style={layout.gapBelow}>
        {t('account.help.intro')}
      </AppText>
      {noEmailApp && reportEmail && (
        <Notice>
          <AppText>{t('account.help.noEmailApp', { email: reportEmail })}</AppText>
        </Notice>
      )}
      {reportEmail && (
        <RowGroup title={t('account.help.contact')}>
          <Row
            icon={Mail}
            title={t('account.help.email')}
            hint={reportEmail}
            onPress={() => write(t('account.help.emailSubject'))}
          />
          <Row
            icon={Bug}
            title={t('account.help.report')}
            hint={t('account.help.reportHint')}
            onPress={() =>
              write(
                t('account.help.reportSubject'),
                t('account.help.reportBody', { version: appVersion ?? '', phone: PHONE }),
              )
            }
          />
        </RowGroup>
      )}
      <RowGroup title={t('account.legal')} style={styles.section}>
        {LEGAL_DOCUMENTS.map((doc) => (
          <Row key={doc} icon={ScrollText} title={t(`legal.${doc}`)} onPress={() => open(doc)} />
        ))}
      </RowGroup>
      <View style={[styles.section, styles.about]}>
        {appVersion && (
          <AppText variant="small" tone="muted">
            {t('account.about.version', { version: appVersion })}
          </AppText>
        )}
        <AppText variant="small" tone="muted">
          {t('account.about.map', { credits: t('map.credits') })}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space['8'] },
  about: { gap: space['1'] },
});
