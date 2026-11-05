// Map (task 2.8): the offline district map with its layers (SCOPE.md: landmarks, trails, services, food,
// accommodation, safe points), what was tapped, and "show where I am". Expo Go cannot run MapLibre: it shows a note.
import { useRouter } from 'expo-router';
import { DoorOpen, LocateFixed, X } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { radius, space, touchTargetMin } from '@petra-city/shared';
import type { PackEdge, PackNode } from '@petra-city/shared';
import { useQuery } from '../../src/content/ContentProvider';
import { getRecord, listRecords } from '../../src/content/db';
import { DistrictMap } from '../../src/map';
import type { DistrictMapHandle, LocateResult } from '../../src/map';
import { layerColors } from '../../src/map/colors';
import { MAP_LAYERS, boundsOf, mapLines, mapPoints, positionsOf } from '../../src/map/layers';
import type { MapLayer, MapLine, MapPoint } from '../../src/map/layers';
import { useTheme } from '../../src/theme';
import { AppText, Button, Notice, Screen } from '../../src/ui';
import { RECORD_PATH } from '../../src/ui/lists';

export default function MapTab() {
  return DistrictMap ? <MapScreen /> : <ExpoGoNote />;
}

function ExpoGoNote() {
  const { t } = useTranslation();
  return (
    <Screen eyebrow={t('map.eyebrow')} title={t('tabs.map')}>
      <Notice>
        <AppText>{t('map.needsBuild')}</AppText>
      </Notice>
    </Screen>
  );
}

