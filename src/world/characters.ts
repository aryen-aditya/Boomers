import * as THREE from 'three';
import { getRouteX } from '../data/destinations';
import { WALK_BOUND_X, WALK_BOUND_Z } from './terrain';
import { getWalkableHeight } from './physics';

import type { ItemKind } from '../types/game';

export interface PlayerAvatarHandle {
  root: THREE.Group;
  rig: THREE.Group;
  chest: THREE.Group;
  headPivot: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  outfitMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial;
  weaponAnchor: THREE.Group;
  weaponMeshes: Partial<Record<ItemKind, THREE.Group>>;
  currentWeapon: ItemKind | null;
  waveTimer: number;
  disposables: Array<{ dispose: () => void }>;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getContactShadowTex(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  sharedShadowTex = new THREE.CanvasTexture(c);
  return sharedShadowTex;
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
  const outfitMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.58,
    metalness: 0.05,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#f2c69c',
    roughness: 0.62,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    roughness: 0.78,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    roughness: 0.55,
  });
  const outlineMat = new THREE.MeshBasicMaterial({
    color: '#0f172a',
    side: THREE.BackSide,
  });
  disposables.push(outfitMat, skinMat, trouserMat, shoeMat, outlineMat);

  // Soft contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.25, 1.25);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: getContactShadowTex(),
    transparent: true,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);
  disposables.push(shadowGeo, shadowMat);

  // Coloured ground ring
  const ringGeo = new THREE.RingGeometry(0.55, 0.7, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  root.add(ring);
  disposables.push(ringGeo, ringMat);

  // Pelvis / Hips
  const pelvisGeo = new THREE.CapsuleGeometry(0.18, 0.14, 6, 12);
  const pelvis = new THREE.Mesh(pelvisGeo, trouserMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.position.y = 0.86;
  rig.add(pelvis);
  disposables.push(pelvisGeo);

  // Tapered Chest / Jacket
  const chest = new THREE.Group();
  chest.position.y = 0.92;
  rig.add(chest);

  const torsoGeo = new THREE.CylinderGeometry(0.24, 0.19, 0.54, 16);
  const torso = new THREE.Mesh(torsoGeo, outfitMat);
  torso.position.y = 0.27;
  torso.castShadow = true;
  const torsoOut = new THREE.Mesh(torsoGeo, outlineMat);
  torsoOut.scale.setScalar(1.05);
  torso.add(torsoOut);
  chest.add(torso);
  disposables.push(torsoGeo);

  // Jacket collar + explorer backpack with straps
  const collarGeo = new THREE.TorusGeometry(0.13, 0.04, 8, 16);
  const collarMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.54;
  chest.add(collar);

  const packGeo = new THREE.BoxGeometry(0.32, 0.38, 0.16);
  const pack = new THREE.Mesh(packGeo, trouserMat);
  pack.position.set(0, 0.28, -0.22);
  pack.castShadow = true;
  chest.add(pack);
  disposables.push(collarGeo, collarMat, packGeo);

  // Neck & Sculpted Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.58, 0);
  chest.add(headPivot);

  const neckGeo = new THREE.CylinderGeometry(0.065, 0.08, 0.12, 10);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.03;
  headPivot.add(neck);

  const headGeo = new THREE.SphereGeometry(0.21, 20, 16);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.21;
  head.scale.set(0.95, 1.05, 0.98);
  head.castShadow = true;
  const headOut = new THREE.Mesh(headGeo, outlineMat);
  headOut.scale.setScalar(1.045);
  head.add(headOut);
  headPivot.add(head);
  disposables.push(neckGeo, headGeo);

  // Subtle nose, ears & blinking eyes
  const noseGeo = new THREE.ConeGeometry(0.028, 0.065, 6);
  const nose = new THREE.Mesh(noseGeo, skinMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.2, 0.205);
  headPivot.add(nose);

  const earGeo = new THREE.SphereGeometry(0.04, 8, 8);
  const lEar = new THREE.Mesh(earGeo, skinMat);
  lEar.position.set(-0.2, 0.21, 0);
  const rEar = new THREE.Mesh(earGeo, skinMat);
  rEar.position.set(0.2, 0.21, 0);
  headPivot.add(lEar, rEar);

  const eyeGeo = new THREE.SphereGeometry(0.022, 8, 8);
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.072, 0.23, 0.185);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.072, 0.23, 0.185);
  headPivot.add(leftEye, rightEye);
  disposables.push(noseGeo, earGeo, eyeGeo, eyeMat);

  // Sculpted hair + explorer cap brim
  const hairGeo = new THREE.SphereGeometry(
    0.222,
    18,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.56
  );
  const hairMat = new THREE.MeshStandardMaterial({
    color: variant % 2 === 0 ? '#1c1917' : '#3b2417',
    roughness: 0.75,
  });
  const hair = new THREE.Mesh(hairGeo, hairMat);
  hair.position.y = 0.23;
  hair.rotation.x = -0.16;
  headPivot.add(hair);

  const brimGeo = new THREE.CylinderGeometry(
    0.22,
    0.22,
    0.035,
    14,
    1,
    false,
    -Math.PI * 0.38,
    Math.PI * 0.76
  );
  const brim = new THREE.Mesh(brimGeo, outfitMat);
  brim.position.set(0, 0.28, 0.07);
  headPivot.add(brim);
  disposables.push(hairGeo, hairMat, brimGeo);

  // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand)
  const upperArmGeo = new THREE.CapsuleGeometry(0.062, 0.2, 5, 10);
  const foreArmGeo = new THREE.CapsuleGeometry(0.052, 0.19, 5, 10);
  const handGeo = new THREE.SphereGeometry(0.055, 10, 8);
  disposables.push(upperArmGeo, foreArmGeo, handGeo);

  function makeArm(side: number) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.28, 0.48, 0);
    chest.add(shoulder);

    const upper = new THREE.Mesh(upperArmGeo, outfitMat);
    upper.position.y = -0.13;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.26, 0);
    shoulder.add(elbow);

    const lower = new THREE.Mesh(foreArmGeo, skinMat);
    lower.position.y = -0.12;
    lower.castShadow = true;
    elbow.add(lower);

    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.y = -0.23;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Shoe)
  const thighGeo = new THREE.CapsuleGeometry(0.084, 0.25, 5, 10);
  const shinGeo = new THREE.CapsuleGeometry(0.07, 0.25, 5, 10);
  const shoeGeo = new THREE.BoxGeometry(0.15, 0.1, 0.27);
  disposables.push(thighGeo, shinGeo, shoeGeo);

  function makeLeg(side: number) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.125, 0.82, 0);
    rig.add(hip);

    const thigh = new THREE.Mesh(thighGeo, trouserMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.36, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(shinGeo, trouserMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.39, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Weapon-in-hand anchor mounted on right hand
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0, -0.23, 0.08);
  rightArm.elbow.add(weaponAnchor);

  const weaponMeshes: Partial<Record<ItemKind, THREE.Group>> = {};

  // Bonk Bat (tapered wood bat + leather grip + brass ring)
  const batGroup = new THREE.Group();
  const batGripGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.24, 10);
  const batGripMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
  const batBarrelGeo = new THREE.CylinderGeometry(0.068, 0.036, 0.62, 12);
  const batBarrelMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.55, metalness: 0.08 });
  const batGrip = new THREE.Mesh(batGripGeo, batGripMat);
  batGrip.rotation.x = Math.PI / 2.2;
  batGrip.position.set(0, 0.02, 0.12);
  const batBarrel = new THREE.Mesh(batBarrelGeo, batBarrelMat);
  batBarrel.rotation.x = Math.PI / 2.2;
  batBarrel.position.set(0, 0.12, 0.52);
  batBarrel.castShadow = true;
  batGroup.add(batGrip, batBarrel);
  batGroup.visible = false;
  weaponAnchor.add(batGroup);
  weaponMeshes.bat = batGroup;
  disposables.push(batGripGeo, batGripMat, batBarrelGeo, batBarrelMat);

  // Helper for sleek stylized guns
  function makeGunMesh(bodyColor: string, glowColor: string, length: number, barrelRadius: number) {
    const g = new THREE.Group();
    const bodyGeo = new THREE.BoxGeometry(0.11, 0.13, length);
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.35, metalness: 0.55 });
    const gripGeo = new THREE.BoxGeometry(0.08, 0.18, 0.09);
    const gripMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
    const tipGeo = new THREE.CylinderGeometry(barrelRadius, barrelRadius, 0.08, 10);
    const tipMat = new THREE.MeshStandardMaterial({
      color: glowColor,
      emissive: glowColor,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0.04, length * 0.45);
    body.castShadow = true;
    const grip = new THREE.Mesh(gripGeo, gripMat);
    grip.position.set(0, -0.07, 0.06);
    grip.rotation.x = 0.2;
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.04, length + 0.02);
    g.add(body, grip, tip);
    g.visible = false;
    weaponAnchor.add(g);
    disposables.push(bodyGeo, bodyMat, gripGeo, gripMat, tipGeo, tipMat);
    return g;
  }

  weaponMeshes.pistol = makeGunMesh('#334155', '#38bdf8', 0.42, 0.045);
  weaponMeshes.smg = makeGunMesh('#4c1d95', '#c084fc', 0.36, 0.038);
  weaponMeshes.shotgun = makeGunMesh('#78350f', '#fbbf24', 0.54, 0.062);

  return {
    root,
    rig,
    chest,
    headPivot,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftEye,
    rightEye,
    outfitMat,
    ringMat,
    weaponAnchor,
    weaponMeshes,
    currentWeapon: null,
    waveTimer: 2.0,
    disposables,
  };
}

