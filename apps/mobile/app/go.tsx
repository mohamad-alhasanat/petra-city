// Go (task 3.2): the route from where the visitor is (or a chosen place) to a place, a service or a trail's start,
// offline, on the recorded paths and, where they do not go, OpenStreetMap's paths carried in the app (Mohamad,
// 2026-11-05): those parts are said to be not checked in the field. A place's route ends at whichever path point within
// NEAR_M gives the best whole route, the walk off the paths counted three times (routing.ts → GAP_WEIGHT). Three modes (Q60, Q61); closed segments are never used; directions come from the
// recorded network (turns from the paths' shapes, stairs from recorded counts). Distances only: no walking times.
// Start (task 3.3) follows the route live: the visitor shown on it, the next instruction, a warning off the route with a
// new route from there, and arrival. With kind "exit" it routes to the nearest point marked "Exit" (task 3.4, Q62);
// with kind "point", to one point of the path network (a trail's safe high ground, Q151 B, 2026-11-17); with kind
// "tour_end", to where a tour or a Things To Do listing ends (its own pin, Stage F3, Q184); with kind "venue", to where
// a Things To Do listing takes place when it is not at the meeting point (its own pin, Stage F4, Q189).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ROUTE_MODES,
  START_FOLLOWING,
  directionsOf,
  follow,
  nextInstruction,
  findRouteBetween,
  findRouteFrom,
  graphFromPack,
  joinNetworks,
  nodesNear,
  snapToNetwork,
  space,
  activityAnswersOf,
  walkOf,
} from '@petra-city/shared';
import type { FollowState, Instruction, PackEdge, PackNode, Position, RouteEnd, RouteMode } from '@petra-city/shared';
import { useQuery } from '../src/content/ContentProvider';
import { getRecord, listRecords } from '../src/content/db';
import { osmPaths } from '../src/content/osm-paths';
import type { ContentKind } from '../src/content/db';
import { en, formatDistance } from '../src/content/text';
import { FollowMap, RouteMap, locateOnce, useLiveFix } from '../src/map';
import { useTheme } from '../src/theme';
import { AppText, Button, Card, Notice, Screen, layout } from '../src/ui';
import { Chips } from '../src/ui/lists';
import { readWalkingMode } from '../src/walking';

/** How far a place, or the visitor, may be from the paths and still be routed (to be tuned in the field test). */
const NEAR_M = 150;

/** Where a tour or a Things To Do listing ends, when it ends somewhere else with its own pin (Stage F3, Q184). */
const tourEndOf = (record: Readonly<Record<string, unknown>>): Position | null => {
  const answers = activityAnswersOf(record);
  return answers?.end === 'elsewhere' ? answers.end_location : null;
};

/** Where a Things To Do listing takes place, when it is somewhere else with its own pin (Stage F4, Q189). */
const venueOf = (record: Readonly<Record<string, unknown>>): Position | null => {
  const answers = activityAnswersOf(record);
  return answers?.venue === 'elsewhere' ? answers.venue_location : null;
};

/** The live position while following; never anything in Expo Go (the module is not there). */
const useFix = useLiveFix ?? (() => null);

type Here = { state: 'locating' } | { state: 'found'; position: Position } | { state: 'denied' | 'unknown' | 'none' };

function useHere(wanted: boolean): Here {
  const [here, setHere] = useState<Here>(locateOnce ? { state: 'locating' } : { state: 'none' });
  useEffect(() => {
    if (!wanted || !locateOnce) return;
    let live = true;
    setHere({ state: 'locating' });
    void locateOnce().then((result) => {
      if (!live) return;
      setHere(typeof result === 'string' ? { state: result } : { state: 'found', position: result.position });
    });
    return () => {
      live = false;
    };
  }, [wanted]);
  return here;
}

