// A trail's route (task 1.5a): the request that saves an imported walk, and what the API answers.
import { z } from 'zod';
import type { Position } from './geo.ts';
import { JOIN_DISTANCE_M } from './network.ts';

const LngLat = z.tuple([
  z.number({ error: 'number_invalid' }).min(-180, 'lng_invalid').max(180, 'lng_invalid'),
  z.number({ error: 'number_invalid' }).min(-90, 'lat_invalid').max(90, 'lat_invalid'),
]);

/** POST /trails/:id/route: the cleaned walk, as recorded points in walking order. */
export const SaveRouteRequestSchema = z.strictObject({
  revision: z.int().min(1),
  line: z.array(LngLat).min(2, 'route_too_short').max(20000, 'route_too_long'),
  /** Join distance to the existing network (m). */
  join_m: z.number().min(1).max(50).default(JOIN_DISTANCE_M),
});
export type SaveRouteRequest = z.input<typeof SaveRouteRequestSchema>;

export interface RouteSegment {
  readonly edge_id: string;
  readonly direction: 'forward' | 'reverse';
  /** In walking order (reversed for a segment walked backwards). */
  readonly coordinates: readonly Position[];
  readonly length_m: number | null;
  /** In walking direction. From the elevation model: `needs_check` (Q12). */
  readonly ascent_m: number | null;
  readonly descent_m: number | null;
  readonly steps_count: number | null;
  /** False while a closure is active (task 1.5b). */
  readonly open: boolean;
}

export interface RouteNode {
  readonly id: string;
  readonly type: string;
  readonly name: string | null;
  readonly lng: number;
  readonly lat: number;
  readonly elevation_m: number | null;
}

/** GET /trails/:id/route */
export interface TrailRoute {
  readonly segments: readonly RouteSegment[];
  readonly nodes: readonly RouteNode[];
}

/** GET /network: every segment and point in use, for the editor's map. */
export interface NetworkView {
  readonly nodes: readonly RouteNode[];
  readonly edges: readonly {
    readonly id: string;
    readonly from: string;
    readonly to: string;
    readonly coordinates: readonly Position[];
    /** The segment's recorded figures (task 3.1: the dashboard's route test routes with them). */
    readonly length_m: number | null;
    readonly ascent_m: number | null;
    readonly descent_m: number | null;
    readonly steps_count: number | null;
    readonly stroller_ok: boolean | null;
    /** A closure is active now. */
    readonly closed: boolean;
  }[];
}

/** What a save changed (also written to the change log). */
export interface RouteSaveSummary {
  readonly segments: number;
  readonly new_segments: number;
  readonly reused_segments: number;
  readonly split_segments: number;
  readonly new_points: number;
}
