import { describe, expect, it } from 'vitest';
import type { Instruction } from './directions.ts';
import { START_FOLLOWING, follow, matchOnRoute, nextInstruction, positionAlong } from './follow.ts';
import type { FollowState } from './follow.ts';
import type { Position } from './geo.ts';
import { distanceM } from './geo-math.ts';

// A route east 200 m, then back west 200 m about 10 m further north (it passes near itself).
const at = (x: number, y: number): Position => [35.44 + x * 0.00001, 30.32 + y * 0.000009];
const line: Position[] = [at(0, 0), at(200, 0), at(200, 10), at(0, 10)];
const fix = (position: Position, accuracyM: number | null = 5) => ({ position, accuracyM });
const walk = (state: FollowState, ...positions: Position[]) =>
  positions.reduce((s, p) => follow(s, line, fix(p)), state);

describe('following a route', () => {
  it('matches a position to the route, and keeps to the stretch walked so far', () => {
    expect(matchOnRoute(line, at(50, 2)).alongM).toBeGreaterThan(45);
    expect(matchOnRoute(line, at(50, 2)).alongM).toBeLessThan(55);
    // At x = 50 between the two legs: going out (along ≈ 50) it stays on the way out, coming back it stays on the way back.
    expect(matchOnRoute(line, at(50, 5), 40).alongM).toBeLessThan(100);
    expect(matchOnRoute(line, at(50, 5), 330).alongM).toBeGreaterThan(300);
  });

  it('shows the visitor on the route when close, and where the phone says when not', () => {
    const near = walk(START_FOLLOWING, at(30, 8));
    expect(near.status).toBe('on_route');
    expect(near.shown?.[1]).toBeCloseTo(at(0, 10)[1], 6);
    const wide = follow(START_FOLLOWING, line, fix(at(30, -30), 5));
    expect(wide.shown).toEqual(at(30, -30));
  });

  it('says off the route only after several far fixes in a row, and not within the fix accuracy', () => {
    const once = walk(START_FOLLOWING, at(20, 0), at(40, -80));
    expect(once.status).toBe('on_route');
    expect(once.alongM).toBeCloseTo(20, -1);
    expect(walk(once, at(42, -85), at(44, -90)).status).toBe('off_route');
    const vague = [1, 2, 3].reduce((s) => follow(s, line, fix(at(40, -80), 120)), START_FOLLOWING);
    expect(vague.status).toBe('on_route');
    expect(walk(walk(once, at(42, -85), at(44, -90)), at(46, 1)).status).toBe('on_route');
  });

  it('arrives near the end, and stays arrived', () => {
    const end = walk(START_FOLLOWING, at(20, 0), at(100, 0), at(200, 5), at(100, 10), at(12, 10));
    expect(end.status).toBe('arrived');
    expect(follow(end, line, fix(at(100, 100))).status).toBe('arrived');
  });

  it('finds the next instruction and how far it is', () => {
    const steps: Instruction[] = [
      { kind: 'start', atM: 0, node: null, turn: null, steps: null, nextM: 200 },
      { kind: 'turn', atM: 200, node: null, turn: 'left', steps: null, nextM: 210 },
      { kind: 'arrive', atM: 410, node: null, turn: null, steps: null, nextM: 0 },
    ];
    expect(nextInstruction(steps, 50)).toMatchObject({ step: { kind: 'turn' }, inM: 150 });
    expect(nextInstruction(steps, 205)?.step.kind).toBe('arrive');
    expect(nextInstruction(steps, 410)).toBeNull();
    expect(distanceM(line[0] as Position, positionAlong(line, 100))).toBeCloseTo(100, 3);
  });
});
