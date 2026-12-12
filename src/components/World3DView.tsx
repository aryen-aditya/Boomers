import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowLeft,
  ExternalLink,
  MapPin,
  Sparkles,
  Compass,
  CheckCircle2,
  Navigation,
  Camera,
} from 'lucide-react';
import type {
  ChallengeState,
  Destination,
  LandmarkItem,
  PlayerState,
  QualitySettings,
} from '../types/game';
import { getRouteX } from '../data/destinations';
import { buildChallengeForLandmark } from '../data/challenges';
import { playSparkChime, playUnlockFanfare } from '../utils/sound';
import ChallengeModal from './ChallengeModal';
import TouchJoystick from './TouchJoystick';
import MinimapHud from './MinimapHud';
import { buildTerrainAndPath, getTerrainHeight } from '../world/terrain';
import {
  getWalkableHeight,
  resolveObstacleCollisions,
  type WorldPhysicsConfig,
} from '../world/physics';
import { buildSkyAndAtmosphere } from '../world/skyShader';
import { createRenderPipeline } from '../world/renderPipeline';
import { buildWaterSystem } from '../world/water';
import { buildVegetationAndProps } from '../world/vegetationAndProps';
import { buildLandmarks } from '../world/landmarks';
import {
  animateToonAvatar,
  buildInstancedNpcs,
  createToonPlayerAvatar,
  type PlayerAvatarHandle,
} from '../world/characters';
import { buildParticlesAndWeather } from '../world/particlesAndWeather';

interface World3DViewProps {
  destination: Destination;
  localPlayerId: string;
  players: PlayerState[];
  groupSpark: number;
  completedLandmarks: string[];
  activeChallenge: ChallengeState | null;
  muted: boolean;
  quality: QualitySettings;
  onPositionUpdate: (
    x: number,
    y: number,
    vx: number,
    vy: number,
    facing: number
  ) => void;
  onStartChallenge: (challenge: Omit<ChallengeState, 'votes' | 'resolved'>) => void;
  onCastVote: (optionIndex: number) => void;
  onResolveNow: () => void;
  onCloseChallenge: () => void;
  onBackToCities: () => void;
}