export default function Go() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ kind: ContentKind | 'exit' | 'point' | 'tour_end' | 'venue'; id: string }>();
  const toExit = params.kind === 'exit';
  const toPoint = params.kind === 'point';
  const toEnd = params.kind === 'tour_end';
  const toVenue = params.kind === 'venue';
  const kind = params.kind as ContentKind;
  const id = params.id;
  const target = useQuery(
    (db) => (toExit || toPoint ? Promise.resolve(null) : getRecord(db, toEnd || toVenue ? 'activities' : kind, id)),
    [kind, id, toExit, toPoint, toEnd, toVenue],
  );
  const network = useQuery((db) => getRecord(db, 'network' as never, 'network'), []);
  const closures = useQuery((db) => listRecords(db, 'closures'), []) ?? [];
  const places = useQuery((db) => listRecords(db, 'places'), []) ?? [];
  // Starts with the visitor's walking preference (Account → Walking preferences); changed here for this route only.
  const [mode, setMode] = useState<RouteMode>(readWalkingMode);
  const [start, setStart] = useState<string>(locateOnce ? 'here' : '');
  const here = useHere(start === 'here');
  const [following, setFollowing] = useState(false);
  const [progress, setProgress] = useState<FollowState>(START_FOLLOWING);
  /** After "New route from here": where the new route starts. */
  const [rerouteFrom, setRerouteFrom] = useState<Position | null>(null);
  const live = useFix(following);

  // The recorded paths joined to OpenStreetMap's (packages/shared/src/osm-paths.ts).
  const { edges, nodes } = useMemo(
    () =>
      joinNetworks(
        {
          nodes: (network?.nodes as PackNode[] | undefined) ?? [],
          edges: (network?.edges as PackEdge[] | undefined) ?? [],
        },
        osmPaths(),
      ),
    [network],
  );
  const graph = useMemo(
    () => graphFromPack({ nodes, edges }, new Set(closures.map((c) => String(c.edge_id)))),
    [nodes, edges, closures],
  );

  /** Where the route may end: every exit, a trail's first point, or the path points within NEAR_M of the place. */
  const destinations = useMemo((): RouteEnd[] | null => {
    if (toExit) {
      const exits = nodes.filter((n) => n.type === 'exit').map((n) => ({ node: n.id, gapM: 0 }));
      return exits.length > 0 ? exits : null;
    }
    if (toPoint) return nodes.some((n) => n.id === id) ? [{ node: id, gapM: 0 }] : null;
    if (!target) return null;
    if (kind === 'trails') {
      const segments = (target.segments as { edge_id: string; direction: 'forward' | 'reverse' }[] | undefined) ?? [];
      const first = walkOf({ segments, edges, nodes }).points[0]?.node;
      return first ? [{ node: first.id, gapM: 0 }] : null;
    }
    const location = toEnd
      ? tourEndOf(target)
      : toVenue
        ? venueOf(target)
        : (target.location as Position | null | undefined);
    const near = location ? nodesNear(graph, location, NEAR_M) : [];
    return near.length > 0 ? near : null;
  }, [toExit, toPoint, toEnd, toVenue, id, target, kind, graph, edges, nodes]);

  /** Start choices: where the visitor is (test app), or a place near the paths. */
  const starts = useMemo(
    () =>
      places
        .filter((p) => p.id !== id)
        .map((p) => ({ place: p, near: p.location ? nodesNear(graph, p.location as Position, NEAR_M) : [] }))
        .filter((s) => s.near.length > 0),
    [places, graph, id],
  );

  const result = useMemo(() => {
    if (!destinations) return null;
    if (start === 'here') {
      const origin = rerouteFrom ?? (here.state === 'found' ? here.position : null);
      if (!origin) return null;
      const snap = snapToNetwork(graph, origin, NEAR_M);
      if (!snap) return { far: snapToNetwork(graph, origin)?.distanceM ?? null };
      const route = findRouteFrom(graph, snap, destinations, mode);
      return route ? { route, lead: route.lead } : { none: true as const };
    }
    const from = starts.find((s) => s.place.id === start)?.near;
    if (!from) return null;
    const route = findRouteBetween(graph, from, destinations, mode);
    return route ? { route, lead: null } : { none: true as const };
  }, [destinations, start, here, rerouteFrom, graph, mode, starts]);
  const route = result && 'route' in result ? (result.route ?? null) : null;
  const lead = result && 'lead' in result ? result.lead : null;
  const steps = useMemo(
    () => (route ? directionsOf({ segments: route.segments, edges, nodes, lead }) : []),
    [route, edges, nodes, lead],
  );
  const line = useMemo(() => {
    if (!route) return [];
    const walk = walkOf({ segments: route.segments, edges, nodes }).line;
    const first = lead ? [...lead.coordinates] : [];
    return [...first, ...(first.length > 0 ? walk.slice(1) : walk)];
  }, [route, lead, edges, nodes]);
  const marks = useMemo(
    () =>
      line.length > 1
        ? [
            line[0] as Position,
            ...steps
              .filter((s) => s.kind !== 'start' && s.kind !== 'arrive' && s.node)
              .map((s) => s.node?.location as Position),
            line.at(-1) as Position,
          ]
        : [],
    [line, steps],
  );

  // Each position fix moves the visitor along the route (packages/shared/src/follow.ts).
  useEffect(() => {
    if (following && live) setProgress((state) => follow(state, line, live));
  }, [following, live, line]);

  if (target === undefined || network === undefined) return null;
  const pointName = (node: PackNode | null) => (node ? en(node.name) || t(`points.${node.type}`) : '');
  const name = toExit
    ? t('go.nearestExit')
    : toPoint
      ? pointName(nodes.find((n) => n.id === id) ?? null)
      : toEnd && target
        ? en(activityAnswersOf(target)?.end_info) || t('go.tourEnd', { name: en(target.title) })
        : toVenue && target
          ? en(activityAnswersOf(target)?.venue_info) || t('go.venue', { name: en(target.title) })
          : target
            ? en(target.name) || en(target.title)
            : '';
  const say = (step: Instruction): string => {
    switch (step.kind) {
      case 'start':
        return step.node ? t('go.steps.startAt', { name: pointName(step.node) }) : t('go.steps.startHere');
      case 'turn':
        return t('go.steps.turn', { turn: t(`go.turns.${step.turn ?? 'straight'}`) });
      case 'stairs':
        return step.steps ? t('go.steps.stairs', { count: step.steps }) : t('go.steps.stairsUnknown');
      case 'point':
        return t('go.steps.pass', { name: pointName(step.node) });
      case 'unchecked':
        return t('go.steps.unchecked');
      case 'checked':
        return t('go.steps.checked');
      default:
        if (toExit)
          return step.node?.name ? t('go.steps.arrive', { name: pointName(step.node) }) : t('go.steps.arriveExit');
        return kind === 'trails' ? t('go.steps.arriveTrail', { name }) : t('go.steps.arrive', { name });
    }
  };

  if (following) {
    const ahead = progress.alongM === null ? null : nextInstruction(steps, progress.alongM);
    const left = route && progress.alongM !== null ? Math.max(0, route.lengthM - progress.alongM) : null;
    const stop = () => {
      setFollowing(false);
      setProgress(START_FOLLOWING);
    };
    return (
      <View style={[styles.screen, { backgroundColor: colors.bg }]}>
        <Stack.Screen options={{ title: t('go.following') }} />
        {FollowMap && <FollowMap line={line} marks={marks} shown={progress.shown} />}
        <SafeAreaView edges={['bottom']} style={[styles.panel, { backgroundColor: colors.surface }]}>
          {progress.status === 'arrived' ? (
            <>
              <AppText variant="title" tone="text">
                {toExit
                  ? t('go.arrivedExit')
                  : kind === 'trails'
                    ? t('go.arrivedTrail', { name })
                    : t('go.arrived', { name })}
              </AppText>
              <Button label={t('go.done')} onPress={stop} />
            </>
          ) : progress.status === 'off_route' ? (
            <>
              <Notice kind="attention">
                <AppText tone="onAttention" variant="strong">
                  {t('go.offRoute', { distance: formatDistance(progress.offM ?? 0) })}
                </AppText>
              </Notice>
              <Button
                label={t('go.reroute')}
                onPress={() => {
                  if (live) setRerouteFrom(live.position);
                  setProgress(START_FOLLOWING);
                }}
              />
              <Button kind="secondary" label={t('go.stop')} onPress={stop} />
            </>
          ) : (
            <>
              {live === null || progress.alongM === null ? (
                <AppText tone="muted">{t('go.locating')}</AppText>
              ) : (
                <>
                  {ahead && (
                    <AppText variant="title" tone="text">
                      {say(ahead.step)}
                    </AppText>
                  )}
                  {ahead && (
                    <AppText tone="highlight" variant="strong">
                      {t('go.inDistance', { distance: formatDistance(ahead.inM) })}
                    </AppText>
                  )}
                  {left !== null && <AppText tone="muted">{t('go.left', { distance: formatDistance(left) })}</AppText>}
                </>
              )}
              <Button kind="secondary" label={t('go.stop')} onPress={stop} />
            </>
          )}
        </SafeAreaView>
      </View>
    );
  }

  return (
    <Screen
      footer={
        route && useLiveFix ? (
          <Button
            label={t('go.start')}
            onPress={() => {
              setProgress(START_FOLLOWING);
              setFollowing(true);
            }}
          />
        ) : undefined
      }
    >
      <Stack.Screen options={{ title: t('go.title') }} />
      <AppText variant="eyebrow" tone="highlight">
        {kind === 'trails' ? t('go.toTrail') : t('go.to')}
      </AppText>
      <AppText variant="title" tone="text">
        {name}
      </AppText>

      <View style={layout.section}>
        <AppText variant="strong" tone="text">
          {t('go.mode')}
        </AppText>
        <Chips
          items={ROUTE_MODES.map((m) => ({ key: m, label: t(`go.modes.${m}`) }))}
          selected={mode}
          onSelect={(m) => setMode(m as RouteMode)}
        />
        <AppText variant="strong" tone="text" style={styles.label}>
          {t('go.from')}
        </AppText>
        <Chips
          items={[
            ...(locateOnce ? [{ key: 'here', label: t('go.here') }] : []),
            ...starts.map((s) => ({ key: s.place.id, label: en(s.place.name) })),
          ]}
          selected={start}
          onSelect={setStart}
        />
      </View>

      <View style={layout.section}>
        {!destinations && (
          <Notice>
            <AppText>
              {toExit
                ? t('go.noExits')
                : kind === 'trails'
                  ? t('go.trailNoRoute')
                  : t('go.notOnPaths', { distance: formatDistance(NEAR_M) })}
            </AppText>
          </Notice>
        )}
        {destinations && start === '' && (
          <Notice>
            <AppText>{starts.length > 0 ? t('go.chooseStart') : t('go.needsBuild')}</AppText>
          </Notice>
        )}
        {destinations && start === 'here' && here.state === 'locating' && (
          <AppText tone="muted">{t('go.locating')}</AppText>
        )}
        {destinations && start === 'here' && (here.state === 'denied' || here.state === 'unknown') && (
          <Notice kind={here.state === 'denied' ? 'attention' : 'info'}>
            <AppText tone={here.state === 'denied' ? 'onAttention' : 'text'}>{t(`map.located.${here.state}`)}</AppText>
          </Notice>
        )}
        {result && 'far' in result && (
          <Notice>
            <AppText>
              {typeof result.far === 'number' ? t('go.far', { distance: formatDistance(result.far) }) : t('go.noPaths')}
            </AppText>
          </Notice>
        )}
        {result && 'none' in result && (
          <Notice>
            <AppText>{t(`go.none.${mode}`)}</AppText>
          </Notice>
        )}
        {route && (
          <View style={layout.gap}>
            <Card>
              <AppText variant="title" tone="text">
                {formatDistance(route.lengthM)}
              </AppText>
              <AppText>
                {[
                  route.ascentM !== null && route.descentM !== null && !lead
                    ? `↑ ${Math.round(route.ascentM)} m · ↓ ${Math.round(route.descentM)} m`
                    : null,
                  t('go.recordedSteps', { count: route.stepsRecorded }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
              {route.uncheckedM > 0 && (
                <AppText tone="muted" variant="small">
                  {route.uncheckedM >= route.lengthM - 1
                    ? t('go.uncheckedAll')
                    : t('go.unchecked', { distance: formatDistance(route.uncheckedM) })}
                </AppText>
              )}
              {route.segmentsWithoutSteps > 0 && (
                <AppText tone="muted" variant="small">
                  {t('go.stepsUnknown', { count: route.segmentsWithoutSteps })}
                </AppText>
              )}
              {route.startGapM > 20 && (
                <AppText tone="muted" variant="small">
                  {t('go.firstBit', { distance: formatDistance(route.startGapM) })}
                </AppText>
              )}
              {route.endGapM > 20 && (
                <AppText tone="muted" variant="small">
                  {t('go.lastBit', { distance: formatDistance(route.endGapM) })}
                </AppText>
              )}
            </Card>
            {RouteMap && <RouteMap line={line} marks={marks} showMe={start === 'here'} />}
            <View accessibilityRole="list">
              {steps.map((step, i) => (
                <View key={`${step.kind}-${i}`} style={[styles.step, { borderColor: colors.border }]}>
                  <AppText variant="strong" tone="text">
                    {say(step)}
                  </AppText>
                  {step.nextM > 0 && (
                    <AppText tone="muted" variant="small">
                      {t('go.walk', { distance: formatDistance(step.nextM) })}
                    </AppText>
                  )}
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  panel: { padding: space['4'], gap: space['3'] },
  label: { marginTop: space['3'] },
  step: { paddingVertical: space['3'], borderBottomWidth: StyleSheet.hairlineWidth, gap: space['1'] },
});
