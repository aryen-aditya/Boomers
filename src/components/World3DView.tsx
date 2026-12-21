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
  FeedEntry,
  LandmarkItem,
  NpcState,
  PlayerState,
  QualitySettings,
  ShotTracer,
  WorldPickup,
} from '../types/game';
import { getRouteX } from '../data/destinations';
import { buildChallengeForLandmark } from '../data/challenges';
import {
  BAT_DAMAGE,
  FIST_DAMAGE,
  getWeaponStats,
  isGunKind,
  isPickupAvailable,
} from '../realtime/combatLogic';
import {
  playGrabPop,
  playHealChime,
  playHitBonk,
  playKoPop,
  playLaserShot,
  playNpcKo,
  playPickupPop,
  playRespawnChime,
  playRideExit,
  playRideLaunch,
  playSparkChime,
  playSwingWhoosh,
  playUnlockFanfare,
  playYeetWhoosh,
} from '../utils/sound';
import {
  computeRidePose,
  createActiveRide,
  getRideMeta,
  type ActiveRideState,
} from '../world/rides';
import ChallengeModal from './ChallengeModal';
import CombatHud from './CombatHud';
import TouchJoystick from './TouchJoystick';
import MinimapHud from './MinimapHud';
import {
  createPickupVisual,
  disposePickupVisual,
  type PickupVisual,
} from '../world/pickups';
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
  setAvatarWeapon,
  type PlayerAvatarHandle,
} from '../world/characters';
import { buildParticlesAndWeather } from '../world/particlesAndWeather';

