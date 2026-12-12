import * as THREE from 'three';
import { getRouteX } from '../data/destinations';
import { getTerrainHeight, WALK_BOUND_X, WALK_BOUND_Z } from './terrain';

export interface PlayerAvatarHandle {
  root: THREE.Group;
  rig: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  waveTimer: number;
  disposables: Array<{ dispose: () => void }>;
}

export function createToonPlayerAvatar(
  colorHex: string,
  variant = 0
): PlayerAvatarHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const color = new THREE.Color(colorHex);
  const outfitMat = new THREE.MeshToonMaterial({ color });
  const skinMat = new THREE.MeshToonMaterial({ color: '#f5cfa0' });
  const pantsMat = new THREE.MeshToonMaterial({ color: '#1e293b' });
  const outlineMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    side: THREE.BackSide,
  });
  disposables.push(outfitMat, skinMat, pantsMat, outlineMat);

  // Coloured ground ring
  const ringGeo = new THREE.RingGeometry(0.55, 0.72, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  root.add(ring);
  disposables.push(ringGeo, ringMat);

  // Torso + outline
  const torsoGeo = new THREE.CapsuleGeometry(0.24, 0.42, 6, 12);
  const torso = new THREE.Mesh(torsoGeo, outfitMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  const torsoOut = new THREE.Mesh(torsoGeo, outlineMat);
  torsoOut.scale.setScalar(1.07);
  torso.add(torsoOut);
  rig.add(torso);
  disposables.push(torsoGeo);

  // Head + outline + blinking eyes + variant cap/hair
  const headGeo = new THREE.SphereGeometry(0.24, 16, 14);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 1.72;
  head.castShadow = true;
  const headOut = new THREE.Mesh(headGeo, outlineMat);
  headOut.scale.setScalar(1.07);
  head.add(headOut);
  rig.add(head);
  disposables.push(headGeo);

  const eyeGeo = new THREE.SphereGeometry(0.028, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.08, 1.74, 0.22);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.08, 1.74, 0.22);
  rig.add(leftEye, rightEye);
  disposables.push(eyeGeo, eyeMat);

  const hairGeo = new THREE.SphereGeometry(
    0.255,
    14,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.55
  );
  const hairMat = new THREE.MeshToonMaterial({
    color: variant % 2 === 0 ? '#1c1917' : '#3b2417',
  });
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.y = 1.75;
  hair.rotation.x = -0.15;
  rig.add(hair);
  disposables.push(hairGeo, hairMat);

  // Backpack accessory
  const packGeo = new THREE.BoxGeometry(0.32, 0.38, 0.16);
  const pack = new THREE.Mesh(packGeo, pantsMat);
  pack.position.set(0, 1.14, -0.24);
  rig.add(pack);
  disposables.push(packGeo);

  // Articulated limbs
  const limbGeo = new THREE.CapsuleGeometry(0.075, 0.36, 4, 8);
  disposables.push(limbGeo);

  function makeLimb(x: number, y: number, mat: THREE.Material): THREE.Group {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(limbGeo, mat);
    mesh.position.y = -0.22;
    mesh.castShadow = true;
    pivot.add(mesh);
    rig.add(pivot);
    return pivot;
  }

  const leftArm = makeLimb(-0.32, 1.38, outfitMat);
  const rightArm = makeLimb(0.32, 1.38, outfitMat);
  const leftLeg = makeLimb(-0.13, 0.78, pantsMat);
  const rightLeg = makeLimb(0.13, 0.78, pantsMat);

  return {
    root,
    rig,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftEye,
    rightEye,
    waveTimer: 2.0,
    disposables,
  };
}

