import type { ChallengeState, FeedEntry, PlayerState, RoomState } from '../types/game';
import { MAX_HP, normalizePlayerCombat } from './combatLogic';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const PLAYER_COLORS = [
  '#f59e0b',
  '#38bdf8',
  '#fb7185',
  '#34d399',
  '#a78bfa',
  '#f97316',
] as const;

export const PLAYER_TTL_MS = 15000;

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

export function createPlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8);
  }
  return `p_${Math.random().toString(36).slice(2, 10)}`;
}

export function computeSparkReward(landmarkCount: number): number {
  return Math.max(25, Math.ceil(100 / Math.max(2, landmarkCount)));
}

export function createDefaultRoomState(code: string, hostId: string): RoomState {
  return {
    code: code.toUpperCase(),
    hostId,
    stage: 'lobby',
    selectedPlace: null,
    groupSpark: 0,
    completedLandmarks: [],
    activeChallenge: null,
    celebrationTick: 0,
    lastEvent: null,
    players: {},
    pickups: {},
    npcs: {},
    lastShot: null,
    feed: [],
    updatedAt: Date.now(),
  };
}

export function makeInitialPlayer(
  id: string,
  name: string,
  color: string,
  now = Date.now()
): PlayerState {
  return {
    id,
    name,
    color,
    x: 4 + (Math.random() - 0.5) * 4,
    y: 56 + (Math.random() - 0.5) * 4,
    vx: 0,
    vy: 0,
    facing: Math.PI,
    lastSeen: now,
    hp: MAX_HP,
    maxHp: MAX_HP,
    alive: true,
    respawnAt: null,
    inventory: [],
    equippedId: null,
  };
}

export function normalizeRoomState(
  raw: Partial<RoomState> | null | undefined,
  fallbackCode: string,
  fallbackHostId: string
): RoomState {
  const base = createDefaultRoomState(fallbackCode, fallbackHostId);
  if (!raw) return base;
  const completedLandmarks: string[] = Array.isArray(raw.completedLandmarks)
    ? raw.completedLandmarks
    : (Object.values(raw.completedLandmarks || {}) as string[]);

  const activeChallenge: ChallengeState | null = raw.activeChallenge
    ? {
        ...raw.activeChallenge,
        options: Array.isArray(raw.activeChallenge.options)
          ? (raw.activeChallenge.options as [string, string, string, string])
          : (Object.values(raw.activeChallenge.options || {}) as [
              string,
              string,
              string,
              string,
            ]),
        votes: raw.activeChallenge.votes || {},
      }
    : null;

  const rawPlayers = raw.players || {};
  const players: Record<string, PlayerState> = {};
  for (const [id, p] of Object.entries(rawPlayers)) {
    if (p) players[id] = normalizePlayerCombat(p, id);
  }
  const feed: FeedEntry[] = Array.isArray(raw.feed)
    ? raw.feed
    : (Object.values(raw.feed || {}) as FeedEntry[]);

  return {
    ...base,
    ...raw,
    completedLandmarks,
    activeChallenge,
    players,
    pickups: raw.pickups || {},
    npcs: raw.npcs || {},
    lastShot: raw.lastShot ?? null,
    feed,
  };
}

export function pruneStalePlayers(
  room: RoomState,
  now = Date.now()
): RoomState {
  const active: Record<string, PlayerState> = {};
  for (const [id, p] of Object.entries(room.players || {})) {
    if (p && now - (p.lastSeen || 0) < PLAYER_TTL_MS) {
      active[id] = p;
    }
  }
  // Clear stale grab/carry links if partner disconnected
  for (const id of Object.keys(active)) {
    const p = active[id];
    if (p.carryingId && !active[p.carryingId]) {
      active[id] = { ...p, carryingId: null };
    }
    if (p.carriedBy && !active[p.carriedBy]) {
      active[id] = { ...active[id], carriedBy: null };
    }
  }
  const ids = Object.keys(active);
  let hostId = room.hostId;
  if (ids.length > 0 && !active[hostId]) {
    hostId = ids[0];
  }
  return { ...room, hostId, players: active };
}

export function applySelectPlace(
  room: RoomState,
  stage: RoomState['stage'],
  selectedPlace?: string | null,
  now = Date.now()
): RoomState {
  const next: RoomState = {
    ...room,
    stage,
    updatedAt: now,
  };
  if (selectedPlace !== undefined) {
    const changed = room.selectedPlace !== selectedPlace;
    next.selectedPlace = selectedPlace;
    if (changed) {
      next.groupSpark = 0;
      next.completedLandmarks = [];
      next.activeChallenge = null;
      next.pickups = {};
      next.npcs = {};
      next.lastShot = null;
    }
  }
  return next;
}

export function resolveChallenge(
  room: RoomState,
  now = Date.now()
): RoomState {
  if (!room.activeChallenge || room.activeChallenge.resolved) return room;
  const challenge: ChallengeState = {
    ...room.activeChallenge,
    resolved: true,
  };
  const alreadyDone = room.completedLandmarks.includes(challenge.landmarkId);
  const completedLandmarks = alreadyDone
    ? [...room.completedLandmarks]
    : [...room.completedLandmarks, challenge.landmarkId];
  const groupSpark = alreadyDone
    ? room.groupSpark
    : Math.min(100, (room.groupSpark || 0) + (challenge.sparkReward || 25));

  return {
    ...room,
    activeChallenge: challenge,
    completedLandmarks,
    groupSpark,
    celebrationTick: (room.celebrationTick || 0) + 1,
    lastEvent: {
      text: `${challenge.landmarkName} sparked! Group Spark is now ${groupSpark}%`,
      ts: now,
    },
    updatedAt: now,
  };
}

export function applyChallengeVote(
  room: RoomState,
  playerId: string,
  optionIndex: number,
  now = Date.now()
): RoomState {
  if (!room.activeChallenge || room.activeChallenge.resolved) return room;
  const votes = {
    ...(room.activeChallenge.votes || {}),
    [playerId]: optionIndex,
  };
  const updated: RoomState = {
    ...room,
    activeChallenge: {
      ...room.activeChallenge,
      votes,
    },
    updatedAt: now,
  };

  const onlineCount = Math.max(1, Object.keys(room.players || {}).length);
  if (Object.keys(votes).length >= onlineCount) {
    return resolveChallenge(updated, now);
  }
  return updated;
}
