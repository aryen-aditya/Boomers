import * as THREE from 'three';
import type { BiomeLook } from '../types/game';

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uHasStars;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = clamp(dir.y * 0.85 + 0.15, 0.0, 1.0);
    vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.72));

    // Sun disc + Mie-style atmospheric halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float halo = pow(sunDot, 12.0) * 0.45 + pow(sunDot, 90.0) * 0.8;
    float disc = smoothstep(0.9965, 0.9985, sunDot);
    col += uSunColor * (halo + disc * 1.8);

    // Procedural twinkling stars at dusk/night
    if (uHasStars > 0.5 && dir.y > 0.08) {
      vec3 grid = floor(dir * 190.0);
      float n = hash(grid);
      if (n > 0.992) {
        float twinkle = 0.5 + 0.5 * sin(uTime * 2.5 + n * 100.0);
        col += vec3(0.9, 0.95, 1.0) * twinkle * smoothstep(0.08, 0.35, dir.y) * 0.85;
      }
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function buildSkyAndAtmosphere(
  scene: THREE.Scene,
  look: BiomeLook
): {
  sunDir: THREE.Vector3;
  updateSky: (dt: number, timeSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
} {
  const disposables: Array<{ dispose: () => void }> = [];

  const elev = look.sunElevation * Math.PI * 0.5;
  const azim = look.sunAzimuth * Math.PI;
  const sunDir = new THREE.Vector3(
    Math.sin(azim) * Math.cos(elev),
    Math.sin(elev),
    -Math.cos(azim) * Math.cos(elev)
  ).normalize();

  scene.background = new THREE.Color(look.skyHorizon);
  scene.fog = new THREE.FogExp2(look.fogColor, look.fogDensity);

  const skyGeo = new THREE.SphereGeometry(220, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSkyTop: { value: new THREE.Color(look.skyTop) },
      uSkyHorizon: { value: new THREE.Color(look.skyHorizon) },
      uSunColor: { value: new THREE.Color(look.sunColor) },
      uSunDir: { value: sunDir },
      uHasStars: { value: look.hasStars ? 1.0 : 0.0 },
      uTime: { value: 0 },
    },
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  scene.add(skyMesh);
  disposables.push(skyGeo, skyMat);

  // Crescent moon when stars are enabled
  if (look.hasStars) {
    const moonGeo = new THREE.SphereGeometry(3.2, 16, 12);
    const moonMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      fog: false,
    });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(-45, 58, -140);
    scene.add(moon);
    disposables.push(moonGeo, moonMat);
  }

  // Hazy region-specific horizon silhouettes
  const silColor = new THREE.Color(look.fogColor).lerp(
    new THREE.Color('#0f172a'),
    0.35
  );
  const silGeo = new THREE.ConeGeometry(
    look.silhouette === 'fort' ? 12 : 18,
    look.silhouette === 'himalayas' ? 36 : 22,
    look.silhouette === 'fort' ? 4 : 7
  );
  const silMat = new THREE.MeshBasicMaterial({
    color: silColor,
    transparent: true,
    opacity: 0.72,
    fog: false,
  });
  const silCount = 14;
  const silInst = new THREE.InstancedMesh(silGeo, silMat, silCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < silCount; i++) {
    const angle = -Math.PI * 0.88 + (i / (silCount - 1)) * Math.PI * 0.76;
    const dist = 128 + (i % 3) * 14;
    dummy.position.set(
      Math.sin(angle) * dist,
      look.silhouette === 'himalayas' ? 12 : 7,
      -Math.cos(angle) * dist
    );
    dummy.scale.set(1 + (i % 3) * 0.35, 0.75 + (i % 4) * 0.22, 1);
    dummy.rotation.y = i * 0.7;
    dummy.updateMatrix();
    silInst.setMatrixAt(i, dummy.matrix);
  }
  silInst.instanceMatrix.needsUpdate = true;
  scene.add(silInst);
  disposables.push(silGeo, silMat);

  // Layered drifting horizon clouds (InstancedMesh)
  const cloudGeo = new THREE.SphereGeometry(4.2, 10, 8);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.24,
    fog: false,
  });
  const cloudCount = 24;
  const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
  const cloudPositions: Array<{ x: number; y: number; z: number; sx: number; speed: number }> = [];
  for (let i = 0; i < cloudCount; i++) {
    cloudPositions.push({
      x: -75 + (i % 8) * 22,
      y: 26 + (i % 3) * 4,
      z: -115 + Math.floor(i / 8) * 18,
      sx: 1.5 + (i % 3) * 0.4,
      speed: 0.4 + (i % 4) * 0.15,
    });
  }
  scene.add(cloudInst);
  disposables.push(cloudGeo, cloudMat);

  // Subtle volumetric sun rays radiating toward the scenic trail (day/sunset only)
  const rayMeshes: THREE.Mesh[] = [];
  if (!look.hasStars) {
    const rayGeo = new THREE.ConeGeometry(16, 86, 12, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      color: look.sunColor,
      transparent: true,
      opacity: 0.065,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      sunDir.clone().normalize()
    );
    for (let i = 0; i < 3; i++) {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(
        sunDir.x * 58 + (i - 1) * 18,
        Math.max(22, sunDir.y * 54) - i * 2,
        sunDir.z * 58 + (i - 1) * 10
      );
      ray.quaternion.copy(quat);
      ray.rotateZ((i - 1) * 0.14);
      scene.add(ray);
      rayMeshes.push(ray);
    }
    disposables.push(rayGeo, rayMat);
  }

  function updateSky(dt: number, timeSec: number) {
    skyMat.uniforms.uTime.value = timeSec;
    if (rayMeshes.length > 0) {
      const pulse = 0.055 + Math.sin(timeSec * 0.45) * 0.015;
      const mat = rayMeshes[0].material as THREE.MeshBasicMaterial;
      mat.opacity = pulse;
    }
    for (let i = 0; i < cloudCount; i++) {
      const c = cloudPositions[i];
      c.x += dt * c.speed;
      if (c.x > 85) c.x = -85;
      dummy.position.set(c.x, c.y, c.z);
      dummy.scale.set(c.sx, 0.5, 1.0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      cloudInst.setMatrixAt(i, dummy.matrix);
    }
    cloudInst.instanceMatrix.needsUpdate = true;
  }

  return { sunDir, updateSky, disposables };
}