/** The layer switches: tap to hide or show; the dot or line is the layer's colour on the map. */
function LayerChips({ hidden, onToggle }: { hidden: ReadonlySet<MapLayer>; onToggle: (layer: MapLayer) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const palette = layerColors(colors);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      {MAP_LAYERS.map((layer) => {
        const on = !hidden.has(layer);
        return (
          <Pressable
            key={layer}
            onPress={() => onToggle(layer)}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            style={[styles.chip, { backgroundColor: colors.surface, borderColor: on ? palette[layer] : colors.border }]}
          >
            <View
              style={[
                layer === 'trails' ? styles.line : styles.dot,
                { backgroundColor: palette[layer], opacity: on ? 1 : 0.35 },
              ]}
            />
            <AppText variant="strong" tone={on ? 'text' : 'muted'}>
              {t(`map.layers.${layer}`)}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function MapScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const places = useQuery((db) => listRecords(db, 'places'), []);
  const services = useQuery((db) => listRecords(db, 'amenities'), []);
  const trails = useQuery((db) => listRecords(db, 'trails'), []);
  const closures = useQuery((db) => listRecords(db, 'closures'), []);
  const network = useQuery((db) => getRecord(db, 'network' as never, 'network'), []);
  const map = useRef<DistrictMapHandle>(null);
  const [hidden, setHidden] = useState<ReadonlySet<MapLayer>>(new Set());
  const [selected, setSelected] = useState<MapPoint | MapLine | null>(null);
  const [located, setLocated] = useState<Exclude<LocateResult, 'shown'> | null>(null);

  const loaded = places && services && trails && closures && network !== undefined;
  const hasExits = ((network?.nodes as { type: string }[] | undefined) ?? []).some((n) => n.type === 'exit');
  const all = useMemo(() => {
    const points = mapPoints({
      places: places ?? [],
      services: services ?? [],
      nodes: (network?.nodes as PackNode[] | undefined) ?? [],
    });
    const lines = mapLines({
      trails: trails ?? [],
      edges: (network?.edges as PackEdge[] | undefined) ?? [],
      closedEdges: new Set((closures ?? []).map((c) => String(c.edge_id))),
    });
    return { points, lines, bounds: boundsOf(positionsOf(points, lines)) };
  }, [places, services, trails, closures, network]);
  const shown = useMemo(
    () => ({
      points: { ...all.points, features: all.points.features.filter((f) => !hidden.has(f.properties.layer)) },
      lines: hidden.has('trails') ? { ...all.lines, features: [] } : all.lines,
    }),
    [all, hidden],
  );

  function toggle(layer: MapLayer) {
    const next = new Set(hidden);
    if (next.has(layer)) next.delete(layer);
    else next.add(layer);
    setHidden(next);
    if (selected?.layer === layer) setSelected(null);
  }

  async function locate() {
    const result = (await map.current?.locate()) ?? 'unknown';
    setLocated(result === 'shown' ? null : result);
  }

  const open = selected?.kind ? { pathname: RECORD_PATH[selected.kind], params: { id: selected.id } } : null;
  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {loaded && DistrictMap && (
        <DistrictMap
          ref={map}
          points={shown.points}
          lines={shown.lines}
          bounds={all.bounds}
          selected={selected}
          onSelect={(item) => {
            setSelected(item);
            setLocated(null);
          }}
        />
      )}
      <SafeAreaView edges={['top']} style={styles.top} pointerEvents="box-none">
        <LayerChips hidden={hidden} onToggle={toggle} />
        {located && (
          <Pressable onPress={() => setLocated(null)} accessibilityRole="button" style={styles.notice}>
            <Notice kind={located === 'denied' ? 'attention' : 'info'}>
              <AppText tone={located === 'denied' ? 'onAttention' : 'text'}>{t(`map.located.${located}`)}</AppText>
            </Notice>
          </Pressable>
        )}
      </SafeAreaView>
      <View style={styles.bottom} pointerEvents="box-none">
        {hasExits && (
          <Pressable
            onPress={() => router.push({ pathname: '/go', params: { kind: 'exit', id: 'nearest' } })}
            accessibilityRole="button"
            accessibilityLabel={t('map.exit')}
            style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <DoorOpen color={colors.highlight} size={22} strokeWidth={2} />
          </Pressable>
        )}
        <Pressable
          onPress={() => void locate()}
          accessibilityRole="button"
          accessibilityLabel={t('map.showMe')}
          style={[styles.round, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <LocateFixed color={colors.highlight} size={22} strokeWidth={2} />
        </Pressable>
        {selected && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.cardHead}>
              <View style={styles.cardText}>
                <AppText variant="eyebrow" tone="highlight">
                  {t(`map.layers.${selected.layer}`)}
                </AppText>
                <AppText variant="title" tone="text">
                  {selected.title || t(`points.${'type' in selected ? selected.type : 'junction'}`)}
                </AppText>
              </View>
              <Pressable
                onPress={() => setSelected(null)}
                accessibilityRole="button"
                accessibilityLabel={t('map.close')}
                style={styles.close}
              >
                <X color={colors.textMuted} size={22} strokeWidth={2} />
              </Pressable>
            </View>
            {open && <Button label={t('map.open')} onPress={() => router.push(open)} />}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { position: 'absolute', top: 0, start: 0, end: 0 },
  chips: { gap: space['2'], paddingHorizontal: space['4'], paddingVertical: space['2'] },
  chip: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: 1,
  },
  dot: { width: space['3'], height: space['3'], borderRadius: radius.full },
  line: { width: space['4'], height: space['1'], borderRadius: radius.full },
  notice: { paddingHorizontal: space['4'] },
  bottom: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: space['8'],
    paddingHorizontal: space['4'],
    gap: space['3'],
    alignItems: 'flex-end',
  },
  round: {
    width: touchTargetMin + space['1'],
    height: touchTargetMin + space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    alignSelf: 'stretch',
    padding: space['4'],
    gap: space['3'],
    borderRadius: radius['2xl'],
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space['2'] },
  cardText: { flex: 1, gap: space['1'] },
  close: { minWidth: touchTargetMin, minHeight: touchTargetMin, alignItems: 'center', justifyContent: 'center' },
});