interface World3DViewProps {
  destination: Destination;
  localPlayerId: string;
  players: PlayerState[];
  pickups: Record<string, WorldPickup>;
  npcs: Record<string, NpcState>;
  lastShot: ShotTracer | null;
  feed: FeedEntry[];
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
  onPickupItem: (pickupId: string) => void;
  onEquipItem: (itemId: string | null) => void;
  onMeleeHit: (targetId: string, knockX: number, knockZ: number) => void;
  onNpcMeleeHit: (npcId: string, damage: number, weaponLabel: string) => void;
  onFireWeapon: (
    originX: number,
    originZ: number,
    hitX: number,
    hitZ: number,
    targetKind: 'player' | 'npc' | 'none',
    targetId: string | null
  ) => void;
  onMarkAttack: () => void;
  onUseHeal: (itemId?: string | null) => void;
  onRespawnSelf: (spawnX: number, spawnZ: number) => void;
  onGrabPlayer: (targetId: string) => void;
  onThrowPlayer: (vx: number, vy: number, vz: number) => void;
  onBreakFree: () => void;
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
  pickups,
  npcs,
  lastShot,
  feed,
  groupSpark,
  completedLandmarks,
  activeChallenge,
  muted,
  quality,
  onPositionUpdate,
  onPickupItem,
  onEquipItem,
  onMeleeHit,
  onNpcMeleeHit,
  onFireWeapon,
  onMarkAttack,
  onUseHeal,
  onRespawnSelf,
  onGrabPlayer,
  onThrowPlayer,
  onBreakFree,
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
  const [nearbyPickup, setNearbyPickup] = useState<WorldPickup | null>(null);
  const [nearbyPlayer, setNearbyPlayer] = useState<PlayerState | null>(null);
  const [attackCooldown, setAttackCooldown] = useState(false);
  const [activeRide, setActiveRide] = useState<ActiveRideState | null>(null);
  const [ridePhase, setRidePhase] = useState<string>('');
  const [rideProgress, setRideProgress] = useState(0);
  const activeRideRef = useRef<ActiveRideState | null>(null);
  const rideFovBoostRef = useRef(0);
  const lastRideUiTickRef = useRef(0);
  const hitStopRef = useRef(0);
  const shakeRef = useRef(0);
  const introTimerRef = useRef(quality.reducedMotion ? 0 : 2.5);
  const particlesApiRef = useRef<ReturnType<typeof buildParticlesAndWeather> | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const prevSparkRef = useRef(groupSpark);
  const prevCompletedCountRef = useRef(completedLandmarks.length);
  const [minimapPos, setMinimapPos] = useState({ x: getRouteX(56), z: 56 });
  const [offscreenNum, setOffscreenNum] = useState<number | null>(null);
  const nearbyRef = useRef<LandmarkItem | null>(null);
  const nearbyPickupRef = useRef<WorldPickup | null>(null);
  const nearbyPlayerRef = useRef<PlayerState | null>(null);
  const pickupsRef = useRef<Record<string, WorldPickup>>(pickups);
  const npcsRef = useRef<Record<string, NpcState>>(npcs);
  const lastShotRef = useRef<ShotTracer | null>(lastShot);
  const lastRenderedShotIdRef = useRef<string | null>(null);
  const lastKnockTsRef = useRef<number>(0);
  const prevAliveRef = useRef<boolean>(true);
  const attackCooldownRef = useRef(false);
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
    pickupsRef.current = pickups;
  }, [pickups]);

  useEffect(() => {
    npcsRef.current = npcs;
  }, [npcs]);

  useEffect(() => {
    lastShotRef.current = lastShot;
  }, [lastShot]);

  const localMe = players.find((p) => p.id === localPlayerId) || null;

  useEffect(() => {
    if (!localMe) return;
    if (prevAliveRef.current && !localMe.alive) {
      playKoPop(muted);
    }
    prevAliveRef.current = localMe.alive;
  }, [localMe?.alive, muted]);

  const handleAttack = () => {
    const meNow = playersRef.current.find((p) => p.id === localPlayerId);
    if (!meNow || !meNow.alive || meNow.carriedBy || attackCooldownRef.current) return;
    const equipped = meNow.inventory.find((it) => it.id === meNow.equippedId);
    const pos = posRef.current;

    // Ranged gun attack
    if (equipped && isGunKind(equipped.kind)) {
      const stats = getWeaponStats(equipped.kind);
      if (!stats) return;
      attackCooldownRef.current = true;
      setAttackCooldown(true);
      setTimeout(() => {
        attackCooldownRef.current = false;
        setAttackCooldown(false);
      }, stats.cooldownMs);

      const dirX = Math.sin(pos.facing);
      const dirZ = Math.cos(pos.facing);
      let targetKind: 'player' | 'npc' | 'none' = 'none';
      let targetId: string | null = null;
      let hitX = pos.x + dirX * stats.range;
      let hitZ = pos.z + dirZ * stats.range;
      let bestDist = stats.range;

      // Soft auto-aim cone toward players in front
      for (const p of playersRef.current) {
        if (p.id === localPlayerId || !p.alive) continue;
        const dx = p.x - pos.x;
        const dz = p.y - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > bestDist || d < 0.2) continue;
        const dot = (dx * dirX + dz * dirZ) / d;
        if (dot > 0.72) {
          bestDist = d;
          targetKind = 'player';
          targetId = p.id;
          hitX = p.x;
          hitZ = p.y;
        }
      }
      // Soft auto-aim cone toward live NPCs in front
      for (const npc of Object.values(npcsRef.current || {})) {
        if (!npc.alive) continue;
        const dx = npc.x - pos.x;
        const dz = npc.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d > bestDist || d < 0.2) continue;
        const dot = (dx * dirX + dz * dirZ) / d;
        if (dot > 0.7) {
          bestDist = d;
          targetKind = 'npc';
          targetId = npc.id;
          hitX = npc.x;
          hitZ = npc.z;
        }
      }

      playLaserShot(muted, equipped.kind === 'shotgun');
      shakeRef.current = Math.max(shakeRef.current, equipped.kind === 'shotgun' ? 0.34 : 0.14);
      if (targetKind === 'npc' && targetId) {
        const npc = npcsRef.current[targetId];
        if (npc && npc.hp - stats.damage <= 0) {
          playNpcKo(muted);
          hitStopRef.current = 0.055;
        }
      }
      particlesApiRef.current?.spawnPuff(hitX, pos.y + 1, hitZ);
      onFireWeapon(pos.x, pos.z, hitX, hitZ, targetKind, targetId);
      return;
    }

    // Melee bonk attack
    attackCooldownRef.current = true;
    setAttackCooldown(true);
    setTimeout(() => {
      attackCooldownRef.current = false;
      setAttackCooldown(false);
    }, 360);

    const isBat = equipped?.kind === 'bat';
    const range = isBat ? 4.4 : 3.3;
    const dmg = isBat ? BAT_DAMAGE : FIST_DAMAGE;

    let bestTarget: PlayerState | null = null;
    let bestDist = Infinity;
    for (const p of playersRef.current) {
      if (p.id === localPlayerId || !p.alive) continue;
      const d = Math.hypot(p.x - pos.x, p.y - pos.z);
      if (d < range && d < bestDist) {
        bestDist = d;
        bestTarget = p;
      }
    }
    if (bestTarget) {
      const dx = bestTarget.x - pos.x;
      const dz = bestTarget.y - pos.z;
      const len = Math.hypot(dx, dz) || 1;
      const power = isBat ? 18 : 11;
      onMeleeHit(bestTarget.id, (dx / len) * power, (dz / len) * power);
      playHitBonk(muted, isBat);
      hitStopRef.current = isBat ? 0.055 : 0.038;
      shakeRef.current = Math.max(shakeRef.current, isBat ? 0.32 : 0.18);
      particlesApiRef.current?.spawnPuff(bestTarget.x, pos.y + 1, bestTarget.y);
      return;
    }

    // Also allow bonking killable NPCs!
    let bestNpc: NpcState | null = null;
    let bestNpcDist = Infinity;
    for (const npc of Object.values(npcsRef.current || {})) {
      if (!npc.alive) continue;
      const d = Math.hypot(npc.x - pos.x, npc.z - pos.z);
      if (d < range && d < bestNpcDist) {
        bestNpcDist = d;
        bestNpc = npc;
      }
    }
    if (bestNpc) {
      if (bestNpc.hp - dmg <= 0) {
        playNpcKo(muted);
        hitStopRef.current = 0.06;
        shakeRef.current = Math.max(shakeRef.current, 0.36);
      } else {
        playHitBonk(muted, isBat);
        hitStopRef.current = isBat ? 0.048 : 0.03;
        shakeRef.current = Math.max(shakeRef.current, isBat ? 0.28 : 0.16);
      }
      particlesApiRef.current?.spawnPuff(bestNpc.x, pos.y + 1, bestNpc.z);
      onNpcMeleeHit(bestNpc.id, dmg, isBat ? 'Bonk Bat' : 'Fists');
    } else {
      onMarkAttack();
      playSwingWhoosh(muted);
    }
  };

  const handlePickup = () => {
    if (!localMe || !localMe.alive || !nearbyPickupRef.current) return;
    playPickupPop(muted);
    onPickupItem(nearbyPickupRef.current.id);
  };

  const handleGrabOrThrow = () => {
    const meNow = playersRef.current.find((p) => p.id === localPlayerId);
    if (!meNow || !meNow.alive || meNow.carriedBy) return;
    if (meNow.carryingId) {
      const f = posRef.current.facing;
      const power = 21;
      playYeetWhoosh(muted);
      shakeRef.current = Math.max(shakeRef.current, 0.22);
      onThrowPlayer(Math.sin(f) * power, 11.5, Math.cos(f) * power);
      return;
    }
    const target = nearbyPlayerRef.current;
    if (target) {
      playGrabPop(muted);
      onGrabPlayer(target.id);
    }
  };

  const handleBreakFree = () => {
    const meNow = playersRef.current.find((p) => p.id === localPlayerId);
    if (!meNow?.carriedBy) return;
    playSwingWhoosh(muted);
    onBreakFree();
  };

  const handleExitRide = () => {
    if (!activeRideRef.current) return;
    activeRideRef.current = null;
    rideFovBoostRef.current = 0;
    posRef.current.vx = 0;
    posRef.current.vy = 0;
    posRef.current.vz = 0;
    posRef.current.grounded = true;
    setActiveRide(null);
    setRidePhase('');
    setRideProgress(0);
    playRideExit(muted);
  };

  const handleToggleRide = () => {
    if (activeRideRef.current) {
      handleExitRide();
      return;
    }
    const lm = nearbyRef.current;
    const meNow = playersRef.current.find((p) => p.id === localPlayerId);
    if (!lm || !meNow?.alive || meNow.carriedBy) return;
    const anchorY = getWalkableHeight(lm.x, lm.z, Boolean(destination.look.waterColor));
    const ride = createActiveRide(lm, anchorY, performance.now());
    activeRideRef.current = ride;
    setActiveRide(ride);
    setRidePhase(getRideMeta(ride.style).title);
    setRideProgress(0);
    playRideLaunch(muted);
  };

  const handleHeal = () => {
    if (!localMe || !localMe.alive || localMe.hp >= localMe.maxHp) return;
    const hasHeal = localMe.inventory.some(
      (it) => it.kind === 'medkit' || it.kind === 'bandage'
    );
    if (!hasHeal) return;
    playHealChime(muted);
    onUseHeal(null);
  };

  const handleRespawnNow = () => {
    const spawnX = getRouteX(56) + (Math.random() - 0.5) * 3;
    const spawnZ = 56 + (Math.random() - 0.5) * 3;
    posRef.current.x = spawnX;
    posRef.current.z = spawnZ;
    posRef.current.vx = 0;
    posRef.current.vz = 0;
    posRef.current.vy = 0;
    posRef.current.grounded = true;
    playRespawnChime(muted);
    onRespawnSelf(spawnX, spawnZ);
  };

  useEffect(() => {
    if (!localMe || localMe.alive || !localMe.respawnAt) return undefined;
    const wait = Math.max(0, localMe.respawnAt - Date.now());
    const t = setTimeout(() => {
      handleRespawnNow();
    }, wait + 60);
    return () => clearTimeout(t);
  }, [localMe?.alive, localMe?.respawnAt]);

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
      `Boomers — Co-op Explorer • ${destination.place}`,
      18,
      out.height - 16
    );
    const a = document.createElement('a');
    a.download = `boomers-${destination.id}.png`;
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
        const meNow = playersRef.current.find((p) => p.id === localPlayerId);
        if (meNow?.carriedBy) {
          handleBreakFree();
        } else {
          jumpBufferRef.current = 0.12;
        }
      } else if (k === 'g') {
        e.preventDefault();
        handleGrabOrThrow();
      } else if (k === 'r') {
        e.preventDefault();
        handleToggleRide();
      } else if (k === 'e' || k === 'enter') {
        if (nearbyRef.current) {
          e.preventDefault();
          onStartChallenge(buildChallengeForLandmark(destination, nearbyRef.current));
        }
      } else if (k === 'f') {
        e.preventDefault();
        handleAttack();
      } else if (k === 'q') {
        e.preventDefault();
        handlePickup();
      } else if (k === 'h') {
        e.preventDefault();
        handleHeal();
      } else if (['1', '2', '3', '4'].includes(k)) {
        const idx = Number(k) - 1;
        const meNow = playersRef.current.find((p) => p.id === localPlayerId);
        const item = meNow?.inventory?.[idx];
        if (item) onEquipItem(item.id);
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
    const npcAvatars = new Map<string, { handle: PlayerAvatarHandle; labelEl: HTMLDivElement }>();
    const pickupVisuals = new Map<string, PickupVisual>();
    const activeTracers: { mesh: THREE.Mesh; ttl: number; maxTtl: number }[] = [];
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
      const rawDt = Math.min(0.05, dtMs / 1000);
      lastTime = now;
      if (shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - rawDt * 2.2);
      }
      if (hitStopRef.current > 0 && !quality.reducedMotion) {
        hitStopRef.current = Math.max(0, hitStopRef.current - rawDt);
        pipeline.render();
        return;
      }
      const dt = rawDt;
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
      const lpPre = playersRef.current.find((p) => p.id === localPlayerId);
      const isCarrying = Boolean(lpPre?.carryingId);
      const isCarried = Boolean(lpPre?.carriedBy);
      const isDead = lpPre ? !lpPre.alive : false;
      const maxSpeed =
        (isDead || isCarried ? 0 : isSprinting ? 15.8 : 11.2) *
        (isCarrying ? 0.78 : 1) *
        (preCheck.inShallowWater ? 0.65 : 1);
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

      // Override local pose while riding a location thrill ride!
      const rideNow = activeRideRef.current;
      if (rideNow) {
        const elapsed = (now - rideNow.startedAt) / 1000;
        const pose = computeRidePose(rideNow, elapsed);
        pos.x = pose.x;
        pos.y = Math.max(getWalkableHeight(pose.x, pose.z, hasWater) + 0.25, pose.y);
        pos.z = pose.z;
        pos.vx = 0;
        pos.vy = 0;
        pos.vz = 0;
        pos.facing = pose.facing;
        pos.grounded = false;
        rideFovBoostRef.current = pose.fovBoost;
        if (Math.random() < 0.28) {
          particlesApi.spawnPuff(pos.x, pos.y, pos.z);
        }
        if (now - lastRideUiTickRef.current > 100) {
          lastRideUiTickRef.current = now;
          setRidePhase(pose.phaseLabel);
          setRideProgress(pose.progress);
        }
        if (pose.done) {
          activeRideRef.current = null;
          rideFovBoostRef.current = 0;
          pos.y = getWalkableHeight(pos.x, pos.z, hasWater);
          pos.grounded = true;
          setActiveRide(null);
          setRidePhase('');
          setRideProgress(0);
          playRideExit(muted);
        }
      } else {
        rideFovBoostRef.current = 0;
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
        // Apply incoming knockback / throw impulse when hit or yeeted by a friend
        if (lpNow.knockTs && lpNow.knockTs > lastKnockTsRef.current) {
          lastKnockTsRef.current = lpNow.knockTs;
          pos.vx += lpNow.knockVx || 0;
          pos.vz += lpNow.knockVz || 0;
          pos.vy = Math.max(pos.vy, lpNow.throwVy ?? 4.2);
          pos.grounded = false;
          shakeRef.current = Math.max(shakeRef.current, 0.3);
          particlesApi.spawnPuff(pos.x, pos.y + 0.6, pos.z);
        }
        // If being carried by a friend, snap cleanly above their head!
        if (lpNow.carriedBy) {
          const carrier = playersRef.current.find((p) => p.id === lpNow.carriedBy);
          if (carrier) {
            const cy = getWalkableHeight(carrier.x, carrier.y, hasWater);
            pos.x = carrier.x;
            pos.z = carrier.y;
            pos.y = cy + 2.15 + Math.sin(timeSec * 7) * 0.08;
            pos.vx = 0;
            pos.vz = 0;
            pos.grounded = false;
          }
        }
        // Subtle hit flash & KO tumble
        const recentlyHit = Boolean(lpNow.lastHitAt && Date.now() - lpNow.lastHitAt < 220);
        localAvatar.outfitMat.emissive.set(recentlyHit ? '#ef4444' : '#000000');
        localAvatar.outfitMat.emissiveIntensity = recentlyHit ? 0.85 : 0;
        localAvatar.root.rotation.x = lpNow.alive ? 0 : Math.PI / 2;
        const localEquippedKind =
          lpNow.inventory.find((it) => it.id === lpNow.equippedId)?.kind ?? null;
        setAvatarWeapon(localAvatar, localEquippedKind);
      }

      // Sync and animate ground pickups
      const nowEpoch = Date.now();
      const activePickups = pickupsRef.current || {};
      let closestPickup: WorldPickup | null = null;
      let closestPickupDist = Infinity;
      for (const p of Object.values(activePickups)) {
        let vis = pickupVisuals.get(p.id);
        if (!vis) {
          const py = getWalkableHeight(p.x, p.z, hasWater);
          vis = createPickupVisual(p, py);
          scene.add(vis.group);
          pickupVisuals.set(p.id, vis);
        }
        const avail = isPickupAvailable(p, nowEpoch);
        vis.group.visible = avail;
        if (avail) {
          vis.body.position.y = 0.85 + Math.sin(timeSec * 3.2 + p.x) * 0.14;
          vis.body.rotation.y = timeSec * 1.4;
          const d = Math.hypot(pos.x - p.x, pos.z - p.z);
          if (d < 3.2 && d < closestPickupDist) {
            closestPickupDist = d;
            closestPickup = p;
          }
        }
      }
      if ((closestPickup?.id ?? null) !== (nearbyPickupRef.current?.id ?? null)) {
        nearbyPickupRef.current = closestPickup;
        setNearbyPickup(closestPickup);
      }

      // Sync and animate killable sandbox NPCs
      for (const npc of Object.values(npcsRef.current || {})) {
        let entry = npcAvatars.get(npc.id);
        if (!entry) {
          const handle = createToonPlayerAvatar(npc.color, npc.name.length + 2);
          const labelEl = document.createElement('div');
          labelEl.className =
            'absolute px-1.5 py-0.5 rounded-full bg-slate-950/80 border border-slate-600/80 text-slate-200 text-[10px] font-medium shadow pointer-events-none whitespace-nowrap -translate-x-1/2 -translate-y-full';
          labelsContainerRef.current?.appendChild(labelEl);
          scene.add(handle.root);
          entry = { handle, labelEl };
          npcAvatars.set(npc.id, entry);
        }
        const nPct = Math.max(0, Math.min(100, Math.round((npc.hp / npc.maxHp) * 100)));
        const nBarColor = nPct > 60 ? '#34d399' : nPct > 30 ? '#fbbf24' : '#fb7185';
        const wantedNpcKey = `${npc.name}|${npc.alive ? nPct : 'KO'}`;
        if (entry.labelEl.dataset.hpKey !== wantedNpcKey) {
          entry.labelEl.dataset.hpKey = wantedNpcKey;
          entry.labelEl.replaceChildren();
          const nameDiv = document.createElement('div');
          nameDiv.className = npc.alive ? 'leading-none' : 'leading-none text-rose-300 font-bold';
          nameDiv.textContent = npc.alive ? npc.name : `${npc.name} • KO`;
          entry.labelEl.appendChild(nameDiv);
          if (npc.alive && nPct < 100) {
            const track = document.createElement('div');
            track.className = 'w-12 h-1 rounded-full bg-slate-800/90 mt-1 overflow-hidden mx-auto';
            const fill = document.createElement('div');
            fill.className = 'h-full rounded-full transition-all duration-150';
            fill.style.width = `${nPct}%`;
            fill.style.background = nBarColor;
            track.appendChild(fill);
            entry.labelEl.appendChild(track);
          }
        }
        const ny = getWalkableHeight(npc.x, npc.z, hasWater);
        const wander = npc.alive ? Math.sin(timeSec * 0.9 + npc.homeZ) * 1.1 : 0;
        entry.handle.root.position.set(npc.x + wander, ny, npc.z);
        entry.handle.root.rotation.x = npc.alive ? 0 : Math.PI / 2;
        const nRecentlyHit = Boolean(npc.lastHitAt && nowEpoch - npc.lastHitAt < 220);
        entry.handle.outfitMat.emissive.set(nRecentlyHit ? '#ef4444' : '#000000');
        entry.handle.outfitMat.emissiveIntensity = nRecentlyHit ? 0.9 : 0;
        animateToonAvatar(entry.handle, dt, timeSec, npc.alive ? 1.5 : 0, 0, true);
      }

      // Render glowing tracer bolt when any player fires a gun
      const shot = lastShotRef.current;
      if (shot && shot.id !== lastRenderedShotIdRef.current) {
        lastRenderedShotIdRef.current = shot.id;
        const sy = getWalkableHeight(shot.x, shot.z, hasWater) + 1.25;
        const ty = getWalkableHeight(shot.tx, shot.tz, hasWater) + 1.25;
        const startV = new THREE.Vector3(shot.x, sy, shot.z);
        const endV = new THREE.Vector3(shot.tx, ty, shot.tz);
        const len = Math.max(0.4, startV.distanceTo(endV));
        const beamGeo = new THREE.CylinderGeometry(0.055, 0.055, len, 6);
        const beamMat = new THREE.MeshBasicMaterial({
          color: shot.color,
          transparent: true,
          opacity: 0.92,
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.position.copy(startV).add(endV).multiplyScalar(0.5);
        beam.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          endV.clone().sub(startV).normalize()
        );
        scene.add(beam);
        activeTracers.push({ mesh: beam, ttl: 0.18, maxTtl: 0.18 });
      }
      for (let i = activeTracers.length - 1; i >= 0; i--) {
        const tr = activeTracers[i];
        tr.ttl -= dt;
        const mat = tr.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = Math.max(0, tr.ttl / tr.maxTtl);
        if (tr.ttl <= 0) {
          scene.remove(tr.mesh);
          tr.mesh.geometry.dispose();
          mat.dispose();
          activeTracers.splice(i, 1);
        }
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
        let targetRx = rp.x;
        let targetRy = getWalkableHeight(rp.x, rp.y, hasWater);
        let targetRz = rp.y;
        if (rp.carriedBy) {
          const carrier = playersRef.current.find((p) => p.id === rp.carriedBy);
          if (carrier) {
            targetRx = carrier.id === localPlayerId ? pos.x : carrier.x;
            targetRz = carrier.id === localPlayerId ? pos.z : carrier.y;
            const cBaseY =
              carrier.id === localPlayerId
                ? pos.y
                : getWalkableHeight(carrier.x, carrier.y, hasWater);
            targetRy = cBaseY + 2.15 + Math.sin(timeSec * 7) * 0.08;
          }
        }
        entry.handle.root.position.x += (targetRx - entry.handle.root.position.x) * (rp.carriedBy ? 0.55 : 0.25);
        entry.handle.root.position.y += (targetRy - entry.handle.root.position.y) * (rp.carriedBy ? 0.55 : 0.25);
        entry.handle.root.position.z += (targetRz - entry.handle.root.position.z) * (rp.carriedBy ? 0.55 : 0.25);
        const rSpeed = Math.hypot(rp.vx || 0, rp.vy || 0);
        if (rSpeed > 0.35) {
          entry.handle.root.rotation.y = Math.atan2(rp.vx, rp.vy);
        }
        entry.handle.root.rotation.x = rp.alive ? 0 : Math.PI / 2;
        const rRecentlyHit = Boolean(rp.lastHitAt && Date.now() - rp.lastHitAt < 220);
        entry.handle.outfitMat.emissive.set(rRecentlyHit ? '#ef4444' : '#000000');
        entry.handle.outfitMat.emissiveIntensity = rRecentlyHit ? 0.85 : 0;
        const rHpPct = Math.max(0, Math.min(100, Math.round((rp.hp / rp.maxHp) * 100)));
        const rBarColor = rHpPct > 60 ? '#34d399' : rHpPct > 30 ? '#fbbf24' : '#fb7185';
        const wantedKey = `${rp.name}|${rp.alive ? rHpPct : 'KO'}`;
        if (entry.labelEl.dataset.hpKey !== wantedKey) {
          entry.labelEl.dataset.hpKey = wantedKey;
          entry.labelEl.replaceChildren();
          const nameDiv = document.createElement('div');
          nameDiv.className = rp.alive ? 'leading-none' : 'leading-none text-rose-300 font-bold';
          nameDiv.textContent = rp.alive ? rp.name : `${rp.name} • KO`;
          entry.labelEl.appendChild(nameDiv);
          if (rp.alive) {
            const track = document.createElement('div');
            track.className = 'w-14 h-1 rounded-full bg-slate-800/90 mt-1 overflow-hidden mx-auto';
            const fill = document.createElement('div');
            fill.className = 'h-full rounded-full transition-all duration-150';
            fill.style.width = `${rHpPct}%`;
            fill.style.background = rBarColor;
            track.appendChild(fill);
            entry.labelEl.appendChild(track);
          }
        }
        const remoteEquippedKind =
          rp.inventory?.find((it) => it.id === rp.equippedId)?.kind ?? null;
        setAvatarWeapon(entry.handle, remoteEquippedKind);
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

      // Check closest grabbable friend (~3.8 units)
      let closestPlayer: PlayerState | null = null;
      let closestPlayerDist = Infinity;
      if (lpNow && lpNow.alive && !lpNow.carryingId && !lpNow.carriedBy) {
        for (const rp of playersRef.current) {
          if (rp.id === localPlayerId || !rp.alive || rp.carriedBy || rp.carryingId) continue;
          const d = Math.hypot(rp.x - pos.x, rp.y - pos.z);
          if (d < 3.8 && d < closestPlayerDist) {
            closestPlayerDist = d;
            closestPlayer = rp;
          }
        }
      }
      if ((closestPlayer?.id ?? null) !== (nearbyPlayerRef.current?.id ?? null)) {
        nearbyPlayerRef.current = closestPlayer;
        setNearbyPlayer(closestPlayer);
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
        const targetFov = (speed > 2 ? 59 : 54) + rideFovBoostRef.current;
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
          camera.updateProjectionMatrix();
        }
        const { pitch, distance } = orbitRef.current;
        const totalShake = quality.reducedMotion ? 0 : Math.max(pFx.shake || 0, shakeRef.current);
        const shakeX = totalShake ? (Math.random() - 0.5) * totalShake : 0;
        const shakeY = totalShake ? (Math.random() - 0.5) * totalShake : 0;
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
      for (const entry of npcAvatars.values()) {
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
      for (const entry of npcAvatars.values()) {
        for (const d of entry.handle.disposables) d.dispose();
        entry.labelEl.remove();
      }
      for (const tr of activeTracers) {
        scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
      }
      for (const vis of pickupVisuals.values()) {
        disposePickupVisual(vis);
      }
      pickupVisuals.clear();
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
            70% Group Spark Unlocked! Ready to explore on Maps.
          </div>
        )}

        {/* Active Thrill Ride Overlay */}
        {activeRide && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,320px)] rounded-2xl bg-slate-950/90 border border-sky-400/60 backdrop-blur-md p-3 shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-sky-300 truncate">
                  {getRideMeta(activeRide.style).title}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {ridePhase || 'Hold on!'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleExitRide}
                className="min-h-8 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-semibold text-slate-100 cursor-pointer shrink-0"
              >
                Exit (R)
              </button>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-amber-400 transition-all duration-100"
                style={{ width: `${Math.round(rideProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {nearbyLandmark && !activeRide && (
          <div className="absolute top-14 right-3 sm:top-4 sm:right-4 z-20 max-w-[225px] sm:max-w-[255px] rounded-2xl bg-slate-950/90 border border-amber-400/50 backdrop-blur-md p-2.5 sm:p-3 shadow-xl space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono-badge font-semibold uppercase tracking-wider text-amber-400">
                Beacon #{nearbyLandmark.number}
              </span>
              {completedLandmarks.includes(nearbyLandmark.id) && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Sparked
                </span>
              )}
            </div>
            <div className="text-xs font-bold text-slate-100 leading-snug">
              {nearbyLandmark.name}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleRide}
                className="flex-1 min-h-9 px-2.5 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <Compass className="w-3 h-3" />
                Ride (R)
              </button>
              <button
                type="button"
                onClick={() =>
                  onStartChallenge(
                    buildChallengeForLandmark(destination, nearbyLandmark)
                  )
                }
                className="flex-1 min-h-9 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-[11px] inline-flex items-center justify-center gap-1 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Spark (E)
              </button>
              <a
                href={nearbyLandmark.bookingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-9 px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-medium text-[11px] inline-flex items-center justify-center transition"
                title="View on Maps"
              >
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        <CombatHud
          me={localMe}
          players={players}
          nearbyPickup={nearbyPickup}
          nearbyPlayer={nearbyPlayer}
          feed={feed}
          onAttack={handleAttack}
          onPickup={handlePickup}
          onGrabOrThrow={handleGrabOrThrow}
          onBreakFree={handleBreakFree}
          onHeal={handleHeal}
          onEquipSlot={onEquipItem}
          onRespawnNow={handleRespawnNow}
          attackCooldown={attackCooldown}
        />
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