export function setAvatarWeapon(
  avatar: PlayerAvatarHandle,
  kind: ItemKind | null
): void {
  if (avatar.currentWeapon === kind) return;
  avatar.currentWeapon = kind;
  for (const [k, mesh] of Object.entries(avatar.weaponMeshes)) {
    if (mesh) mesh.visible = k === kind;
  }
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

  const blinkPhase = timeSec % 3.5;
  const eyeScaleY = blinkPhase > 3.35 ? 0.15 : 1.0;
  avatar.leftEye.scale.y = eyeScaleY;
  avatar.rightEye.scale.y = eyeScaleY;

  if (!grounded) {
    const stretch = 1 + Math.min(0.14, Math.abs(vy) * 0.015);
    avatar.rig.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    avatar.leftHip.rotation.x = 0.35;
    avatar.leftKnee.rotation.x = 0.55;
    avatar.rightHip.rotation.x = -0.35;
    avatar.rightKnee.rotation.x = 0.4;
    avatar.leftShoulder.rotation.x = -0.55;
    avatar.rightShoulder.rotation.x = -0.55;
    return;
  }

  avatar.rig.scale.lerp(new THREE.Vector3(1, 1, 1), 0.25);

  if (speed > 0.4) {
    const freq = Math.min(15, 6 + speed * 0.68);
    const t = timeSec * freq;
    const swing = Math.sin(t) * 0.62;
    avatar.leftHip.rotation.x = swing;
    avatar.leftKnee.rotation.x = Math.max(0, -Math.sin(t - 0.45)) * 0.72;
    avatar.rightHip.rotation.x = -swing;
    avatar.rightKnee.rotation.x = Math.max(0, Math.sin(t - 0.45)) * 0.72;

    avatar.leftShoulder.rotation.x = -swing * 0.75;
    avatar.leftElbow.rotation.x = -0.45;
    avatar.rightShoulder.rotation.x =
      avatar.waveTimer > 0 ? -2.4 + Math.sin(timeSec * 12) * 0.4 : swing * 0.75;
    avatar.rightElbow.rotation.x = -0.45;

    avatar.rig.position.y = Math.abs(Math.sin(t)) * 0.07;
    avatar.chest.rotation.x = Math.min(0.14, speed * 0.01);
    avatar.chest.rotation.y = Math.sin(t) * 0.08;
    avatar.headPivot.rotation.y = -avatar.chest.rotation.y * 0.6;
  } else {
    avatar.leftHip.rotation.x = 0;
    avatar.leftKnee.rotation.x = 0;
    avatar.rightHip.rotation.x = 0;
    avatar.rightKnee.rotation.x = 0;
    avatar.leftShoulder.rotation.x = Math.sin(timeSec * 1.8) * 0.04;
    avatar.leftElbow.rotation.x = -0.18;
    avatar.rightShoulder.rotation.x =
      avatar.waveTimer > 0
        ? -2.4 + Math.sin(timeSec * 12) * 0.4
        : -Math.sin(timeSec * 1.8) * 0.04;
    avatar.rightElbow.rotation.x = -0.18;

    avatar.rig.position.y = Math.sin(timeSec * 2.2) * 0.022;
    avatar.chest.rotation.x = 0;
    avatar.chest.rotation.y = Math.sin(timeSec * 0.9) * 0.03;
    avatar.headPivot.rotation.y = Math.sin(timeSec * 0.7) * 0.14;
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
  const torsoGeo = new THREE.CylinderGeometry(0.2, 0.16, 0.64, 10);
  const headGeo = new THREE.SphereGeometry(0.19, 10, 8);
  const legGeo = new THREE.CapsuleGeometry(0.075, 0.45, 4, 6);
  const npcMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.8 });
  const headMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.75 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85 });

  const bodyInst = new THREE.InstancedMesh(torsoGeo, npcMat, count);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, count);
  const legInst = new THREE.InstancedMesh(legGeo, legMat, count);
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

  scene.add(bodyInst, headInst, legInst);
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

      const y = getWalkableHeight(n.x, n.z, hasWater);
      const bob = Math.abs(Math.sin(timeSec * 6 + n.phase)) * 0.04;
      const rotY = Math.atan2(dx, dz);

      dummy.position.set(n.x, y + 0.34, n.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.updateMatrix();
      legInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(n.x, y + 0.98 + bob, n.z);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(n.x, y + 1.52 + bob, n.z);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);
    }
    legInst.instanceMatrix.needsUpdate = true;
    bodyInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
  }

  return {
    updateNpcs,
    disposables: [torsoGeo, headGeo, legGeo, npcMat, headMat, legMat],
  };
}