export default function World3DView({
  destination,
  localPlayerId,
  players,
  groupSpark,
  completedLandmarks,
  activeChallenge,
  muted,
  quality,
  onPositionUpdate,
  onStartChallenge,
  onCastVote,
  onResolveNow,
  onCloseChallenge,
  onBackToCities,
}: World3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [introActive, setIntroActive] = useState(!quality.reducedMotion);
  const [celebrating, setCelebrating] = useState(false);
  const [nearbyLandmark, setNearbyLandmark] = useState<LandmarkItem | null>(null);
  const introTimerRef = useRef(quality.reducedMotion ? 0 : 2.5);
  const particlesApiRef = useRef<ReturnType<typeof buildParticlesAndWeather> | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const prevSparkRef = useRef(groupSpark);
  const prevCompletedCountRef = useRef(completedLandmarks.length);
  const [minimapPos, setMinimapPos] = useState({ x: getRouteX(56), z: 56 });
  const [offscreenNum, setOffscreenNum] = useState<number | null>(null);
  const nearbyRef = useRef<LandmarkItem | null>(null);
  const completedRef = useRef<string[]>(completedLandmarks);
  const activeChallengeRef = useRef<ChallengeState | null>(activeChallenge);
  const playersRef = useRef<PlayerState[]>(players);
  const keysRef = useRef<Set<string>>(new Set());
  const joystickRef = useRef({ x: 0, y: 0 });
  const labelsContainerRef = useRef<HTMLDivElement | null>(null);
  const arrowContainerRef = useRef<HTMLDivElement | null>(null);
  const arrowIconRef = useRef<HTMLDivElement | null>(null);
  const jumpBufferRef = useRef(0);
  const coyoteRef = useRef(0);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    const prevSpark = prevSparkRef.current;
    const prevCount = prevCompletedCountRef.current;
    if (prevSpark < 70 && groupSpark >= 70) {
      playUnlockFanfare(muted);
      const p = posRef.current;
      particlesApiRef.current?.triggerConfetti(p.x, p.y, p.z);
      setCelebrating(true);
      const t = setTimeout(() => setCelebrating(false), 3000);
      prevSparkRef.current = groupSpark;
      prevCompletedCountRef.current = completedLandmarks.length;
      return () => clearTimeout(t);
    } else if (completedLandmarks.length > prevCount) {
      playSparkChime(muted);
    }
    prevSparkRef.current = groupSpark;
    prevCompletedCountRef.current = completedLandmarks.length;
    return undefined;
  }, [groupSpark, completedLandmarks.length, muted]);

  function handlePhotoMode() {
    const canvas = rendererRef.current?.domElement;
    if (!canvas) return;
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(canvas, 0, 0);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, out.height - 44, out.width, 44);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 18px Outfit, sans-serif';
    ctx.fillText(
      `Midnight Debuggers — Bucketlistt Co-op Explorer • ${destination.place}`,
      18,
      out.height - 16
    );
    const a = document.createElement('a');
    a.download = `midnight-debuggers-${destination.id}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
  }

  useEffect(() => {
    completedRef.current = completedLandmarks;
  }, [completedLandmarks]);

  useEffect(() => {
    activeChallengeRef.current = activeChallenge;
    if (activeChallenge) keysRef.current.clear();
  }, [activeChallenge]);
  const posRef = useRef({
    x: getRouteX(56),
    y: 0,
    z: 56,
    vx: 0,
    vy: 0,
    vz: 0,
    facing: Math.PI,
    grounded: true,
  });
  const orbitRef = useRef({ yaw: 0, pitch: 0.38, distance: 12.5 });
  const lastSyncRef = useRef(0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeChallengeRef.current) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) {
        if (k !== 'shift') e.preventDefault();
        keysRef.current.add(k);
      } else if (k === ' ') {
        e.preventDefault();
        jumpBufferRef.current = 0.12;
      } else if (k === 'e' || k === 'enter') {
        if (nearbyRef.current) {
          e.preventDefault();
          onStartChallenge(buildChallengeForLandmark(destination, nearbyRef.current));
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    const onBlur = () => keysRef.current.clear();

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [destination, onStartChallenge]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    setLoading(true);
    setWebglError(null);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser.');
      setLoading(false);
      return undefined;
    }
    rendererRef.current = renderer;

    const baseDpr = Math.min(window.devicePixelRatio || 1, 2);
    let renderScale = quality.tier === 'low' ? 0.75 : 1.0;
    renderer.setPixelRatio(baseDpr * renderScale);
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = quality.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(54, w / h, 0.1, 320);

    const { look } = destination;
    const hasWater = Boolean(look.waterColor);
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const sky = buildSkyAndAtmosphere(scene, look);
    const terrain = buildTerrainAndPath(look, hasWater, maxAniso);
    scene.add(terrain.group);
    const water = buildWaterSystem(scene, destination.biome, look, sky.sunDir);
    const veg = buildVegetationAndProps(
      scene,
      destination.biome,
      look,
      destination.accent
    );
    const landmarksApi = buildLandmarks(
      scene,
      destination.landmarks,
      destination.accent,
      hasWater
    );
    const npcsApi = buildInstancedNpcs(scene, hasWater);
    const particlesApi = buildParticlesAndWeather(
      scene,
      destination.particleType,
      quality.tier
    );
    particlesApiRef.current = particlesApi;
    introTimerRef.current = quality.reducedMotion ? 0 : 2.5;
    setIntroActive(!quality.reducedMotion);

    const physicsConfig: WorldPhysicsConfig = {
      hasWater,
      circles: [
        ...veg.colliders.circles,
        ...landmarksApi.entities.map((e) => ({ x: e.x, z: e.z, radius: 2.35 })),
      ],
      boxes: veg.colliders.boxes,
    };

    const localPlayer = playersRef.current.find((p) => p.id === localPlayerId);
    const localAvatar = createToonPlayerAvatar(
      localPlayer?.color || '#f59e0b',
      0
    );
    scene.add(localAvatar.root);

    const remoteAvatars = new Map<string, { handle: PlayerAvatarHandle; labelEl: HTMLDivElement }>();
    const localLabelEl = document.createElement('div');
    localLabelEl.className =
      'absolute px-2 py-0.5 rounded-full bg-amber-400/95 text-slate-950 text-[11px] font-bold shadow pointer-events-none whitespace-nowrap -translate-x-1/2 -translate-y-full';
    localLabelEl.textContent = `${localPlayer?.name || 'You'} (You)`;
    labelsContainerRef.current?.appendChild(localLabelEl);

    // Lighting derived from time of day & sun direction
    const hemi = new THREE.HemisphereLight(look.skyTop, look.groundColor, 0.9);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(look.sunColor, 1.85);
    sun.castShadow = quality.shadows;
    sun.shadow.mapSize.set(
      quality.tier === 'high' ? 2048 : 1024,
      quality.tier === 'high' ? 2048 : 1024
    );
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 120;
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    scene.add(sun.target);

    const pipeline = createRenderPipeline(renderer, scene, camera, look, quality);

    // Spawn player on arrival plaza
    const startX = getRouteX(56);
    const startY = getTerrainHeight(startX, 56, hasWater);
    posRef.current = {
      x: startX,
      y: startY,
      z: 56,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: Math.PI,
      grounded: true,
    };

    // Warm shaders
    try {
      renderer.compile(scene, camera);
    } catch {
      // Ignore compile warnings
    }
    setLoading(false);

    // Dev-only lil-gui to tweak BIOME_LOOK
    let guiDispose: (() => void) | null = null;
    if (import.meta.env.DEV) {
      import('lil-gui')
        .then(({ default: GUI }) => {
          const gui = new GUI({ title: `Look: ${destination.place}` });
          gui.close();
          const tweak = { ...look };
          gui.add(tweak, 'exposure', 0.6, 1.6, 0.02).onChange(() => pipeline.updateLook(tweak));
          gui.add(tweak, 'bloomIntensity', 0, 1.0, 0.02).onChange(() => pipeline.updateLook(tweak));
          gui.add(tweak, 'contrast', 0.8, 1.3, 0.01).onChange(() => pipeline.updateLook(tweak));
          gui.add(tweak, 'saturation', 0.6, 1.5, 0.01).onChange(() => pipeline.updateLook(tweak));
          guiDispose = () => gui.destroy();
        })
        .catch(() => {});
    }

    // Orbit drag & zoom
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      orbitRef.current.yaw -= (e.clientX - lastX) * 0.007;
      orbitRef.current.pitch = Math.max(
        0.16,
        Math.min(1.1, orbitRef.current.pitch + (e.clientY - lastY) * 0.005)
      );
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      orbitRef.current.distance = Math.max(
        7,
        Math.min(26, orbitRef.current.distance + e.deltaY * 0.01)
      );
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Attempting recovery...');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('webglcontextlost', onContextLost);
    dom.addEventListener('webglcontextrestored', onContextRestored);

    const handleResize = () => {
      if (!container) return;
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      pipeline.setSize(nw, nh);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener('resize', handleResize);

    let animId = 0;
    let lastTime = performance.now();
    let frameAvg = 16.6;
    let lastNearId: string | null = null;
    let lastOffscreenNum: number | null = null;
    let lastMinimapX = startX;
    let lastMinimapZ = 56;
    const projVec = new THREE.Vector3();

    const tick = (now: number) => {
      animId = requestAnimationFrame(tick);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dtMs = now - lastTime;
      const dt = Math.min(0.05, dtMs / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      // Dynamic resolution scaler (0.6 - 1.0)
      frameAvg = frameAvg * 0.92 + dtMs * 0.08;
      if (frameAvg > 28 && renderScale > 0.6) {
        renderScale = Math.max(0.6, renderScale - 0.05);
        renderer.setPixelRatio(baseDpr * renderScale);
        handleResize();
      } else if (frameAvg < 18 && renderScale < 1.0 && quality.tier !== 'low') {
        renderScale = Math.min(1.0, renderScale + 0.02);
        renderer.setPixelRatio(baseDpr * renderScale);
        handleResize();
      }

      // Movement with acceleration, sprint, coyote-time jump & obstacle physics
      let ix = 0;
      let iz = 0;
      let isSprinting = false;
      if (!activeChallengeRef.current) {
        ix = joystickRef.current.x;
        iz = joystickRef.current.y;
        const keys = keysRef.current;
        if (keys.has('w') || keys.has('arrowup')) iz -= 1;
        if (keys.has('s') || keys.has('arrowdown')) iz += 1;
        if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
        if (keys.has('d') || keys.has('arrowright')) ix += 1;
        isSprinting = keys.has('shift');
      }
      const mag = Math.hypot(ix, iz);
      if (mag > 1) {
        ix /= mag;
        iz /= mag;
      }

      const yaw = orbitRef.current.yaw;
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const pos = posRef.current;
      const preCheck = resolveObstacleCollisions(pos.x, pos.z, 0.45, physicsConfig);
      const maxSpeed = (isSprinting ? 15.8 : 11.2) * (preCheck.inShallowWater ? 0.65 : 1);
      const targetVx = (ix * cosY + iz * sinY) * maxSpeed;
      const targetVz = (-ix * sinY + iz * cosY) * maxSpeed;

      const accel = Math.min(1, dt * 14);
      pos.vx += (targetVx - pos.vx) * accel;
      pos.vz += (targetVz - pos.vz) * accel;

      const resolved = resolveObstacleCollisions(
        pos.x + pos.vx * dt,
        pos.z + pos.vz * dt,
        0.45,
        physicsConfig
      );
      pos.x = resolved.x;
      pos.z = resolved.z;

      const groundY = getWalkableHeight(pos.x, pos.z, hasWater);
      if (pos.grounded) {
        coyoteRef.current = 0.1;
      } else {
        coyoteRef.current = Math.max(0, coyoteRef.current - dt);
      }
      if (jumpBufferRef.current > 0) {
        jumpBufferRef.current = Math.max(0, jumpBufferRef.current - dt);
        if (coyoteRef.current > 0) {
          pos.vy = 6.8;
          pos.grounded = false;
          coyoteRef.current = 0;
          jumpBufferRef.current = 0;
        }
      }

      if (!pos.grounded) {
        pos.vy -= 18 * dt;
        pos.y += pos.vy * dt;
        if (pos.y <= groundY) {
          pos.y = groundY;
          pos.vy = 0;
          pos.grounded = true;
          particlesApi.spawnPuff(pos.x, groundY, pos.z);
        }
      } else {
        pos.y += (groundY - pos.y) * Math.min(1, dt * 18);
      }

      const speed = Math.hypot(pos.vx, pos.vz);
      if (speed > 2 && Math.random() < (resolved.inShallowWater ? 0.35 : 0.14)) {
        particlesApi.spawnPuff(pos.x, pos.y, pos.z);
      }
      if (speed > 0.35) {
        pos.facing = Math.atan2(pos.vx, pos.vz);
      }

      // Keep local player name/color synced if hydrated after mount
      const lpNow = playersRef.current.find((p) => p.id === localPlayerId);
      if (lpNow) {
        const expectedLabel = `${lpNow.name} (You)`;
        if (localLabelEl.textContent !== expectedLabel) {
          localLabelEl.textContent = expectedLabel;
        }
        localAvatar.outfitMat.color.set(lpNow.color);
        localAvatar.ringMat.color.set(lpNow.color);
      }

      localAvatar.root.position.set(pos.x, pos.y, pos.z);
      localAvatar.root.rotation.y = pos.facing;
      animateToonAvatar(localAvatar, dt, timeSec, speed, pos.vy, pos.grounded);

      // Sync remote players with smooth interpolation
      const activeIds = new Set<string>();
      for (const rp of playersRef.current) {
        if (rp.id === localPlayerId) continue;
        activeIds.add(rp.id);
        let entry = remoteAvatars.get(rp.id);
        if (!entry) {
          const handle = createToonPlayerAvatar(rp.color, rp.name.length);
          const labelEl = document.createElement('div');
          labelEl.className =
            'absolute px-2 py-0.5 rounded-full bg-slate-950/90 border border-slate-700 text-slate-100 text-[11px] font-semibold shadow pointer-events-none whitespace-nowrap -translate-x-1/2 -translate-y-full';
          labelEl.textContent = rp.name;
          labelsContainerRef.current?.appendChild(labelEl);
          scene.add(handle.root);
          entry = { handle, labelEl };
          remoteAvatars.set(rp.id, entry);
        }
        const ry = getWalkableHeight(rp.x, rp.y, hasWater);
        entry.handle.root.position.x += (rp.x - entry.handle.root.position.x) * 0.25;
        entry.handle.root.position.y += (ry - entry.handle.root.position.y) * 0.25;
        entry.handle.root.position.z += (rp.y - entry.handle.root.position.z) * 0.25;
        const rSpeed = Math.hypot(rp.vx || 0, rp.vy || 0);
        if (rSpeed > 0.35) {
          entry.handle.root.rotation.y = Math.atan2(rp.vx, rp.vy);
        }
        animateToonAvatar(entry.handle, dt, timeSec, rSpeed, 0, true);
      }
      for (const [id, entry] of remoteAvatars.entries()) {
        if (!activeIds.has(id)) {
          scene.remove(entry.handle.root);
          for (const d of entry.handle.disposables) d.dispose();
          entry.labelEl.remove();
          remoteAvatars.delete(id);
        }
      }

      if (now - lastSyncRef.current > 95) {
        lastSyncRef.current = now;
        onPositionUpdate(pos.x, pos.z, pos.vx, pos.vz, pos.facing);
        if (Math.hypot(pos.x - lastMinimapX, pos.z - lastMinimapZ) > 0.35) {
          lastMinimapX = pos.x;
          lastMinimapZ = pos.z;
          setMinimapPos({ x: pos.x, z: pos.z });
        }
      }

      // Follow sun shadows with player
      sun.position.set(
        pos.x + sky.sunDir.x * 45,
        pos.y + Math.max(15, sky.sunDir.y * 45),
        pos.z + sky.sunDir.z * 45
      );
      sun.target.position.set(pos.x, pos.y, pos.z);
      sun.target.updateMatrixWorld();

      const pFx = particlesApi.updateParticles(dt, timeSec);

      // 2.5s Fly-in Intro or Damped Orbit Camera + Shake
      if (introTimerRef.current > 0) {
        introTimerRef.current = Math.max(0, introTimerRef.current - dt);
        const t = 1 - introTimerRef.current / 2.5;
        const ease = t * t * (3 - 2 * t);
        camera.position.set(
          pos.x * ease,
          18 - ease * 11,
          -40 + ease * (pos.z + 12.5 + 40)
        );
        camera.lookAt(pos.x, pos.y + 1.4, pos.z);
        if (introTimerRef.current <= 0) setIntroActive(false);
      } else {
        const targetFov = speed > 2 ? 59 : 54;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
          camera.updateProjectionMatrix();
        }
        const { pitch, distance } = orbitRef.current;
        const shakeX = pFx.shake ? (Math.random() - 0.5) * pFx.shake : 0;
        const shakeY = pFx.shake ? (Math.random() - 0.5) * pFx.shake : 0;
        const camX = pos.x + Math.sin(yaw) * Math.cos(pitch) * distance + shakeX;
        const camZ = pos.z + Math.cos(yaw) * Math.cos(pitch) * distance;
        const camY =
          Math.max(
            getTerrainHeight(camX, camZ, hasWater) + 1.2,
            pos.y + 1.65 + Math.sin(pitch) * distance
          ) + shakeY;
        camera.position.lerp(new THREE.Vector3(camX, camY, camZ), Math.min(1, dt * 12));
        camera.lookAt(pos.x, pos.y + 1.4, pos.z);
      }

      // Project player name labels above heads (fade when occluded/behind camera)
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      const updateLabel = (worldPos: THREE.Vector3, el: HTMLDivElement) => {
        projVec.copy(worldPos);
        projVec.y += 2.35;
        projVec.project(camera);
        if (projVec.z > 1 || projVec.z < -1) {
          el.style.opacity = '0';
          return;
        }
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * ch;
        el.style.left = `${sx}px`;
        el.style.top = `${sy}px`;
        const distFade = Math.max(0.25, 1 - camera.position.distanceTo(worldPos) / 60);
        el.style.opacity = String(distFade);
      };
      updateLabel(localAvatar.root.position, localLabelEl);
      for (const entry of remoteAvatars.values()) {
        updateLabel(entry.handle.root.position, entry.labelEl);
      }

      // Proximity check against beacons (~3.6 units) + offscreen arrow to nearest unsparked
      const completedSet = new Set(completedRef.current);
      let closest: LandmarkItem | null = null;
      let closestDist = Infinity;
      let nearestUnsparked: { x: number; y: number; z: number; num: number } | null = null;
      let nearestUnsparkedDist = Infinity;

      for (const ent of landmarksApi.entities) {
        const d = Math.hypot(pos.x - ent.x, pos.z - ent.z);
        if (d < 3.6 && d < closestDist) {
          closest = ent.data;
          closestDist = d;
        }
        if (!completedSet.has(ent.data.id) && d < nearestUnsparkedDist) {
          nearestUnsparkedDist = d;
          nearestUnsparked = { x: ent.x, y: ent.y + 2.5, z: ent.z, num: ent.data.number };
        }
      }
      const nextNearId = closest ? closest.id : null;
      if (nextNearId !== lastNearId) {
        lastNearId = nextNearId;
        nearbyRef.current = closest;
        setNearbyLandmark(closest);
      }

      if (nearestUnsparked && nearestUnsparkedDist > 6) {
        projVec.set(nearestUnsparked.x, nearestUnsparked.y, nearestUnsparked.z);
        projVec.project(camera);
        const behind = projVec.z > 1;
        const nx = behind ? -projVec.x : projVec.x;
        const ny = behind ? -projVec.y : projVec.y;
        const onScreen = !behind && Math.abs(nx) <= 0.92 && Math.abs(ny) <= 0.92;
        if (onScreen) {
          if (lastOffscreenNum !== null) {
            lastOffscreenNum = null;
            setOffscreenNum(null);
          }
        } else {
          if (lastOffscreenNum !== nearestUnsparked.num) {
            lastOffscreenNum = nearestUnsparked.num;
            setOffscreenNum(nearestUnsparked.num);
          }
          if (arrowContainerRef.current && arrowIconRef.current) {
            const ang = Math.atan2(-ny, nx);
            const clampedX = Math.max(-0.86, Math.min(0.86, nx));
            const clampedY = Math.max(-0.82, Math.min(0.82, ny));
            arrowContainerRef.current.style.left = `${(clampedX * 0.5 + 0.5) * 100}%`;
            arrowContainerRef.current.style.top = `${(-clampedY * 0.5 + 0.5) * 100}%`;
            arrowIconRef.current.style.transform = `rotate(${(ang * 180) / Math.PI + 90}deg)`;
          }
        }
      } else if (lastOffscreenNum !== null) {
        lastOffscreenNum = null;
        setOffscreenNum(null);
      }

      sky.updateSky(dt, timeSec);
      water.updateWater(dt, timeSec);
      veg.updateProps(timeSec, pos.x, pos.z);
      npcsApi.updateNpcs(dt, timeSec, pos.x, pos.z);
      landmarksApi.updateLandmarks(timeSec, nextNearId, completedSet);
      pipeline.render();
    };
    animId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('webglcontextlost', onContextLost);
      dom.removeEventListener('webglcontextrestored', onContextRestored);
      guiDispose?.();
      pipeline.dispose();
      localLabelEl.remove();
      for (const entry of remoteAvatars.values()) {
        for (const d of entry.handle.disposables) d.dispose();
        entry.labelEl.remove();
      }
      for (const d of [
        ...sky.disposables,
        ...terrain.disposables,
        ...water.disposables,
        ...veg.disposables,
        ...landmarksApi.disposables,
        ...npcsApi.disposables,
        ...particlesApi.disposables,
        ...localAvatar.disposables,
      ]) {
        d.dispose();
      }
      particlesApiRef.current = null;
      rendererRef.current = null;
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
    };
  }, [destination, quality, onPositionUpdate]);

  const isUnlocked = groupSpark >= 70;

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-950 select-none overflow-hidden">
      <div className="px-4 py-2.5 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToCities}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs sm:text-sm font-medium text-slate-100 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Cities
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm sm:text-base font-bold text-slate-100 truncate">
              <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">{destination.place}</span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-400 truncate">
              {destination.weatherLabel} - {destination.timeOfDay}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-44 sm:w-56 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 text-amber-400">
                <Sparkles className="w-3 h-3" />
                Group Spark
              </span>
              <span
                className={`font-mono-badge ${
                  isUnlocked ? 'text-emerald-400' : 'text-slate-300'
                }`}
              >
                {isUnlocked
                  ? `${groupSpark}% - Unlocked!`
                  : `${groupSpark}% (70% goal)`}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
              <div
                className={`h-full transition-all duration-500 ${
                  isUnlocked
                    ? 'bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-300'
                    : 'bg-gradient-to-r from-amber-500 to-amber-300'
                }`}
                style={{ width: `${Math.min(100, groupSpark)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white/80"
                style={{ left: '70%' }}
              />
            </div>
          </div>

          {isUnlocked && (
            <a
              href={destination.bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-11 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 transition"
            >
              Book this adventure
              <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>
      </div>

      <div className="relative flex-1 min-h-0 w-full overflow-hidden bg-slate-950">
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full touch-game-surface cursor-grab active:cursor-grabbing"
        />

        {/* Projected Player Name Labels */}
        <div
          ref={labelsContainerRef}
          className="absolute inset-0 pointer-events-none overflow-hidden z-10"
        />

        {/* Off-screen Nearest Unsparked Beacon Arrow */}
        {offscreenNum !== null && (
          <div
            ref={arrowContainerRef}
            className="absolute z-20 pointer-events-none -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5"
          >
            <div
              ref={arrowIconRef}
              className="w-7 h-7 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg"
            >
              <Navigation className="w-4 h-4" />
            </div>
            <span className="px-1.5 py-0.5 rounded bg-slate-950/90 text-[10px] font-mono-badge font-bold text-amber-300">
              #{offscreenNum}
            </span>
          </div>
        )}

        {/* Minimap HUD */}
        <MinimapHud
          destination={destination}
          completedLandmarks={completedLandmarks}
          nearbyLandmarkId={nearbyLandmark?.id || null}
          localPlayerId={localPlayerId}
          localPos={minimapPos}
          players={players}
        />

        {/* Touch Joystick (touch devices only) */}
        {isTouchDevice && !activeChallenge && (
          <div className="absolute bottom-3 left-3 z-20">
            <TouchJoystick
              onMove={(vec) => {
                joystickRef.current = vec;
              }}
            />
          </div>
        )}

        {loading && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm gap-3">
            <Compass className="w-8 h-8 text-amber-400 animate-spin" />
            <div className="text-sm font-semibold text-slate-200">
              Loading {destination.place}...
            </div>
          </div>
        )}

        {webglError && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-slate-950/95 text-center">
            <div className="max-w-sm rounded-2xl bg-slate-900 border border-rose-500/40 p-5 space-y-2">
              <div className="text-base font-bold text-rose-300">
                3D Renderer Notice
              </div>
              <p className="text-sm text-slate-300">{webglError}</p>
            </div>
          </div>
        )}

        <div className="hidden md:flex items-center gap-1.5 absolute top-3 left-3 z-10 px-3 py-1.5 rounded-full bg-slate-950/70 border border-slate-800 text-xs text-slate-300 backdrop-blur-sm pointer-events-none">
          <Compass className="w-3.5 h-3.5 text-amber-400" />
          <span>WASD / Arrows to move - Drag to orbit - Scroll to zoom</span>
        </div>

        {/* Photo Mode Button */}
        <button
          type="button"
          onClick={handlePhotoMode}
          aria-label="Download PNG photo"
          className="absolute top-3 left-3 md:top-12 z-20 min-h-11 px-3 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 backdrop-blur-sm transition cursor-pointer"
        >
          <Camera className="w-4 h-4 text-amber-400" />
          <span>Photo</span>
        </button>

        {/* Skippable 2.5s Fly-in Intro */}
        {introActive && (
          <button
            type="button"
            onClick={() => {
              introTimerRef.current = 0;
              setIntroActive(false);
            }}
            className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 min-h-11 px-4 py-2 rounded-full bg-slate-950/90 border border-amber-400/60 text-xs font-semibold text-amber-300 shadow-xl cursor-pointer"
          >
            Skip Intro
          </button>
        )}

        {/* 3s 70% Celebration Toast */}
        {celebrating && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-xl">
            70% Group Spark Unlocked! Ready to book on Bucketlistt.
          </div>
        )}

        {nearbyLandmark ? (
          <div className="absolute bottom-3 right-3 sm:bottom-5 sm:right-5 z-20 max-w-[220px] sm:max-w-xs rounded-2xl bg-slate-950/92 border border-amber-400/60 backdrop-blur-md p-3 sm:p-4 shadow-xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono-badge font-semibold uppercase tracking-wider text-amber-400">
                Beacon #{nearbyLandmark.number}
              </span>
              {completedLandmarks.includes(nearbyLandmark.id) && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Sparked
                </span>
              )}
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-100 leading-snug">
              {nearbyLandmark.name}
            </div>
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onStartChallenge(
                    buildChallengeForLandmark(destination, nearbyLandmark)
                  )
                }
                className="w-full min-h-11 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Press E to Spark
              </button>
              <a
                href={nearbyLandmark.bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-10 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-xs inline-flex items-center justify-center gap-1.5 transition"
              >
                View on Bucketlistt
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        ) : (
          <div className="hidden sm:block absolute bottom-4 right-4 z-10 px-3 py-1.5 rounded-full bg-slate-950/75 border border-slate-800 text-xs text-slate-300 backdrop-blur-sm pointer-events-none">
            Walk near a glowing beacon &amp; press E to spark Group Spark
          </div>
        )}
      </div>

      {activeChallenge && (
        <ChallengeModal
          challenge={activeChallenge}
          players={players}
          localPlayerId={localPlayerId}
          onVote={onCastVote}
          onResolveNow={onResolveNow}
          onClose={onCloseChallenge}
        />
      )}
    </div>
  );
}
