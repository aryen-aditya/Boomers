import * as THREE from 'three';
import type { BiomeLook } from '../types/game';
import { getRouteX } from '../data/destinations';

export const WORLD_WIDTH = 65;
export const WORLD_LENGTH = 156;
export const WALK_BOUND_X = 30;
export const WALK_BOUND_Z = 74;

export function getTerrainHeight(
  x: number,
  z: number,
  hasWater: boolean
): number {
  const rx = getRouteX(z);
  const distFromRoad = Math.abs(x - rx);

  let h = 0;
  // Act 4: Final Landmark Terrace rise (z < -50)
  if (z < -50) {
    const t = Math.min(1, (-50 - z) / 14);
    h += t * t * (3 - 2 * t) * 1.35;
  }

  // Riverbed depression along west bank when biome has water
  if (hasWater && x < -9.5) {
    const bankT = Math.min(1, (-9.5 - x) / 4.5);
    h -= bankT * 0.65;
  }

  // Rolling hills outside the cobblestone corridor
  if (distFromRoad > 4.2) {
    const blend = Math.min(1, (distFromRoad - 4.2) / 6.5);
    const hill =
      Math.sin(x * 0.15) * Math.cos(z * 0.085) * 0.65 +
      Math.sin(x * 0.08 + z * 0.07) * 0.45;
    h += blend * Math.max(-0.22, hill);
  }

  return h;
}

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')!];
}

export function createProceduralNormalMap(
  anisotropy: number,
  repeatX = 12,
  repeatY = 24
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = 'rgb(128,128,255)';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const nx = 110 + (i % 36);
    const ny = 110 + ((i * 7) % 36);
    ctx.fillStyle = `rgb(${nx},${ny},255)`;
    ctx.fillRect(x, y, 4, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  return tex;
}

export function createStoneSlabTexture(
  baseHex: string,
  anisotropy: number
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256);
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);

  const base = new THREE.Color(baseHex);
  const r0 = Math.round(base.r * 255);
  const g0 = Math.round(base.g * 255);
  const b0 = Math.round(base.b * 255);

  const rows = 6;
  const cols = 4;
  const ch = 256 / rows;
  const cw = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const delta = ((r * 19 + col * 31) % 28) - 14;
      ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r0 + delta))}, ${Math.min(
        255,
        Math.max(0, g0 + delta)
      )}, ${Math.min(255, Math.max(0, b0 + delta))})`;
      ctx.beginPath();
      ctx.roundRect(col * cw + off + 3, r * ch + 3, cw - 6, ch - 6, 5);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 28);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  return tex;
}

export function buildTerrainAndPath(
  look: BiomeLook,
  hasWater: boolean,
  anisotropy: number
): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Dense smooth terrain mesh with splat-blended vertex colors + normal map
  const geo = new THREE.PlaneGeometry(WORLD_WIDTH, WORLD_LENGTH, 64, 128);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c1 = new THREE.Color(look.groundColor);
  const c2 = new THREE.Color(look.groundSecondary);
  const rock = new THREE.Color('#64748b');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getTerrainHeight(x, z, hasWater);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);
    const noise = 0.5 + 0.5 * Math.sin(x * 0.22 + z * 0.14);
    tmp.copy(c1).lerp(c2, noise);
    // Triplanar-style slope rock blend on steeper slopes
    if (ny < 0.92) {
      const slopeT = Math.min(1, (0.92 - ny) * 6);
      tmp.lerp(rock, slopeT);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const normalMap = createProceduralNormalMap(anisotropy, 16, 36);
  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.9,
    metalness: 0.03,
  });

  const terrainMesh = new THREE.Mesh(geo, groundMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);
  disposables.push(geo, normalMap, groundMat);

  // Winding stone-slab path using InstancedMesh for minimal draw calls
  const slabTex = createStoneSlabTexture(look.pathColor, anisotropy);
  const slabGeo = new THREE.BoxGeometry(5.6, 0.14, 3.25);
  const slabMat = new THREE.MeshStandardMaterial({
    map: slabTex,
    normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.82,
    metalness: 0.04,
  });

  const zSteps: number[] = [];
  for (let z = 68; z >= -68; z -= 3.0) {
    zSteps.push(z);
  }
  const pathInst = new THREE.InstancedMesh(slabGeo, slabMat, zSteps.length);
  pathInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  zSteps.forEach((z, idx) => {
    const x1 = getRouteX(z);
    const x2 = getRouteX(z - 3.0);
    const y1 = getTerrainHeight(x1, z, hasWater);
    const y2 = getTerrainHeight(x2, z - 3.0, hasWater);
    const dx = x2 - x1;
    const dy = y2 - y1;

    dummy.position.set((x1 + x2) / 2, (y1 + y2) / 2 + 0.06, z - 1.5);
    dummy.rotation.set(Math.atan2(dy, 3.0), Math.atan2(-dx, 3.0), 0);
    dummy.updateMatrix();
    pathInst.setMatrixAt(idx, dummy.matrix);
  });
  pathInst.instanceMatrix.needsUpdate = true;
  group.add(pathInst);

  // Arrival Plaza (z = 56) & Final Terrace (z = -62)
  const plazaGeo = new THREE.CylinderGeometry(8.5, 9.0, 0.18, 32);
  const plazaX = getRouteX(56);
  const plaza = new THREE.Mesh(plazaGeo, slabMat);
  plaza.position.set(plazaX, getTerrainHeight(plazaX, 56, hasWater) + 0.08, 56);
  plaza.receiveShadow = true;

  const terraceGeo = new THREE.CylinderGeometry(9.5, 10.2, 0.3, 32);
  const terraceX = getRouteX(-62);
  const terrace = new THREE.Mesh(terraceGeo, slabMat);
  terrace.position.set(
    terraceX,
    getTerrainHeight(terraceX, -62, hasWater) + 0.15,
    -62
  );
  terrace.receiveShadow = true;

  group.add(plaza, terrace);
  disposables.push(slabTex, slabGeo, slabMat, plazaGeo, terraceGeo);

  return { group, disposables };
}
