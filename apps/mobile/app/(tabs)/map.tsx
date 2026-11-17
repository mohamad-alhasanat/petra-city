// Map (task 2.8; redesigned with Mohamad, 2026-11-06): the offline district map with its category pins. At the bottom,
// six filter pills; tapping a pin shows its preview card in their place. At the top, round buttons: show where I am,
// Layers (trails and safe points, Q71), and the exit. Expo Go cannot run MapLibre: it shows a note.
import { useRouter } from 'expo-router';
import { Check, DoorOpen, Layers, LocateFixed } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { distanceM, radius, space, touchTargetMin } from '@petra-city/shared';
import type { PackEdge, PackNode, Position } from '@petra-city/shared';
import { MAP_FILTERS } from '../../src/content/categories';
import type { MapFilter } from '../../src/content/categories';
import { useQuery } from '../../src/content/ContentProvider';
import { optionLabel, useOptionLabels } from '../../src/content/options';
import { getRecord, listRecords } from '../../src/content/db';
import type { ContentRecord } from '../../src/content/db';
import { en, formatDistance } from '../../src/content/text';
import { DistrictMap, GpsStatus, useLiveFix } from '../../src/map';
import type { DistrictMapHandle, LocateResult } from '../../src/map';
import { MAP_OVERLAYS, boundsOf, mapLines, mapPoints, positionsOf, shownPoints } from '../../src/map/layers';
import type { MapLine, MapOverlay, MapPoint } from '../../src/map/layers';
import { PreviewCard } from '../../src/map/PreviewCard';
import { useTheme } from '../../src/theme';
import { AppText, Notice, Screen } from '../../src/ui';
import { CATEGORY_ICON, pictureOf } from '../../src/ui/categories';
import { RECORD_PATH } from '../../src/ui/lists';

const useFix = useLiveFix ?? (() => null);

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

