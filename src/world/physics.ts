import { getRouteX } from '../data/destinations';
import { getTerrainHeight, WALK_BOUND_X, WALK_BOUND_Z } from './terrain';

export interface CircleCollider {
  x: number;
  z: number;
  radius: number;
}

export interface AabbCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldPhysicsConfig {
  hasWater: boolean;
  circles: CircleCollider[];
  boxes: AabbCollider[];
}

export function getWalkableHeight(
  x: number,
  z: number,
  hasWater: boolean
): number {
  const base = getTerrainHeight(x, z, hasWater);
  // Wooden bridge deck at z in [11, 21]
  const bx = getRouteX(16);
  if (z >= 11 && z <= 21 && Math.abs(x - bx) <= 3.6) {
    return base + 0.4;
  }
  return base;
}

export function resolveObstacleCollisions(
  x: number,
  z: number,
  playerRadius: number,
  config: WorldPhysicsConfig
): { x: number; z: number; inShallowWater: boolean } {
  let nx = Math.max(-WALK_BOUND_X, Math.min(WALK_BOUND_X, x));
  let nz = Math.max(-WALK_BOUND_Z, Math.min(WALK_BOUND_Z, z));

  // Keep player out of deep river channel while allowing shallow wading
  let inShallowWater = false;
  if (config.hasWater) {
    if (nx < -11.4) nx = -11.4;
    if (nx < -9.5) inShallowWater = true;
  }

  // Smooth circle-vs-circle pushout (2 iterations for corner stability)
  for (let iter = 0; iter < 2; iter++) {
    for (const c of config.circles) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minDist = playerRadius + c.radius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    for (const b of config.boxes) {
      const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < playerRadius * playerRadius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const push = playerRadius - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }
  }

  nx = Math.max(-WALK_BOUND_X, Math.min(WALK_BOUND_X, nx));
  nz = Math.max(-WALK_BOUND_Z, Math.min(WALK_BOUND_Z, nz));

  return { x: nx, z: nz, inShallowWater };
}