export function animateToonAvatar(
  avatar: PlayerAvatarHandle,
  dt: number,
  timeSec: number,
  speed: number,
  vy: number,
  grounded: boolean
): void {
  if (avatar.waveTimer > 0) avatar.waveTimer = Math.max(0, avatar.waveTimer - dt);

  // Blinking eyes every ~3.5 s
  const blinkPhase = timeSec % 3.5;
  const eyeScaleY = blinkPhase > 3.35 ? 0.15 : 1.0;
  avatar.leftEye.scale.y = eyeScaleY;
  avatar.rightEye.scale.y = eyeScaleY;

  if (!grounded) {
    const stretch = 1 + Math.min(0.14, Math.abs(vy) * 0.015);
    avatar.rig.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    avatar.leftLeg.rotation.x = 0.35;
    avatar.rightLeg.rotation.x = -0.35;
    avatar.leftArm.rotation.x = -0.5;
    avatar.rightArm.rotation.x = -0.5;
    return;
  }

  avatar.rig.scale.lerp(new THREE.Vector3(1, 1, 1), 0.25);

  if (speed > 0.4) {
    const freq = Math.min(14, 6 + speed * 0.65);
    const swing = Math.sin(timeSec * freq) * 0.65;
    avatar.leftLeg.rotation.x = swing;
    avatar.rightLeg.rotation.x = -swing;
    avatar.leftArm.rotation.x = -swing * 0.75;
    avatar.rightArm.rotation.x =
      avatar.waveTimer > 0 ? -2.4 + Math.sin(timeSec * 12) * 0.4 : swing * 0.75;
    avatar.rig.position.y = Math.abs(Math.sin(timeSec * freq)) * 0.08;
    avatar.rig.rotation.x = Math.min(0.12, speed * 0.01);
  } else {
    avatar.leftLeg.rotation.x = 0;
    avatar.rightLeg.rotation.x = 0;
    avatar.leftArm.rotation.x = Math.sin(timeSec * 2) * 0.05;
    avatar.rightArm.rotation.x =
      avatar.waveTimer > 0 ? -2.4 + Math.sin(timeSec * 12) * 0.4 : -Math.sin(timeSec * 2) * 0.05;
    avatar.rig.position.y = Math.sin(timeSec * 2.2) * 0.025;
    avatar.rig.rotation.x = 0;
  }
}

// 14 muted, unlabeled, GPU-instanced wandering NPCs
export function buildInstancedNpcs(
  scene: THREE.Scene,
  hasWater: boolean
): {
  updateNpcs: (dt: number, timeSec: number, playerX: number, playerZ: number) => void;
  disposables: Array<{ dispose: () => void }>;
} {
  const count = 14;
  const bodyGeo = new THREE.CapsuleGeometry(0.22, 0.72, 4, 8);
  const headGeo = new THREE.SphereGeometry(0.21, 10, 8);
  const npcMat = new THREE.MeshToonMaterial({ color: '#64748b' });
  const headMat = new THREE.MeshToonMaterial({ color: '#cbd5e1' });

  const bodyInst = new THREE.InstancedMesh(bodyGeo, npcMat, count);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, count);
  bodyInst.castShadow = true;

  const npcs = Array.from({ length: count }, (_, i) => {
    const zStart = 58 - (i / count) * 116;
    const zEnd = Math.max(-64, Math.min(64, zStart + (i % 2 === 0 ? -18 : 18)));
    const xOff = ((i % 3) - 1) * 2.0;
    return {
      x: getRouteX(zStart) + xOff,
      z: zStart,
      zA: zStart,
      zB: zEnd,
      xOff,
      forward: true,
      speed: 1.5 + (i % 4) * 0.3,
      phase: i * 0.6,
    };
  });

  scene.add(bodyInst, headInst);
  const dummy = new THREE.Object3D();

  function updateNpcs(dt: number, timeSec: number, playerX: number, playerZ: number) {
    for (let i = 0; i < count; i++) {
      const n = npcs[i];
      const tz = n.forward ? n.zB : n.zA;
      const tx = getRouteX(tz) + n.xOff;
      let dx = tx - n.x;
      let dz = tz - n.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 1.0) {
        n.forward = !n.forward;
      } else {
        dx /= dist;
        dz /= dist;
        const pd = Math.hypot(n.x - playerX, n.z - playerZ);
        if (pd > 1.8) {
          if (pd < 3.4) {
            dx += (n.x - playerX) / pd;
            dz += (n.z - playerZ) / pd;
          }
          const mag = Math.hypot(dx, dz) || 1;
          n.x = Math.max(-WALK_BOUND_X, Math.min(WALK_BOUND_X, n.x + (dx / mag) * n.speed * dt));
          n.z = Math.max(-WALK_BOUND_Z, Math.min(WALK_BOUND_Z, n.z + (dz / mag) * n.speed * dt));
        }
      }

      const y = getTerrainHeight(n.x, n.z, hasWater);
      const bob = Math.abs(Math.sin(timeSec * 6 + n.phase)) * 0.05;

      dummy.position.set(n.x, y + 0.72 + bob, n.z);
      dummy.rotation.set(0, Math.atan2(dx, dz), 0);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(n.x, y + 1.48 + bob, n.z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
    }
    bodyInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
  }

  return {
    updateNpcs,
    disposables: [bodyGeo, headGeo, npcMat, headMat],
  };
}
