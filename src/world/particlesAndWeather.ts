import * as THREE from 'three';
import type { ParticleKind, QualityTier } from '../types/game';
import { getParticleCountForTier } from '../utils/qualityManager';
import { WORLD_WIDTH, WORLD_LENGTH } from './terrain';

function createSoftSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

export function buildParticlesAndWeather(
  scene: THREE.Scene,
  particleType: ParticleKind,
  tier: QualityTier
): {
  triggerConfetti: (x: number, y: number, z: number) => void;
  spawnPuff: (x: number, y: number, z: number) => void;
  updateParticles: (dt: number, timeSec: number) => { flash: number; shake: number };
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const spriteTex = createSoftSpriteTexture();
  disposables.push(spriteTex);

  const count = getParticleCountForTier(tier);
  const posArr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    posArr[i * 3] = (Math.random() - 0.5) * WORLD_WIDTH;
    posArr[i * 3 + 1] = Math.random() * 20;
    posArr[i * 3 + 2] = (Math.random() - 0.5) * WORLD_LENGTH;
  }

  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));

  const colorMap: Record<ParticleKind, string> = {
    embers: '#fb923c',
    sparks: '#f97316',
    fireflies: '#fde047',
    rain: '#7dd3fc',
    leaves: '#4ade80',
    dust: '#fcd34d',
    clouds: '#f8fafc',
    snow: '#ffffff',
  };

  const weatherMat = new THREE.PointsMaterial({
    map: spriteTex,
    color: colorMap[particleType],
    size: particleType === 'clouds' ? 1.4 : particleType === 'rain' ? 0.35 : 0.45,
    transparent: true,
    opacity: particleType === 'clouds' ? 0.32 : 0.8,
    depthWrite: false,
    blending:
      particleType === 'embers' ||
      particleType === 'sparks' ||
      particleType === 'fireflies'
        ? THREE.AdditiveBlending
        : THREE.NormalBlending,
  });

  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  scene.add(weatherPoints);
  disposables.push(weatherGeo, weatherMat);

  // Confetti burst pool (with light flash + camera shake)
  const confCount = 160;
  const confArr = new Float32Array(confCount * 3);
  const confVel: Array<{ vx: number; vy: number; vz: number; life: number }> = [];
  for (let i = 0; i < confCount; i++) {
    confArr[i * 3 + 1] = -80;
    confVel.push({ vx: 0, vy: 0, vz: 0, life: 0 });
  }
  const confGeo = new THREE.BufferGeometry();
  confGeo.setAttribute('position', new THREE.BufferAttribute(confArr, 3));
  const confMat = new THREE.PointsMaterial({
    map: spriteTex,
    color: '#fbbf24',
    size: 0.7,
    transparent: true,
    depthWrite: false,
  });
  const confPoints = new THREE.Points(confGeo, confMat);
  scene.add(confPoints);
  disposables.push(confGeo, confMat);

  // Footstep / landing dust puffs
  const puffCount = 24;
  const puffArr = new Float32Array(puffCount * 3);
  const puffLife = new Float32Array(puffCount);
  for (let i = 0; i < puffCount; i++) puffArr[i * 3 + 1] = -80;
  const puffGeo = new THREE.BufferGeometry();
  puffGeo.setAttribute('position', new THREE.BufferAttribute(puffArr, 3));
  const puffMat = new THREE.PointsMaterial({
    map: spriteTex,
    color: '#cbd5e1',
    size: 0.55,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const puffPoints = new THREE.Points(puffGeo, puffMat);
  scene.add(puffPoints);
  disposables.push(puffGeo, puffMat);

  let puffIdx = 0;
  let flashTimer = 0;
  let shakeTimer = 0;

  function triggerConfetti(x: number, y: number, z: number) {
    flashTimer = 0.6;
    shakeTimer = 0.5;
    for (let i = 0; i < confCount; i++) {
      confArr[i * 3] = x + (Math.random() - 0.5) * 2;
      confArr[i * 3 + 1] = y + 2.5 + Math.random();
      confArr[i * 3 + 2] = z + (Math.random() - 0.5) * 2;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 8;
      confVel[i] = {
        vx: Math.cos(a) * sp,
        vy: 6 + Math.random() * 8,
        vz: Math.sin(a) * sp,
        life: 2.5 + Math.random(),
      };
    }
    confGeo.attributes.position.needsUpdate = true;
  }

  function spawnPuff(x: number, y: number, z: number) {
    puffIdx = (puffIdx + 1) % puffCount;
    puffArr[puffIdx * 3] = x + (Math.random() - 0.5) * 0.4;
    puffArr[puffIdx * 3 + 1] = y + 0.2;
    puffArr[puffIdx * 3 + 2] = z + (Math.random() - 0.5) * 0.4;
    puffLife[puffIdx] = 0.45;
    puffGeo.attributes.position.needsUpdate = true;
  }

  function updateParticles(dt: number, timeSec: number) {
    const windX = Math.sin(timeSec * 0.4) * 0.8 + 0.4;
    const rising =
      particleType === 'embers' ||
      particleType === 'sparks' ||
      particleType === 'fireflies';
    const fallSpeed =
      particleType === 'rain' ? 16 : particleType === 'clouds' ? 0.6 : 2.1;

    for (let i = 0; i < count; i++) {
      const ix = i * 3;
      if (rising) {
        posArr[ix + 1] += dt * 1.4;
        posArr[ix] += (windX + Math.sin(timeSec + i) * 0.4) * dt;
        if (posArr[ix + 1] > 20) posArr[ix + 1] = 0.2;
      } else {
        posArr[ix + 1] -= dt * fallSpeed;
        posArr[ix] += windX * dt;
        if (posArr[ix + 1] < 0) posArr[ix + 1] = 20;
      }
      if (posArr[ix] > WORLD_WIDTH / 2) posArr[ix] = -WORLD_WIDTH / 2;
      if (posArr[ix] < -WORLD_WIDTH / 2) posArr[ix] = WORLD_WIDTH / 2;
    }
    weatherGeo.attributes.position.needsUpdate = true;

    let confDirty = false;
    for (let i = 0; i < confCount; i++) {
      const v = confVel[i];
      if (v.life <= 0) continue;
      confDirty = true;
      v.life -= dt;
      v.vy -= 12 * dt;
      confArr[i * 3] += v.vx * dt;
      confArr[i * 3 + 1] += v.vy * dt;
      confArr[i * 3 + 2] += v.vz * dt;
      if (v.life <= 0) confArr[i * 3 + 1] = -80;
    }
    if (confDirty) confGeo.attributes.position.needsUpdate = true;

    let puffDirty = false;
    for (let i = 0; i < puffCount; i++) {
      if (puffLife[i] <= 0) continue;
      puffDirty = true;
      puffLife[i] -= dt;
      puffArr[i * 3 + 1] += dt * 0.7;
      if (puffLife[i] <= 0) puffArr[i * 3 + 1] = -80;
    }
    if (puffDirty) puffGeo.attributes.position.needsUpdate = true;

    flashTimer = Math.max(0, flashTimer - dt);
    shakeTimer = Math.max(0, shakeTimer - dt);
    return {
      flash: flashTimer > 0 ? flashTimer / 0.6 : 0,
      shake: shakeTimer > 0 ? (shakeTimer / 0.5) * 0.35 : 0,
    };
  }

  return { triggerConfetti, spawnPuff, updateParticles, disposables };
}
