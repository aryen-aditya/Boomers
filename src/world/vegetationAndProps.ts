import * as THREE from 'three';
import type { BiomeId, BiomeLook } from '../types/game';
import { getRouteX } from '../data/destinations';
import { getTerrainHeight } from './terrain';
import type { AabbCollider, CircleCollider } from './physics';

export function buildVegetationAndProps(
  scene: THREE.Scene,
  biome: BiomeId,
  look: BiomeLook,
  accentHex: string
): {
  colliders: { circles: CircleCollider[]; boxes: AabbCollider[] };
  updateProps: (timeSec: number, playerX: number, playerZ: number) => void;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const circles: CircleCollider[] = [];
  const boxes: AabbCollider[] = [];
  const hasWater = Boolean(look.waterColor);
  const dummy = new THREE.Object3D();

  // 1. Instanced Trees tailored to biome
  const isSnowy = biome === 'alpine-snow';
  const isDesert = biome === 'sandstone-sunset' || biome === 'savanna-dusk';
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 2.0, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
  const canopyGeo = isDesert
    ? new THREE.CylinderGeometry(2.0, 0.5, 1.2, 8)
    : new THREE.ConeGeometry(1.55, 3.4, 8);
  const canopyMat = new THREE.MeshStandardMaterial({
    color: isSnowy ? '#cbd5e1' : isDesert ? '#4d7c0f' : '#14532d',
    roughness: 0.85,
  });

  const treeCoords: Array<{ x: number; y: number; z: number; scale: number; phase: number }> = [];
  for (let z = 64; z >= -64; z -= 9) {
    const rx = getRouteX(z);
    if (!hasWater) {
      const lx = rx - 10 - (Math.abs(z) % 5);
      treeCoords.push({
        x: lx,
        y: getTerrainHeight(lx, z, hasWater),
        z,
        scale: 0.9 + ((Math.abs(z) * 7) % 5) * 0.1,
        phase: z * 0.3,
      });
    }
    const rtx = rx + 10 + (Math.abs(z) % 6);
    treeCoords.push({
      x: rtx,
      y: getTerrainHeight(rtx, z, hasWater),
      z,
      scale: 0.95 + ((Math.abs(z) * 3) % 5) * 0.1,
      phase: z * 0.5,
    });
  }

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;

  treeCoords.forEach((t, i) => {
    circles.push({ x: t.x, z: t.z, radius: 0.45 * t.scale });
    dummy.position.set(t.x, t.y + t.scale, t.z);
    dummy.scale.setScalar(t.scale);
    dummy.rotation.set(0, t.phase, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(t.x, t.y + 2.7 * t.scale, t.z);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(i, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  scene.add(trunkInst, canopyInst);
  disposables.push(trunkGeo, trunkMat, canopyGeo, canopyMat);

  // 2. Instanced Grass / Flowers / Tufts flanking the path
  const grassGeo = new THREE.ConeGeometry(0.14, 0.6, 5);
  const grassMat = new THREE.MeshStandardMaterial({
    color: isSnowy ? '#e2e8f0' : isDesert ? '#ca8a04' : '#22c55e',
    roughness: 0.85,
  });
  const grassCount = 180;
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassCount);
  const grassData: Array<{ x: number; y: number; z: number; phase: number }> = [];
  for (let i = 0; i < grassCount; i++) {
    const z = -66 + (i / grassCount) * 132;
    const side = i % 2 === 0 ? 1 : -1;
    const x = getRouteX(z) + side * (3.6 + (i % 7) * 0.8);
    grassData.push({
      x,
      y: getTerrainHeight(x, z, hasWater),
      z,
      phase: i * 0.4,
    });
  }
  scene.add(grassInst);
  disposables.push(grassGeo, grassMat);

  // 3. Instanced Rocks along path edges
  const rockGeo = new THREE.DodecahedronGeometry(0.55, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    roughness: 0.92,
    flatShading: true,
  });
  const rockCount = 36;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = true;
  for (let i = 0; i < rockCount; i++) {
    const z = -64 + i * 3.6;
    const x = getRouteX(z) + (i % 2 === 0 ? 5.2 : -5.2);
    const sc = 0.7 + (i % 3) * 0.35;
    circles.push({ x, z, radius: 0.52 * sc });
    dummy.position.set(x, getTerrainHeight(x, z, hasWater) + 0.2, z);
    dummy.scale.setScalar(sc);
    dummy.rotation.set(i, i * 0.5, 0);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  scene.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // 4. Street Lamps (capped at 4 real PointLights near player + glow sprites for all)
  const lampPositions: Array<{ x: number; y: number; z: number }> = [];
  const postGeo = new THREE.CylinderGeometry(0.08, 0.12, 3.0, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  for (let z = 60; z >= -60; z -= 15) {
    const x = getRouteX(z) + 3.4;
    lampPositions.push({ x, y: getTerrainHeight(x, z, hasWater), z });
  }
  const postInst = new THREE.InstancedMesh(postGeo, postMat, lampPositions.length);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);
  lampPositions.forEach((lp, i) => {
    dummy.position.set(lp.x, lp.y + 1.5, lp.z);
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.x, lp.y + 3.1, lp.z);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  scene.add(postInst, bulbInst);
  disposables.push(postGeo, postMat, bulbGeo, bulbMat);

  // 4 real PointLights that dynamically snap to the 4 nearest lamps
  const realLights: THREE.PointLight[] = [];
  for (let i = 0; i < 4; i++) {
    const pl = new THREE.PointLight('#fbbf24', 3.5, 14, 1.8);
    scene.add(pl);
    realLights.push(pl);
  }

  // 5. Biome signature props (Jaipur rooftops, Safari watchtower, Park frames, Prayer flags)
  const propGroup = new THREE.Group();
  const accentMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4a2d', roughness: 0.8 });

  // Bridge + Prayer flags at z = 16
  const bx = getRouteX(16);
  const by = getTerrainHeight(bx, 16, hasWater);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 10), woodMat);
  bridge.position.set(bx, by + 0.25, 16);
  bridge.receiveShadow = true;
  propGroup.add(bridge);
  const flagColors = ['#ef4444', '#f59e0b', '#10b981', '#38bdf8', '#f8fafc'];
  for (let f = 0; f < 5; f++) {
    const fg = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.4, 0.05),
      new THREE.MeshBasicMaterial({ color: flagColors[f] })
    );
    fg.position.set(bx - 2.2 + f * 1.1, by + 3.2, 16);
    propGroup.add(fg);
  }

  if (biome === 'sandstone-sunset') {
    const roofMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.75 });
    for (const [rx, rz] of [[18, 34], [19, -18]]) {
      const ry = getTerrainHeight(rx, rz, hasWater);
      const b = new THREE.Mesh(new THREE.BoxGeometry(4.5, 3.2, 4.5), roofMat);
      b.position.set(rx, ry + 1.6, rz);
      const d = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), accentMat);
      d.position.set(rx, ry + 3.2, rz);
      propGroup.add(b, d);
      boxes.push({ minX: rx - 2.25, maxX: rx + 2.25, minZ: rz - 2.25, maxZ: rz + 2.25 });
    }
  } else if (biome === 'savanna-dusk' || biome === 'granite-sunset') {
    const jx = getRouteX(28) + 6;
    const jy = getTerrainHeight(jx, 28, hasWater);
    const jeep = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 4.0), accentMat);
    jeep.position.set(jx, jy + 0.75, 28);
    propGroup.add(jeep);
    boxes.push({ minX: jx - 1.1, maxX: jx + 1.1, minZ: 28 - 2.0, maxZ: 28 + 2.0 });
  } else if (biome === 'canyon-park') {
    const fx = getRouteX(-12) + 7;
    const fy = getTerrainHeight(fx, -12, hasWater);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5, 4), accentMat);
    frame.position.set(fx, fy + 2.5, -12);
    propGroup.add(frame);
  }

  scene.add(propGroup);

  function updateProps(timeSec: number, playerX: number, playerZ: number) {
    // Wind-swayed grass tufts
    for (let i = 0; i < grassCount; i++) {
      const g = grassData[i];
      dummy.position.set(g.x, g.y + 0.25, g.z);
      dummy.rotation.set(Math.sin(timeSec * 2.2 + g.phase) * 0.14, g.phase, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      grassInst.setMatrixAt(i, dummy.matrix);
    }
    grassInst.instanceMatrix.needsUpdate = true;

    // Assign 4 real PointLights to the 4 nearest lamps
    const sorted = lampPositions
      .map((lp) => ({
        lp,
        d: (lp.x - playerX) ** 2 + (lp.z - playerZ) ** 2,
      }))
      .sort((a, b) => a.d - b.d);

    for (let i = 0; i < realLights.length; i++) {
      const target = sorted[i]?.lp;
      if (target) {
        realLights[i].position.set(target.x, target.y + 3.2, target.z);
      }
    }
  }

  return { colliders: { circles, boxes }, updateProps, disposables };
}