/** The filter pills: one category at a time; tapping the chosen one again shows everything. */
function FilterPills({ chosen, onChoose }: { chosen: MapFilter | null; onChoose: (filter: MapFilter | null) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
      {MAP_FILTERS.map((filter) => {
        const on = filter === chosen;
        const Icon = CATEGORY_ICON[filter];
        const fg = on ? colors.onHighlightFill : colors.text;
        return (
          <Pressable
            key={filter}
            onPress={() => onChoose(on ? null : filter)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[
              styles.pill,
              on
                ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                : { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Icon color={fg} size={18} strokeWidth={2} />
            <AppText variant="strong" style={{ color: fg }}>
              {t(`categories.names.${filter}`)}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** A round button at the top of the map. */
function RoundButton({
  label,
  onPress,
  on = false,
  children,
}: {
  label: string;
  onPress: () => void;
  on?: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: on }}
      style={[
        styles.round,
        on
          ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {children}
    </Pressable>
  );
}

/** The Layers panel: trails and safe points, each switched on or off. */
function LayersPanel({ shown, onToggle }: { shown: ReadonlySet<MapOverlay>; onToggle: (overlay: MapOverlay) => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={[styles.panel, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <AppText variant="eyebrow" tone="highlight">
        {t('map.layersTitle')}
      </AppText>
      {MAP_OVERLAYS.map((overlay) => {
        const on = shown.has(overlay);
        return (
          <Pressable
            key={overlay}
            onPress={() => onToggle(overlay)}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            style={styles.panelRow}
          >
            <View
              style={[
                styles.box,
                on
                  ? { backgroundColor: colors.highlightFill, borderColor: colors.highlightFill }
                  : { borderColor: colors.textMuted },
              ]}
            >
              {on && <Check color={colors.onHighlightFill} size={16} strokeWidth={2} />}
            </View>
            <AppText variant="strong" tone="text">
              {t(`map.layers.${overlay}`)}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function MapScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const places = useQuery((db) => listRecords(db, 'places'), []);
  const services = useQuery((db) => listRecords(db, 'amenities'), []);
  const activities = useQuery((db) => listRecords(db, 'activities'), []);
  const events = useQuery((db) => listRecords(db, 'events'), []);
  const trails = useQuery((db) => listRecords(db, 'trails'), []);
  const closures = useQuery((db) => listRecords(db, 'closures'), []);
  const safePoints = useQuery((db) => listRecords(db, 'safe_points'), []);
  const network = useQuery((db) => getRecord(db, 'network' as never, 'network'), []);
  const map = useRef<DistrictMapHandle>(null);
  const [filter, setFilter] = useState<MapFilter | null>(null);
  const [overlays, setOverlays] = useState<ReadonlySet<MapOverlay>>(new Set(MAP_OVERLAYS));
  const [layersOpen, setLayersOpen] = useState(false);
  const [selected, setSelected] = useState<MapPoint | MapLine | null>(null);
  const [located, setLocated] = useState<Exclude<LocateResult, 'shown'> | null>(null);
  /** The GPS is on once the visitor asked to be shown (and allowed it): the card can then give distances. */
  const [gpsOn, setGpsOn] = useState(false);
  const fix = useFix(gpsOn);

  const loaded =
    places && services && activities && events && trails && closures && safePoints && network !== undefined;
  const nodes = (network?.nodes as PackNode[] | undefined) ?? [];
  const hasExits = nodes.some((n) => n.type === 'exit');
  const all = useMemo(() => {
    const points = mapPoints({
      places: places ?? [],
      services: services ?? [],
      activities: activities ?? [],
      events: events ?? [],
      nodes: (network?.nodes as PackNode[] | undefined) ?? [],
      trails: trails ?? [],
      edges: (network?.edges as PackEdge[] | undefined) ?? [],
      safePoints: safePoints ?? [],
    });
    const lines = mapLines({
      trails: trails ?? [],
      edges: (network?.edges as PackEdge[] | undefined) ?? [],
      closedEdges: new Set((closures ?? []).map((c) => String(c.edge_id))),
    });
    return { points, lines, bounds: boundsOf(positionsOf(points, lines)) };
  }, [places, services, activities, events, trails, closures, safePoints, network]);
  const shown = useMemo(
    () => ({
      points: shownPoints(all.points, filter, overlays),
      lines: overlays.has('trails') ? all.lines : { ...all.lines, features: [] },
    }),
    [all, filter, overlays],
  );

  function choose(next: MapFilter | null) {
    setFilter(next);
    setSelected(null);
  }

  function toggleOverlay(overlay: MapOverlay) {
    const next = new Set(overlays);
    if (next.has(overlay)) next.delete(overlay);
    else next.add(overlay);
    setOverlays(next);
    if (selected && (selected.kind === 'trails' ? overlay === 'trails' : selected.type === 'safe_high_ground')) {
      setSelected(null);
    }
  }

  async function locate() {
    const result = (await map.current?.locate()) ?? 'unknown';
    if (result !== 'denied') setGpsOn(true);
    setLocated(result === 'shown' ? null : result);
  }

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
            setLayersOpen(false);
          }}
        />
      )}
      <SafeAreaView edges={['top']} style={styles.top} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <View style={styles.buttons} pointerEvents="box-none">
            <RoundButton label={t('map.showMe')} onPress={() => void locate()}>
              <LocateFixed color={colors.highlight} size={22} strokeWidth={2} />
            </RoundButton>
            <RoundButton label={t('map.layersTitle')} onPress={() => setLayersOpen(!layersOpen)} on={layersOpen}>
              <Layers color={layersOpen ? colors.onHighlightFill : colors.highlight} size={22} strokeWidth={2} />
            </RoundButton>
            {hasExits && (
              <RoundButton
                label={t('map.exit')}
                onPress={() => router.push({ pathname: '/go', params: { kind: 'exit', id: 'nearest' } })}
              >
                <DoorOpen color={colors.highlight} size={22} strokeWidth={2} />
              </RoundButton>
            )}
          </View>
          <View style={styles.topEnd} pointerEvents="box-none">
            {GpsStatus && <GpsStatus enabled={gpsOn} />}
            {layersOpen && <LayersPanel shown={overlays} onToggle={toggleOverlay} />}
          </View>
        </View>
        {located && (
          <Pressable onPress={() => setLocated(null)} accessibilityRole="button" style={styles.notice}>
            <Notice kind={located === 'denied' ? 'attention' : 'info'}>
              <AppText tone={located === 'denied' ? 'onAttention' : 'text'}>{t(`map.located.${located}`)}</AppText>
            </Notice>
          </Pressable>
        )}
      </SafeAreaView>
      <View style={styles.bottom} pointerEvents="box-none">
        {selected ? (
          <View style={styles.cardSpot}>
            <SelectedCard
              item={selected}
              records={{ places, services, activities, events, trails, safePoints }}
              nodes={nodes}
              here={fix?.position ?? null}
              onClose={() => setSelected(null)}
            />
          </View>
        ) : (
          <FilterPills chosen={filter} onChoose={choose} />
        )}
      </View>
    </View>
  );
}

/** The preview card of the chosen pin or trail, with what the content on the phone says about it. */
function SelectedCard({
  item,
  records,
  nodes,
  here,
  onClose,
}: {
  item: MapPoint | MapLine;
  records: Record<
    'places' | 'services' | 'activities' | 'events' | 'trails' | 'safePoints',
    ContentRecord[] | undefined
  >;
  nodes: readonly PackNode[];
  here: Position | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const labels = useOptionLabels();
  const placesById = new Map((records.places ?? []).map((p) => [p.id, p]));
  const find = (list: ContentRecord[] | undefined, id: string) => list?.find((r) => r.id === id) ?? null;

  if (item.kind === 'trails') {
    const trail = find(records.trails, item.id);
    const facts = [
      typeof trail?.length_m === 'number' ? formatDistance(trail.length_m) : null,
      typeof trail?.difficulty === 'string' ? t(`difficulty.${trail.difficulty}`) : null,
    ].filter((x): x is string => Boolean(x));
    return (
      <PreviewCard
        title={item.title}
        label={t('trail.eyebrow')}
        picture={null}
        distanceM={null}
        record={trail}
        kind="trails"
        details={facts.length > 0 ? [facts.join(' · ')] : []}
        favourite={{ kind: 'trails', id: item.id }}
        onClose={onClose}
        onOpen={() => router.push({ pathname: RECORD_PATH.trails, params: { id: item.id } })}
      />
    );
  }

  if (item.kind === 'safe_points') {
    // High ground marked on the dashboard's Safe points page (Q139): its name, notes and photo, and Go (Q151 B); no page.
    const safe = find(records.safePoints, item.id);
    const at = (safe?.location ?? null) as Position | null;
    const notes = en(safe?.notes);
    return (
      <PreviewCard
        title={item.title || t('points.safe_high_ground')}
        label={t('points.safe_high_ground')}
        picture={safe ? pictureOf('safe_points', safe, placesById) : null}
        distanceM={here && at ? distanceM(here, at) : null}
        record={null}
        kind="nodes"
        details={notes ? [notes] : []}
        favourite={null}
        onClose={onClose}
        onOpen={null}
        onGo={() => router.push({ pathname: '/go', params: { kind: 'safe_points', id: item.id } })}
      />
    );
  }

  const position = (() => {
    if (!here) return null;
    const node = item.kind === null ? nodes.find((n) => n.id === item.id) : null;
    const record =
      item.kind === 'places'
        ? find(records.places, item.id)
        : item.kind === 'amenities'
          ? find(records.services, item.id)
          : item.kind === 'activities'
            ? find(records.activities, item.id)
            : item.kind === 'events'
              ? find(records.events, item.id)
              : null;
    const at = (node?.location ?? record?.location ?? placesById.get(String(record?.place_id))?.location) as
      Position | null | undefined;
    return at ? distanceM(here, at) : null;
  })();

  if (item.kind === null) {
    // A point of the path network: a trail viewpoint (opens its trail) or safe high ground (no page; Go, Q151 B).
    const node = nodes.find((n) => n.id === item.id) ?? null;
    const trail = item.trailId ? find(records.trails, item.trailId) : null;
    const trailId = item.trailId;
    return (
      <PreviewCard
        title={item.title || t(`points.${item.type}`)}
        label={t(`points.${item.type}`)}
        picture={pictureOf('nodes', node as unknown as ContentRecord, placesById)}
        distanceM={position}
        record={null}
        kind="nodes"
        details={trail ? [t('map.card.onTrail', { name: en(trail.name) })] : []}
        favourite={null}
        onClose={onClose}
        onOpen={trailId ? () => router.push({ pathname: RECORD_PATH.trails, params: { id: trailId } }) : null}
        onGo={
          item.type === 'safe_high_ground'
            ? () => router.push({ pathname: '/go', params: { kind: 'point', id: item.id } })
            : null
        }
      />
    );
  }

  const list =
    item.kind === 'places'
      ? records.places
      : item.kind === 'amenities'
        ? records.services
        : item.kind === 'activities'
          ? records.activities
          : records.events;
  const record = find(list, item.id);
  const label =
    item.kind === 'places'
      ? t(`categories.place.${String(record?.category ?? 'other')}`)
      : item.kind === 'amenities'
        ? t(`amenities.${String(record?.type ?? 'visitor_center')}`)
        : item.kind === 'activities'
          ? // The type's name from the choice lists (Q88), as on the experience's page.
            optionLabel(
              labels,
              'activity_kind',
              record?.kind,
              t(`experiences.kinds.${String(record?.kind)}`, { defaultValue: t('experiences.eyebrow') }),
            )
          : t('event.eyebrow');
  const path = RECORD_PATH[item.kind];
  return (
    <PreviewCard
      title={item.title}
      label={label}
      picture={pictureOf(item.kind, record, placesById)}
      distanceM={position}
      record={record}
      kind={item.kind}
      favourite={{ kind: item.kind, id: item.id }}
      onClose={onClose}
      onOpen={() => router.push({ pathname: path, params: { id: item.id } })}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { position: 'absolute', top: 0, start: 0, end: 0 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space['3'],
    paddingHorizontal: space['4'],
    paddingTop: space['2'],
  },
  buttons: { gap: space['3'] },
  topEnd: { alignItems: 'flex-end', gap: space['3'], flexShrink: 1 },
  round: {
    width: touchTargetMin + space['1'],
    height: touchTargetMin + space['1'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: {
    padding: space['3'],
    gap: space['1'],
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  panelRow: { minHeight: touchTargetMin, flexDirection: 'row', alignItems: 'center', gap: space['3'] },
  box: {
    width: space['6'],
    height: space['6'],
    borderRadius: radius.md,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: { paddingHorizontal: space['4'], marginTop: space['3'] },
  // Above the "© OpenStreetMap contributors" line at the bottom of the map, which must stay visible.
  bottom: { position: 'absolute', start: 0, end: 0, bottom: space['8'] },
  cardSpot: { paddingHorizontal: space['4'] },
  pills: { gap: space['2'], paddingHorizontal: space['4'] },
  pill: {
    minHeight: touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2'],
    paddingHorizontal: space['4'],
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
