// Map: the offline district map needs the development build (task 2.8); Expo Go cannot run MapLibre.
import { useTranslation } from 'react-i18next';
import { AppText, Notice, Screen } from '../../src/ui';

export default function MapTab() {
  const { t } = useTranslation();
  return (
    <Screen eyebrow={t('map.eyebrow')} title={t('tabs.map')}>
      <Notice>
        <AppText>{t('map.comingWithBuild')}</AppText>
      </Notice>
    </Screen>
  );
}
