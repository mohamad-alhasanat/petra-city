// My Trip (task 2.1, 2.6): the places, trails and events the visitor saved. The content on this phone and checking for
// updates moved to Account (Mohamad, 2026-11-06).
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useContent, useQuery } from '../../src/content/ContentProvider';
import { listFavourites, setFavourite } from '../../src/content/db';
import { RECORD_PATH } from '../../src/ui/lists';
import { AppText, Button, Card, Screen, layout } from '../../src/ui';
import { Cover } from '../../src/ui/Cover';

export default function Trip() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db, refresh } = useContent();
  const favourites = useQuery((database) => listFavourites(database), []) ?? [];
  return (
    <Screen eyebrow={t('trip.eyebrow')} title={t('tabs.trip')}>
      <Cover slot="cover-my-trip" />
      <View style={layout.gap}>
        <Card>
          <AppText variant="title" tone="text">
            {t('trip.favourites')}
          </AppText>
          {favourites.length === 0 && <AppText tone="muted">{t('trip.noFavourites')}</AppText>}
        </Card>
        {favourites.map((f) =>
          f.title === null ? (
            <Card key={`${f.kind}:${f.id}`}>
              <AppText tone="muted">{t('record.missing')}</AppText>
              <Button
                kind="secondary"
                label={t('trip.unsave')}
                onPress={() => {
                  if (db) void setFavourite(db, f.kind, f.id, false).then(refresh);
                }}
              />
            </Card>
          ) : f.kind in RECORD_PATH ? (
            <Card
              key={`${f.kind}:${f.id}`}
              label={f.title}
              onPress={() =>
                router.push({ pathname: RECORD_PATH[f.kind as keyof typeof RECORD_PATH], params: { id: f.id } })
              }
            >
              <AppText variant="eyebrow" tone="highlight">
                {t(`search.kinds.${f.kind}`)}
              </AppText>
              <AppText variant="strong" tone="text">
                {f.title}
              </AppText>
            </Card>
          ) : null,
        )}
      </View>
    </Screen>
  );
}
