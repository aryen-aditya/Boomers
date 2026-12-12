import * as THREE from 'three';
import type { LandmarkItem, LandmarkStyle } from '../types/game';
import { getTerrainHeight } from './terrain';

function createNumberBadge(num: number): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15,23,42,0.92)';
  ctx.beginPath();
  ctx.arc(32, 32, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#fde68a';
  ctx.font = '700 28px "Space Grotesk", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 32, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.25, 1.25, 1);
  sprite.position.set(0, 5.4, 0);
  return sprite;
}

function addHeroSilhouette(
  group: THREE.Group,
  style: LandmarkStyle,
  accent: THREE.Color
): { idlePart: THREE.Object3D; disposables: Array<{ dispose: () => void }> } {
  const disposables: Array<{ dispose: () => void }> = [];
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.84 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4a2d', roughness: 0.78 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  disposables.push(stoneMat, woodMat, accentMat);

  let idlePart: THREE.Object3D;

  if (style === 'ghat') {
    const dome = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.8, 4), accentMat);
    dome.position.y = 3.2;
    dome.rotation.y = Math.PI / 4;
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.6), stoneMat);
    base.position.y = 1.2;
    group.add(base, dome);
    idlePart = dome;
  } else if (style === 'tower') {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 1.4), stoneMat);
    leg.position.y = 1.9;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 2.4), accentMat);
    top.position.y = 3.9;
    group.add(leg, top);
    idlePart = top;
  } else if (style === 'glider') {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 2.8, 8), stoneMat);
    mast.position.y = 1.4;
    const wing = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 2.2, 12, 1, true, -Math.PI * 0.35, Math.PI * 0.7),
      accentMat
    );
    wing.rotation.z = Math.PI / 2;
    wing.position.y = 3.1;
    group.add(mast, wing);
    idlePart = wing;
  } else if (style === 'zipline') {
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), stoneMat);
    p1.position.set(-1.1, 1.9, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 0.35), stoneMat);
    p2.position.set(1.1, 1.9, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.3, 0.3), accentMat);
    bar.position.y = 3.8;
    group.add(p1, p2, bar);
    idlePart = bar;
  } else if (style === 'park') {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.16, 8, 20), accentMat);
    frame.position.y = 2.2;
    group.add(frame);
    idlePart = frame;
  } else if (style === 'bridge') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 2.2), woodMat);
    deck.position.y = 0.6;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 16, Math.PI), accentMat);
    arch.position.y = 0.7;
    group.add(deck, arch);
    idlePart = arch;
  } else if (style === 'palace') {
    const hall = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 2.4), stoneMat);
    hall.position.y = 1.2;
    const chhatri = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
      accentMat
    );
    chhatri.position.y = 2.3;
    group.add(hall, chhatri);
    idlePart = chhatri;
  } else if (style === 'arch') {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.0, 0.5), stoneMat);
    l.position.set(-1.2, 1.5, 0);
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.0, 0.5), stoneMat);
    r.position.set(1.2, 1.5, 0);
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 0.7), accentMat);
    top.position.y = 3.2;
    group.add(l, r, top);
    idlePart = top;
  } else {
    // safari watchtower
    const deck = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.25, 2.2), woodMat);
    deck.position.y = 2.2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.8, 1.1, 4), accentMat);
    roof.position.y = 3.4;
    roof.rotation.y = Math.PI / 4;
    group.add(deck, roof);
    idlePart = roof;
  }

  return { idlePart, disposables };
}

export interface LandmarkEntity {
  data: LandmarkItem;
  x: number;
  y: number;
  z: number;
  group: THREE.Group;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
  badge: THREE.Sprite;
  idlePart: THREE.Object3D;
}

export function buildLandmarks(
  scene: THREE.Scene,
  items: LandmarkItem[],
  accentHex: string,
  hasWater: boolean
): {
  entities: LandmarkEntity[];
  updateLandmarks: (
    timeSec: number,
    nearId: string | null,
    completedIds: Set<string>
  ) => void;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];
  const accent = new THREE.Color(accentHex || '#f59e0b');
  const emerald = new THREE.Color('#34d399');
  const entities: LandmarkEntity[] = [];

  const plazaGeo = new THREE.CylinderGeometry(2.4, 2.7, 0.18, 12);
  const plazaMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
  const ringGeo = new THREE.RingGeometry(2.55, 2.85, 32);
  const beamGeo = new THREE.CylinderGeometry(0.4, 0.85, 28, 12, 1, true);
  disposables.push(plazaGeo, plazaMat, ringGeo, beamGeo);

  for (const lm of items) {
    const y = getTerrainHeight(lm.x, lm.z, hasWater);
    const group = new THREE.Group();
    group.position.set(lm.x, y, lm.z);

    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.09;
    plaza.receiveShadow = true;
    group.add(plaza);

    const ringMat = new THREE.MeshBasicMaterial({
      color: accent,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    group.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 14;
    group.add(beam);

    const hero = addHeroSilhouette(group, lm.style, accent);
    const badge = createNumberBadge(lm.number);
    group.add(badge);

    scene.add(group);
    disposables.push(ringMat, beamMat, ...hero.disposables);

    entities.push({
      data: lm,
      x: lm.x,
      y,
      z: lm.z,
      group,
      ring,
      beam,
      badge,
      idlePart: hero.idlePart,
    });
  }

  function updateLandmarks(
    timeSec: number,
    nearId: string | null,
    completedIds: Set<string>
  ) {
    for (const ent of entities) {
      const isNear = nearId === ent.data.id;
      const isDone = completedIds.has(ent.data.id);
      const col = isDone ? emerald : accent;

      (ent.ring.material as THREE.MeshBasicMaterial).color.copy(col);
      (ent.beam.material as THREE.MeshBasicMaterial).color.copy(col);
      (ent.beam.material as THREE.MeshBasicMaterial).opacity = isNear
        ? 0.28
        : isDone
          ? 0.08
          : 0.16;

      const pulse = isNear ? 1.15 + Math.sin(timeSec * 6) * 0.12 : 1.0;
      ent.ring.scale.set(pulse, pulse, 1);

      ent.idlePart.rotation.y = Math.sin(timeSec * 0.9 + ent.data.number) * 0.15;
      ent.badge.position.y = 5.4 + Math.sin(timeSec * 2.4 + ent.data.number) * 0.16;
      const bScale = isNear ? 1.48 : 1.25;
      ent.badge.scale.set(bScale, bScale, 1);
    }
  }

  return { entities, updateLandmarks, disposables };
}
