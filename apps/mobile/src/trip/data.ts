// The trip planner on the phone (Stage G1): what it reads from the content pack, and the real walks between two points
// (Go's code: the recorded paths joined to OpenStreetMap's, closures left out). Plans are made here, offline, with the
// shared rules (packages/shared/src/planner/, Q279): no AI company, nothing sent anywhere.
import { useMemo } from 'react';
import {
  TRIP_PLANNER_KEY,
  findRouteBetween,
  graphFromPack,
  interestRulesOf,
  joinNetworks,
  nodesNear,
  rememberWalks,
  tripPlannerSettingsOf,
} from '@petra-city/shared';
import type {
  EditInput,
  FoundRoute,
  PackAvailability,
  PackEdge,
  PackNode,
  PackRanking,
  PlanRecord,
  PlannerData,
  Position,
  RouteMode,
  TripInterest,
  WalkEdge,
  WalkFn,
} from '@petra-city/shared';
import { useContent, useQuery } from '../content/ContentProvider';
import { getRecord, listRecords } from '../content/db';
import type { ContentDb } from '../content/db';
import { osmPaths } from '../content/osm-paths';
import { stayOriginOf } from '../content/stays';
import { en } from '../content/text';

/** How far a stop may be from the paths and still be walked to (Go's NEAR_M). */
const NEAR_M = 150;

export interface PlannerSource {
  readonly data: PlannerData;
  /** The network and closures, for the real walks. */
  readonly nodes: readonly PackNode[];
  readonly edges: readonly WalkEdge[];
  readonly closed: ReadonlySet<string>;
}

/** Everything the planner reads, or null while the guide is not on the phone yet. */
export async function loadPlanner(db: ContentDb): Promise<PlannerSource | null> {
  const [places, activities, amenities, trails, events, options, availability, ranking, reviews, settings, closures] =
    await Promise.all([
      listRecords(db, 'places'),
      listRecords(db, 'activities'),
      listRecords(db, 'amenities'),
      listRecords(db, 'trails'),
      listRecords(db, 'events'),
      listRecords(db, 'options'),
      listRecords(db, 'availability'),
      listRecords(db, 'ranking'),
      listRecords(db, 'reviews'),
      listRecords(db, 'settings'),
      listRecords(db, 'closures'),
    ]);
  if (places.length + activities.length + trails.length + events.length === 0) return null;
  const network = await getRecord(db, 'network' as never, 'network');
  const { nodes, edges } = joinNetworks(
    {
      nodes: (network?.nodes as PackNode[] | undefined) ?? [],
      edges: (network?.edges as PackEdge[] | undefined) ?? [],
    },
    osmPaths(),
  );
  const interests: TripInterest[] = options
    .filter((o) => o.list === 'trip_interest')
    .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
    .map((o) => ({ value: String(o.value), label: en(o.label), rules: interestRulesOf(o.rules) }));
  const data: PlannerData = {
    places: places as PlanRecord[],
    activities: activities as PlanRecord[],
    amenities: amenities as PlanRecord[],
    trails: trails as PlanRecord[],
    events: events as PlanRecord[],
    nodes: new Map(nodes.map((n) => [n.id, n.location as Position])),
    edges: new Map(edges.map((e) => [e.id, { stroller_ok: e.stroller_ok ?? null }])),
    interests,
    availability: availability as unknown as PackAvailability[],
    ranking: ranking as unknown as PackRanking[],
    reviews: new Map(reviews.map((r) => [r.id, typeof r.count === 'number' ? r.count : 0])),
    base: stayOriginOf(settings)?.position ?? null,
    settings: tripPlannerSettingsOf(settings.find((s) => s.id === TRIP_PLANNER_KEY)),
  };
  return { data, nodes, edges, closed: new Set(closures.map((c) => String(c.edge_id))) };
}

/** A piece of a walk on the map: on recorded paths, or not checked in the field (OpenStreetMap, or off the paths). */
export interface PathPiece {
  readonly line: readonly Position[];
  readonly unchecked: boolean;
}

/** The walks of a plan: their figures for the planner, and their lines for the map. */
export interface Walker {
  readonly walk: WalkFn;
  readonly path: (from: Position, to: Position) => readonly PathPiece[];
}

/**
 * The walk between two points on the paths, as Go finds it (the stroller mode for a plan with a stroller), remembered:
 * a plan asks for the same walks many times.
 */
export function walkerOf(source: PlannerSource, mode: RouteMode): Walker {
  const graph = graphFromPack({ nodes: source.nodes, edges: source.edges }, source.closed);
  const edges = new Map(source.edges.map((e) => [e.id, e]));
  const routes = new Map<string, FoundRoute | null>();
  const routeOf = (from: Position, to: Position): FoundRoute | null => {
    const key = `${from[0]},${from[1]}>${to[0]},${to[1]}`;
    if (!routes.has(key)) {
      const starts = nodesNear(graph, from, NEAR_M);
      const ends = nodesNear(graph, to, NEAR_M);
      routes.set(key, starts.length > 0 && ends.length > 0 ? findRouteBetween(graph, starts, ends, mode) : null);
    }
    return routes.get(key) ?? null;
  };
  const walk = rememberWalks((from, to) => {
    const route = routeOf(from, to);
    return route
      ? {
          length_m: route.lengthM + route.startGapM + route.endGapM,
          ascent_m: route.ascentM,
          unchecked_m: route.uncheckedM,
        }
      : null;
  });
  const path = (from: Position, to: Position): PathPiece[] => {
    const route = routeOf(from, to);
    if (!route) return [];
    const pieces: { line: Position[]; unchecked: boolean }[] = [];
    const add = (coords: readonly Position[], unchecked: boolean) => {
      const last = pieces[pieces.length - 1];
      if (last && last.unchecked === unchecked) last.line.push(...coords.slice(1));
      else pieces.push({ line: [...coords], unchecked });
    };
    let at: Position = from;
    for (const ref of route.segments) {
      const edge = edges.get(ref.edge_id);
      if (!edge) continue;
      const coords = [...edge.geometry.coordinates];
      if (ref.direction === 'reverse') coords.reverse();
      const first = coords[0];
      // Off the paths to the first point: not checked in the field.
      if (pieces.length === 0 && first) add([from, first], true);
      add(coords, edge.origin !== undefined);
      at = coords[coords.length - 1] ?? at;
    }
    add([at, to], true);
    return pieces;
  };
  return { walk, path };
}

/** The planner for this phone's content: undefined while reading, null without the guide. */
export function usePlanner(): PlannerSource | null | undefined {
  return useQuery((db) => loadPlanner(db), []);
}

/** The walks for a plan's needs (the stroller paths with a stroller), kept while the content stays the same. */
export function useWalker(source: PlannerSource | null | undefined, stroller: boolean): Walker | null {
  return useMemo(() => (source ? walkerOf(source, stroller ? 'stroller' : 'shortest') : null), [source, stroller]);
}

/** What a plan's changes need: the data, the walks, and now. */
export function useEditInput(source: PlannerSource | null | undefined, walker: Walker | null): EditInput | null {
  const { revision } = useContent();
  return useMemo(
    () => (source && walker ? { data: source.data, walk: walker.walk, now: new Date() } : null),
    // A content update gives a new source; `revision` renews "now" with it.
    [source, walker, revision],
  );
}
