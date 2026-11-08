// Legal (Account, 2026-11-08): the Terms of Use, the Privacy Policy and the Provider Agreement (Q79), readable offline.
import { Stack, useRouter } from 'expo-router';
import { ScrollText } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { LEGAL_DOCUMENTS } from '@petra-city/shared';
import { Screen } from '../../src/ui';
import { Row, RowGroup } from '../../src/ui/rows';

export default function Legal() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Screen>
      <Stack.Screen options={{ title: t('account.legal') }} />
      <RowGroup>
        {LEGAL_DOCUMENTS.map((doc) => (
          <Row
            key={doc}
            icon={ScrollText}
            title={t(`legal.${doc}`)}
            onPress={() => router.push({ pathname: '/legal/[doc]', params: { doc } })}
          />
        ))}
      </RowGroup>
    </Screen>
  );
}
