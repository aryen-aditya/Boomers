import { describe, expect, it } from 'vitest';
import { getWalkableHeight, resolveObstacleCollisions } from './physics';
import { getRouteX } from '../data/destinations';

describe('world physics & collisions', () => {
  it('pushes player smoothly out of circular landmark/tree colliders', () => {
    const res = resolveObstacleCollisions(0.5, 0, 0.45, {
      hasWater: false,
      circles: [{ x: 0, z: 0, radius: 1.5 }],
      boxes: [],
    });
    expect(Math.hypot(res.x, res.z)).toBeGreaterThanOrEqual(1.94);
  });

  it('keeps player out of deep water and detects shallow wading', () => {
    const res = resolveObstacleCollisions(-14, 0, 0.45, {
      hasWater: true,
      circles: [],
      boxes: [],
    });
    expect(res.x).toBe(-11.4);
    expect(res.inShallowWater).toBe(true);
  });

  it('elevates walkable height on the scenic bridge deck', () => {
    const bx = getRouteX(16);
    const onBridge = getWalkableHeight(bx, 16, false);
    const offBridge = getWalkableHeight(bx, 25, false);
    expect(onBridge).toBeGreaterThan(offBridge + 0.3);
  });
});
