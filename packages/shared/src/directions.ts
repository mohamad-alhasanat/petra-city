// Step-by-step directions for a found route (task 3.2), built only from the recorded network: turns are worked out from
// the segments' shapes at junctions, stairs come from recorded step counts and "stairs start" points, and the points on
// the way are the ones Mohamad recorded. Distances only: a walking time would be invented.
// On OpenStreetMap paths (osm-paths.ts), the directions say where the route goes onto paths not checked in the field and
// back onto recorded ones, and a stairway mapped there is announced once, without a count.
import type { Position } from './geo.ts';
import { distanceM, lineLengthM, pointAlong } from './geo-math.ts';
import type { WalkEdge } from './osm-paths.ts';
import type { PackNode } from './pack.ts';

export type Turn =
  'straight' | 'slight_left' | 'left' | 'sharp_left' | 'slight_right' | 'right' | 'sharp_right' | 'back';

export interface Instruction {
  /** "unchecked": from here the route is on paths not checked in the field; "checked": back on recorded paths. */
  readonly kind: 'start' | 'turn' | 'stairs' | 'point' | 'unchecked' | 'checked' | 'arrive';
  /** Where it applies, in metres from the start of the route. */
  readonly atM: number;
  readonly node: PackNode | null;
  readonly turn: Turn | null;
  /** For stairs: the recorded count, or null when it was never recorded. */
  readonly steps: number | null;
  /** Metres to the next instruction (0 on arrival). */
  readonly nextM: number;
}

/** How far back and ahead the shape is read to tell a turn: short wiggles at the junction itself are ignored. */
const LOOK_M = 12;

/** Compass bearing from a to b, in degrees (0 = north, clockwise). */
export function bearing(a: Position, b: Position): number {
  const toRad = Math.PI / 180;
  const [lng1, lat1] = [a[0] * toRad, a[1] * toRad];
  const [lng2, lat2] = [b[0] * toRad, b[1] * toRad];
  const y = Math.sin(lng2 - lng1) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lng2 - lng1);
  return (((Math.atan2(y, x) / toRad) % 360) + 360) % 360;
}

/** The turn from one heading to the next. */
export function turnBetween(inBearing: number, outBearing: number): Turn {
  const d = ((outBearing - inBearing + 540) % 360) - 180;
  const a = Math.abs(d);
  if (a < 20) return 'straight';
  if (a > 170) return 'back';
  const side = d > 0 ? 'right' : 'left';
  if (a < 60) return `slight_${side}`;
  if (a < 135) return side;
  return `sharp_${side}`;
}

/** A segment's shape in walking order. */
function walked(edge: WalkEdge, direction: 'forward' | 'reverse'): Position[] {
  const coords = [...edge.geometry.coordinates];
  return direction === 'forward' ? coords : coords.reverse();
}

export function directionsOf(input: {
  readonly segments: readonly { readonly edge_id: string; readonly direction: 'forward' | 'reverse' }[];
  readonly edges: readonly WalkEdge[];
  readonly nodes: readonly PackNode[];
  /** The part of a segment walked first from where the visitor is (routing.ts → findRouteFrom). */
  readonly lead?: {
    readonly coordinates: readonly Position[];
    readonly toNode: string;
    readonly steps: number | null;
    readonly unchecked?: boolean;
    readonly stairsMapped?: boolean;
  } | null;
}): Instruction[] {
  const edges = new Map(input.edges.map((e) => [e.id, e]));
  const nodes = new Map(input.nodes.map((n) => [n.id, n]));
  // How many segments meet at each point: a turn is only announced where the way divides.
  const degree = new Map<string, number>();
  for (const e of input.edges) {
    degree.set(e.from_node_id, (degree.get(e.from_node_id) ?? 0) + 1);
    degree.set(e.to_node_id, (degree.get(e.to_node_id) ?? 0) + 1);
  }
  const legs = input.segments.flatMap((ref) => {
    const edge = edges.get(ref.edge_id);
    if (!edge) return [];
    const shape = walked(edge, ref.direction);
    const start = nodes.get(ref.direction === 'forward' ? edge.from_node_id : edge.to_node_id) ?? null;
    const end = nodes.get(ref.direction === 'forward' ? edge.to_node_id : edge.from_node_id) ?? null;
    return [
      {
        steps: edge.steps_count,
        shape,
        start,
        end,
        length: lineLengthM(shape),
        unchecked: edge.origin !== undefined,
        stairsMapped: edge.osm_kind === 'steps',
      },
    ];
  });
  if (input.lead && input.lead.coordinates.length > 1) {
    const shape = [...input.lead.coordinates];
    legs.unshift({
      steps: input.lead.steps,
      shape,
      start: null,
      end: nodes.get(input.lead.toNode) ?? null,
      length: lineLengthM(shape),
      unchecked: input.lead.unchecked === true,
      stairsMapped: input.lead.stairsMapped === true,
    });
  }
  if (legs.length === 0) return [];

  const out: Omit<Instruction, 'nextM'>[] = [];
  type Leg = (typeof legs)[number];
  // A stairway mapped in OpenStreetMap may be cut into several segments: it is announced where it begins.
  const stairs = (leg: Leg, before: Leg | undefined) =>
    (leg.steps ?? 0) > 0 || leg.start?.type === 'stairs_start' || (leg.stairsMapped && !before?.stairsMapped);
  let at = 0;
  const first = legs[0] as Leg;
  out.push({ kind: 'start', atM: 0, node: first.start, turn: null, steps: null });
  if (first.unchecked) out.push({ kind: 'unchecked', atM: 0, node: first.start, turn: null, steps: null });
  if (stairs(first, undefined)) out.push({ kind: 'stairs', atM: 0, node: first.start, turn: null, steps: first.steps });

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i] as Leg;
    at += leg.length;
    const next = legs[i + 1];
    if (!next) {
      out.push({ kind: 'arrive', atM: at, node: leg.end, turn: null, steps: null });
      break;
    }
    const joint = leg.end;
    if (joint && (degree.get(joint.id) ?? 0) > 2) {
      const back = pointAlong([...leg.shape].reverse(), Math.min(LOOK_M, leg.length));
      const ahead = pointAlong(next.shape, Math.min(LOOK_M, next.length));
      const here = next.shape[0] as Position;
      if (distanceM(back, here) > 0 && distanceM(here, ahead) > 0) {
        out.push({
          kind: 'turn',
          atM: at,
          node: joint,
          turn: turnBetween(bearing(back, here), bearing(here, ahead)),
          steps: null,
        });
      }
    } else if (joint && joint.type !== 'junction' && joint.type !== 'stairs_start' && joint.type !== 'stairs_end') {
      out.push({ kind: 'point', atM: at, node: joint, turn: null, steps: null });
    }
    if (next.unchecked !== leg.unchecked) {
      out.push({ kind: next.unchecked ? 'unchecked' : 'checked', atM: at, node: joint, turn: null, steps: null });
    }
    if (stairs(next, leg)) out.push({ kind: 'stairs', atM: at, node: joint, turn: null, steps: next.steps });
  }

  return out.map((step, i) => ({ ...step, nextM: Math.max(0, (out[i + 1]?.atM ?? step.atM) - step.atM) }));
}
