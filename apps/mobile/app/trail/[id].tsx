// A trail (task 2.3), as approved (Q58): the route, facts, closures, points along the way, linked places,
// "Last verified", "Report an error", and Go. Distances only: walking times would be invented (CLAUDE.md).
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { space, walkOf } from '@petra-city/shared';
import type { PackEdge, PackNode, PackRoute } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { en, formatDistance } from '../../src/content/text';
import { AppText, Card, Notice, Screen } from '../../src/ui';
import { GoBar, ReportLink, TextLink, Verified, detailStyles } from '../../src/ui/detail';
import { TrailMap } from '../../src/map';
import { RouteSketch } from '../../src/ui/RouteSketch';
import { FavouriteButton } from '../../src/ui/lists';

export default function Trail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trail = useQuery((db) => getRecord(db, 'trails', id), [id]);
  const network = useQuery((db) => getRecord(db, 'network' as never, 'network'), []);
  const closures = useQuery((db) => listRecords(db, 'closures'), []) ?? [];
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];

  const walk = useMemo(() => {
    if (!trail || !network) return null;
    const route: PackRoute = {
      segments: (trail.segments as PackRoute['segments'] | undefined) ?? [],
      edges: (network.edges as PackEdge[] | undefined) ?? [],
      nodes: (network.nodes as PackNode[] | undefined) ?? [],
    };
    return walkOf(route);
  }, [trail, network]);

  if (trail === undefined) return null;
  if (!trail) {
    return (
      <Screen>
        <AppText>{t('record.missing')}</AppText>
      </Screen>
    );
  }
  const onTrail = new Set(walk?.segments.map((s) => s.edge.id) ?? []);
  const closedHere = closures.filter((c) => onTrail.has(String(c.edge_id)));
  const closed = new Set(closedHere.map((c) => String(c.edge_id)));
  const facts = [
    typeof trail.length_m === 'number' ? formatDistance(trail.length_m) : null,
    typeof trail.ascent_m === 'number' ? `↑ ${Math.round(trail.ascent_m)} m` : null,
    typeof trail.descent_m === 'number' ? `↓ ${Math.round(trail.descent_m)} m` : null,
    typeof trail.steps_count === 'number' ? t('trails.steps', { count: trail.steps_count }) : null,
  ].filter(Boolean);
  const stops = walk?.points.filter((p) => p.node.type !== 'junction') ?? [];
  const links = (trail.places as { place_id: string; role: string }[] | undefined) ?? [];

  return (
    <Screen padded={false} footer={walk && walk.lengthM > 0 ? <GoBar kind="trails" id={id} /> : undefined}>
      <Stack.Screen options={{ title: '', headerRight: () => <FavouriteButton kind="trails" id={id} /> }} />
      <View style={detailStyles.body}>
        {walk && (TrailMap ? <TrailMap walk={walk} closed={closed} /> : <RouteSketch walk={walk} closed={closed} />)}
        <AppText variant="eyebrow" tone="highlight" style={detailStyles.gap}>
          {typeof trail.difficulty === 'string' ? t(`difficulty.${trail.difficulty}`) : t('trail.eyebrow')}
        </AppText>
        <AppText variant="display" tone="text">
          {en(trail.name)}
        </AppText>
        {facts.length > 0 && (
          <AppText variant="strong" tone="text" style={detailStyles.gap}>
            {facts.join(' · ')}
          </AppText>
        )}
        {closedHere.length > 0 && (
          <View style={detailStyles.gap}>
            <Notice kind="attention">
              <AppText variant="strong" tone="onAttention">
                {t('trail.partClosed')}
              </AppText>
              {closedHere.map((c) => (
                <AppText key={c.id} tone="onAttention">
                  {en(c.reason)}
                </AppText>
              ))}
            </Notice>
          </View>
        )}
        {en(trail.summary) !== '' && <AppText style={detailStyles.gap}>{en(trail.summary)}</AppText>}
        {(trail.needs_guide === true || trail.needs_extra_ticket === true) && (
          <AppText variant="strong" style={detailStyles.gap}>
            {[
              trail.needs_guide === true && t('trail.needsGuide'),
              trail.needs_extra_ticket === true && t('trail.needsTicket'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        )}
        {stops.length > 0 && (
          <Card style={detailStyles.gap}>
            <AppText variant="title" tone="highlight">
              {t('trail.alongTheWay')}
            </AppText>
            {stops.map((p, i) => (
              <View key={`${p.node.id}:${i}`} style={styles.stop}>
                <AppText tone="text" style={styles.stopName}>
                  {t(`points.${p.node.type}`)}
                  {en(p.node.name) ? `: ${en(p.node.name)}` : ''}
                </AppText>
                <AppText tone="muted">{formatDistance(p.atM)}</AppText>
              </View>
            ))}
          </Card>
        )}
        {links.length > 0 && (
          <Card style={detailStyles.gap}>
            <AppText variant="title" tone="highlight">
              {t('trail.places')}
            </AppText>
            {links.map((link) => {
              const place = places.find((p) => p.id === link.place_id);
              if (!place) return null;
              return (
                <View key={link.place_id} style={styles.stop}>
                  <TextLink
                    label={en(place.name)}
                    onPress={() => router.push({ pathname: '/place/[id]', params: { id: link.place_id } })}
                  />
                  <AppText tone="muted">{t(`roles.${link.role}`)}</AppText>
                </View>
              );
            })}
          </Card>
        )}
        <Verified record={trail} />
        <ReportLink name={en(trail.name)} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space['3'],
    paddingVertical: space['1'],
  },
  stopName: { flex: 1 },
});
