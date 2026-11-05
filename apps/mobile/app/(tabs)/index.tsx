// Home (task 2.1; the photo of the moment and today's events come with 2.5).
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useQuery } from '../../src/content/ContentProvider';
import { ContentStatus } from '../../src/content/ContentStatus';
import { listRecords } from '../../src/content/db';
import { en, isActive } from '../../src/content/text';
import { AppText, Card, Notice, Screen, layout } from '../../src/ui';

export default function Home() {
  const { t } = useTranslation();
  const router = useRouter();
  const alerts = useQuery((db) => listRecords(db, 'alerts'), []);
  const active = (alerts ?? []).filter((a) => isActive(a));
  const links = [
    { key: 'explore', href: '/explore' },
    { key: 'trails', href: '/trails' },
    { key: 'experiences', href: '/experiences' },
    { key: 'services', href: '/services' },
  ] as const;
  return (
    <Screen eyebrow={t('home.eyebrow')} title={t('home.title')}>
      <ContentStatus />
      {active.map((alert) => (
        <Notice key={alert.id} kind="attention">
          <AppText variant="strong" tone="onAttention">
            {en(alert.title)}
          </AppText>
          <AppText tone="onAttention">{en(alert.message)}</AppText>
        </Notice>
      ))}
      <View style={[layout.section, layout.gap]}>
        {links.map((link) => (
          <Card key={link.key} onPress={() => router.push(link.href)} label={t(`home.links.${link.key}.title`)}>
            <AppText variant="title" tone="text">
              {t(`home.links.${link.key}.title`)}
            </AppText>
            <AppText tone="muted">{t(`home.links.${link.key}.text`)}</AppText>
          </Card>
        ))}
      </View>
    </Screen>
  );
}
