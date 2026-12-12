import * as THREE from 'three';
import type { BiomeId, BiomeLook } from '../types/game';
import { WORLD_LENGTH } from './terrain';

const WATER_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec3 p = position;
    p.z += sin(p.x * 0.6 + uTime * 2.2) * 0.05 + cos(p.y * 0.4 + uTime * 1.7) * 0.04;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uShallow;
  uniform vec3 uDeep;
  uniform vec3 uSky;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float depthT = clamp(1.0 - vUv.x, 0.0, 1.0);
    vec3 baseCol = mix(uShallow, uDeep, depthT);

    // Animated ripples & flow streaks
    float wave1 = sin(vWorldPos.z * 0.9 - uTime * 2.4 + vWorldPos.x * 0.5);
    float wave2 = cos(vWorldPos.z * 1.5 - uTime * 3.1 - vWorldPos.x * 0.8);
    vec3 n = normalize(vec3((wave1 + wave2) * 0.08, 1.0, (wave1 - wave2) * 0.08));

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
    vec3 col = mix(baseCol, uSky, fresnel * 0.62);

    // Sun glints
    vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 64.0);
    col += uSunColor * spec * 1.1;

    // Shoreline foam along east edge (vUv.x > 0.88)
    float foamNoise = 0.5 + 0.5 * sin(vWorldPos.z * 2.3 + uTime * 3.0);
    float foam = smoothstep(0.86, 0.98, vUv.x) * (0.45 + 0.55 * foamNoise);
    col = mix(col, vec3(0.95, 0.98, 1.0), foam * 0.65);

    // Flow streaks
    float streak = smoothstep(0.75, 0.98, sin(vWorldPos.x * 1.8 + vWorldPos.z * 0.3 - uTime * 2.0));
    col += vec3(0.12) * streak * (1.0 - depthT * 0.5);

    gl_FragColor = vec4(col, 0.92);
  }
`;

export function buildWaterSystem(
  scene: THREE.Scene,
  biome: BiomeId,
  look: BiomeLook,
  sunDir: THREE.Vector3
): {
  updateWater: (dt: number, timeSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
} {
  if (!look.waterColor || !look.waterDeepColor) {
    return { updateWater: () => {}, disposables: [] };
  }

  const disposables: Array<{ dispose: () => void }> = [];
  const waterGeo = new THREE.PlaneGeometry(24, WORLD_LENGTH, 24, 64);
  const waterMat = new THREE.ShaderMaterial({
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(look.waterColor) },
      uDeep: { value: new THREE.Color(look.waterDeepColor) },
      uSky: { value: new THREE.Color(look.skyHorizon) },
      uSunColor: { value: new THREE.Color(look.sunColor) },
      uSunDir: { value: sunDir },
    },
  });

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(-21, -0.06, 0);
  scene.add(waterMesh);
  disposables.push(waterGeo, waterMat);

  // Floating diyas & marigold petals on Ganga/river-twilight
  let diyaInst: THREE.InstancedMesh | null = null;
  const diyaPositions: Array<{ x: number; z: number; speed: number }> = [];
  if (biome === 'river-twilight') {
    const diyaGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const diyaMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    diyaInst = new THREE.InstancedMesh(diyaGeo, diyaMat, 28);
    for (let i = 0; i < 28; i++) {
      diyaPositions.push({
        x: -11 - (i % 7) * 1.4,
        z: -68 + i * 5,
        speed: 0.9 + (i % 3) * 0.25,
      });
    }
    scene.add(diyaInst);
    disposables.push(diyaGeo, diyaMat);
  }

  // Canyon waterfall + splash ring on river-canyon
  let splashRing: THREE.Mesh | null = null;
  if (biome === 'river-canyon') {
    const fallGeo = new THREE.PlaneGeometry(5, 14);
    const fallMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    const waterfall = new THREE.Mesh(fallGeo, fallMat);
    waterfall.position.set(-31, 6.5, -24);
    waterfall.rotation.y = Math.PI / 2;
    scene.add(waterfall);

    const ringGeo = new THREE.RingGeometry(1.2, 2.2, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    splashRing = new THREE.Mesh(ringGeo, ringMat);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.set(-29, 0.05, -24);
    scene.add(splashRing);
    disposables.push(fallGeo, fallMat, ringGeo, ringMat);
  }

  const dummy = new THREE.Object3D();

  function updateWater(dt: number, timeSec: number) {
    waterMat.uniforms.uTime.value = timeSec;

    if (diyaInst) {
      for (let i = 0; i < diyaPositions.length; i++) {
        const d = diyaPositions[i];
        d.z += dt * d.speed;
        if (d.z > 70) d.z = -70;
        dummy.position.set(
          d.x + Math.sin(timeSec + i) * 0.12,
          0.06 + Math.sin(timeSec * 2.5 + i) * 0.03,
          d.z
        );
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        diyaInst.setMatrixAt(i, dummy.matrix);
      }
      diyaInst.instanceMatrix.needsUpdate = true;
    }

    if (splashRing) {
      const s = 1 + (Math.sin(timeSec * 4) * 0.5 + 0.5) * 0.65;
      splashRing.scale.set(s, s, 1);
    }
  }

  return { updateWater, disposables };
}
