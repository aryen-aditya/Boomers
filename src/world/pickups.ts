import * as THREE from 'three';
import type { ItemKind, WorldPickup } from '../types/game';

export interface PickupVisual {
  id: string;
  group: THREE.Group;
  body: THREE.Object3D;
  ring: THREE.Mesh;
  baseY: number;
  kind: ItemKind;
}

function buildItemMesh(kind: ItemKind): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === 'medkit') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.44, 0.48),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.1 })
    );
    box.castShadow = true;
    const crossA = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.09, 0.51),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.4 })
    );
    const crossB = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.28, 0.51),
      new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.4 })
    );
    const handle = new THREE.Mesh(
      new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 })
    );
    handle.position.y = 0.22;
    g.add(box, crossA, crossB, handle);
  } else if (kind === 'bandage') {
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.38, 16),
      new THREE.MeshStandardMaterial({ color: '#ecfdf5', roughness: 0.55 })
    );
    roll.rotation.z = Math.PI / 2;
    roll.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.23, 0.1, 16),
      new THREE.MeshStandardMaterial({ color: '#10b981', emissive: '#047857', emissiveIntensity: 0.45 })
    );
    stripe.rotation.z = Math.PI / 2;
    g.add(roll, stripe);
  } else if (kind === 'bat') {
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.045, 1.05, 10),
      new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.45, metalness: 0.05 })
    );
    shaft.rotation.z = 0.55;
    shaft.castShadow = true;
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.052, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 })
    );
    grip.position.set(0.2, -0.32, 0);
    grip.rotation.z = 0.55;
    g.add(shaft, grip);
  } else if (kind === 'smg') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.2, 0.18),
      new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 0.3, metalness: 0.55 })
    );
    body.position.y = 0.08;
    body.castShadow = true;
    const mag = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.34, 0.12),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 })
    );
    mag.position.set(0.05, -0.14, 0);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: '#7c3aed', emissive: '#5b21b6', emissiveIntensity: 0.5 })
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.42, 0.09, 0);
    g.add(body, mag, barrel);
  } else if (kind === 'shotgun') {
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.17, 0.19),
      new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.32, metalness: 0.5 })
    );
    stock.position.y = 0.08;
    stock.castShadow = true;
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.22),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 })
    );
    pump.position.set(0.2, -0.02, 0);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.38, 12),
      new THREE.MeshStandardMaterial({ color: '#f43f5e', emissive: '#be123c', emissiveIntensity: 0.45 })
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(0.55, 0.1, 0);
    g.add(stock, pump, barrel);
  } else {
    // Stylized blaster / pistol
    const slide = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.18, 0.16),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.28, metalness: 0.65 })
    );
    slide.position.y = 0.1;
    slide.castShadow = true;
    const grip = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.3, 0.14),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.2 })
    );
    grip.position.set(-0.14, -0.1, 0);
    grip.rotation.z = 0.22;
    const muzzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', emissive: '#0284c7', emissiveIntensity: 0.6 })
    );
    muzzle.rotation.z = Math.PI / 2;
    muzzle.position.set(0.32, 0.1, 0);
    g.add(slide, grip, muzzle);
  }
  return g;
}

const RING_COLORS: Record<ItemKind, string> = {
  medkit: '#fb7185',
  bandage: '#34d399',
  bat: '#fbbf24',
  pistol: '#38bdf8',
  smg: '#a78bfa',
  shotgun: '#f43f5e',
};

export function createPickupVisual(
  pickup: WorldPickup,
  groundY: number
): PickupVisual {
  const group = new THREE.Group();
  group.position.set(pickup.x, groundY, pickup.z);

  const ringMat = new THREE.MeshBasicMaterial({
    color: RING_COLORS[pickup.kind],
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  const body = buildItemMesh(pickup.kind);
  body.position.y = 0.85;
  group.add(body);

  return {
    id: pickup.id,
    group,
    body,
    ring,
    baseY: groundY,
    kind: pickup.kind,
  };
}

export function disposePickupVisual(vis: PickupVisual): void {
  vis.group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}
