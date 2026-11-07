// Terms of Use, Privacy Policy, Provider Agreement (Q79): from the Account tab, the sign-up screen and the provider
// application. They come with the app, so they open offline.
import { Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { LEGAL_DOCUMENTS } from '@petra-city/shared';
import type { LegalDocument } from '@petra-city/shared';
import { AppText, Screen } from '../../src/ui';
import { LegalView } from '../../src/ui/legal';

const isDocument = (value: unknown): value is LegalDocument => LEGAL_DOCUMENTS.includes(value as LegalDocument);

export default function Legal() {
  const { t } = useTranslation();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  if (!isDocument(doc)) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  return (
    <Screen>
      <Stack.Screen options={{ title: t(`legal.${doc}`) }} />
      <LegalView document={doc} />
    </Screen>
  );
}
