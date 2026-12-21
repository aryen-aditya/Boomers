import {
  ref,
  onValue,
  onDisconnect,
  runTransaction,
  update,
  remove,
} from 'firebase/database';
import type {
  ChallengeState,
  NpcState,
  PlayerState,
  RoomStage,
  RoomState,
  WorldPickup,
} from '../types/game';
import { getRealtimeDb, isFirebaseConfigured } from './firebaseConfig';
import {
  applyBreakFree,
  applyEquipItem,
  applyFireWeapon,
  applyGrabPlayer,
  applyMeleeHit,
  applyNpcHit,
  applyPickupItem,
  applyRespawnPlayer,
  applyThrowPlayer,
  applyUseHeal,
  tickNpcRespawns,
  tickPickupRespawns,
} from './combatLogic';
import {
  applyChallengeVote,
  applySelectPlace,
  createDefaultRoomState,
  makeInitialPlayer,
  normalizeRoomState,
  pruneStalePlayers,
  resolveChallenge,
} from './roomLogic';

const CHANNEL_PREFIX = 'mdg_channel_';
const STORAGE_PREFIX = 'mdg_room_';

export type RoomUpdateListener = (room: RoomState) => void;

interface RoomTransport {
  updatePosition(x: number, y: number, vx: number, vy: number, facing: number): void;
  mutate(updater: (room: RoomState) => RoomState): void;
  destroy(): void;
}

function readStoredRoom(code: string): RoomState | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${code}`);
    if (!raw) return null;
    return JSON.parse(raw) as RoomState;
  } catch {
    return null;
  }
}

function writeStoredRoom(code: string, state: RoomState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${code}`, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

class LocalTransport implements RoomTransport {
  private code: string;
  private playerId: string;
  private onUpdate: RoomUpdateListener;
  private channel: BroadcastChannel | null;
  private heartbeatTimer: ReturnType<typeof setInterval>;

  constructor(code: string, player: PlayerState, onUpdate: RoomUpdateListener) {
    this.code = code;
    this.playerId = player.id;
    this.onUpdate = onUpdate;
    this.channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(`${CHANNEL_PREFIX}${this.code}`)
        : null;

    if (this.channel) {
      this.channel.addEventListener('message', this.handleMessage);
    }
    window.addEventListener('storage', this.handleStorage);
    window.addEventListener('beforeunload', this.handleUnload);
    window.addEventListener('pagehide', this.handleUnload);

    const existing = readStoredRoom(this.code);
    const room = existing
      ? pruneStalePlayers(normalizeRoomState(existing, this.code, player.id))
      : createDefaultRoomState(this.code, player.id);

    if (!room.hostId || !room.players[room.hostId]) {
      room.hostId = Object.keys(room.players)[0] || player.id;
    }
    room.players[player.id] = player;
    this.commit(room, true);

    this.heartbeatTimer = setInterval(() => {
      this.mutate((draft) => {
        if (!draft.players[this.playerId]) return draft;
        return {
          ...draft,
          players: {
            ...draft.players,
            [this.playerId]: {
              ...draft.players[this.playerId],
              lastSeen: Date.now(),
            },
          },
        };
      }, false);
    }, 3000);
  }

  private handleMessage = (event: MessageEvent) => {
    if (event?.data?.type === 'ROOM_STATE') {
      const cleaned = pruneStalePlayers(
        normalizeRoomState(event.data.state, this.code, this.playerId)
      );
      this.onUpdate(cleaned);
    }
  };

  private handleStorage = (event: StorageEvent) => {
    if (event.key === `${STORAGE_PREFIX}${this.code}` && event.newValue) {
      try {
        const parsed = JSON.parse(event.newValue) as RoomState;
        this.onUpdate(
          pruneStalePlayers(normalizeRoomState(parsed, this.code, this.playerId))
        );
      } catch {
        // Ignore malformed storage snapshot
      }
    }
  };

  private handleUnload = () => {
    this.removeSelf();
  };

  private getLatest(): RoomState {
    const stored = readStoredRoom(this.code);
    return stored
      ? pruneStalePlayers(normalizeRoomState(stored, this.code, this.playerId))
      : createDefaultRoomState(this.code, this.playerId);
  }

  private commit(room: RoomState, notifyLocal = true): RoomState {
    const cleaned = pruneStalePlayers({ ...room, updatedAt: Date.now() });
    writeStoredRoom(this.code, cleaned);
    if (this.channel) {
      this.channel.postMessage({ type: 'ROOM_STATE', state: cleaned });
    }
    if (notifyLocal) {
      this.onUpdate(cleaned);
    }
    return cleaned;
  }

  mutate(updater: (room: RoomState) => RoomState, notifyLocal = true): void {
    const current = this.getLatest();
    const next = updater(structuredClone(current));
    this.commit(next, notifyLocal);
  }

  updatePosition(x: number, y: number, vx: number, vy: number, facing: number): void {
    const current = this.getLatest();
    const me = current.players[this.playerId];
    if (!me) return;
    current.players[this.playerId] = {
      ...me,
      x,
      y,
      vx,
      vy,
      facing,
      lastSeen: Date.now(),
    };
    this.commit(current, false);
  }

  private removeSelf(): void {
    const current = readStoredRoom(this.code);
    if (current?.players?.[this.playerId]) {
      delete current.players[this.playerId];
      this.commit(current, false);
    }
  }

  destroy(): void {
    clearInterval(this.heartbeatTimer);
    if (this.channel) {
      this.channel.removeEventListener('message', this.handleMessage);
      this.channel.close();
    }
    window.removeEventListener('storage', this.handleStorage);
    window.removeEventListener('beforeunload', this.handleUnload);
    window.removeEventListener('pagehide', this.handleUnload);
    this.removeSelf();
  }
}

function stripUndefinedDeep<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return val;
}

class FirebaseTransport implements RoomTransport {
  private code: string;
  private playerId: string;
  private roomRef;
  private playerRef;
  private unsubscribe: () => void;
  private heartbeatTimer: ReturnType<typeof setInterval>;

  constructor(code: string, player: PlayerState, onUpdate: RoomUpdateListener) {
    this.code = code;
    this.playerId = player.id;
    const db = getRealtimeDb()!;
    this.roomRef = ref(db, `rooms/${this.code}`);
    this.playerRef = ref(db, `rooms/${this.code}/players/${this.playerId}`);

    window.addEventListener('beforeunload', this.handleUnload);
    window.addEventListener('pagehide', this.handleUnload);

    this.unsubscribe = onValue(this.roomRef, (snap) => {
      const val = snap.val() as Partial<RoomState> | null;
      if (!val) return;
      onUpdate(
        pruneStalePlayers(normalizeRoomState(val, this.code, this.playerId))
      );
    });

    onDisconnect(this.playerRef).remove().catch(() => {});

    runTransaction(this.roomRef, (current) => {
      const room = pruneStalePlayers(
        normalizeRoomState(current as Partial<RoomState> | null, this.code, player.id)
      );
      if (!room.hostId || !room.players[room.hostId]) {
        room.hostId = Object.keys(room.players)[0] || player.id;
      }
      room.players[player.id] = player;
      room.updatedAt = Date.now();
      return stripUndefinedDeep(room);
    }).catch(() => {});

    this.heartbeatTimer = setInterval(() => {
      update(this.playerRef, { lastSeen: Date.now() }).catch(() => {});
    }, 4000);
  }

  private handleUnload = () => {
    remove(this.playerRef).catch(() => {});
  };

  mutate(updater: (room: RoomState) => RoomState): void {
    runTransaction(this.roomRef, (current) => {
      const draft = pruneStalePlayers(
        normalizeRoomState(current as Partial<RoomState> | null, this.code, this.playerId)
      );
      return stripUndefinedDeep(updater(draft));
    }).catch(() => {});
  }

  updatePosition(x: number, y: number, vx: number, vy: number, facing: number): void {
    update(this.playerRef, {
      x,
      y,
      vx,
      vy,
      facing,
      lastSeen: Date.now(),
    }).catch(() => {});
  }

  destroy(): void {
    clearInterval(this.heartbeatTimer);
    this.unsubscribe();
    window.removeEventListener('beforeunload', this.handleUnload);
    window.removeEventListener('pagehide', this.handleUnload);
    remove(this.playerRef).catch(() => {});
  }
}

export class RoomClient {
  readonly code: string;
  readonly playerId: string;
  readonly mode: 'firebase' | 'local';
  private transport: RoomTransport;
  private lastPosWrite = 0;

  constructor(
    roomCode: string,
    player: { id: string; name: string; color: string },
    onUpdate: RoomUpdateListener
  ) {
    this.code = roomCode.toUpperCase();
    this.playerId = player.id;
    this.mode = isFirebaseConfigured() ? 'firebase' : 'local';
    const initialPlayer = makeInitialPlayer(player.id, player.name, player.color);

    this.transport =
      this.mode === 'firebase'
        ? new FirebaseTransport(this.code, initialPlayer, onUpdate)
        : new LocalTransport(this.code, initialPlayer, onUpdate);
  }

  // Throttled to ~10 writes per second
  updatePosition(x: number, y: number, vx: number, vy: number, facing: number): void {
    const now = performance.now();
    if (now - this.lastPosWrite < 95) return;
    this.lastPosWrite = now;
    this.transport.updatePosition(x, y, vx, vy, facing);
  }

  setStage(stage: RoomStage, selectedPlace?: string | null): void {
    this.transport.mutate((draft) => applySelectPlace(draft, stage, selectedPlace));
  }

  startChallenge(challenge: Omit<ChallengeState, 'votes' | 'resolved'>): void {
    this.transport.mutate((draft) => ({
      ...draft,
      activeChallenge: {
        ...challenge,
        votes: {},
        resolved: false,
      },
      updatedAt: Date.now(),
    }));
  }

  castVote(optionIndex: number): void {
    this.transport.mutate((draft) =>
      applyChallengeVote(draft, this.playerId, optionIndex)
    );
  }

  resolveNow(): void {
    this.transport.mutate((draft) => resolveChallenge(draft));
  }

  closeChallenge(): void {
    this.transport.mutate((draft) => ({
      ...draft,
      activeChallenge: null,
      updatedAt: Date.now(),
    }));
  }

  ensurePickups(pickups: Record<string, WorldPickup>): void {
    this.transport.mutate((draft) => {
      if (draft.pickups && Object.keys(draft.pickups).length > 0) {
        return tickPickupRespawns(draft);
      }
      return {
        ...draft,
        pickups,
        updatedAt: Date.now(),
      };
    });
  }

  tickPickups(): void {
    this.transport.mutate((draft) => tickPickupRespawns(draft));
  }

  pickupItem(pickupId: string): void {
    this.transport.mutate((draft) => applyPickupItem(draft, this.playerId, pickupId));
  }

  equipItem(itemId: string | null): void {
    this.transport.mutate((draft) => applyEquipItem(draft, this.playerId, itemId));
  }

  meleeHit(targetId: string, knockX: number, knockZ: number): void {
    this.transport.mutate((draft) =>
      applyMeleeHit(draft, this.playerId, targetId, knockX, knockZ)
    );
  }

  markAttack(): void {
    this.transport.mutate((draft) => {
      const me = draft.players[this.playerId];
      if (!me || !me.alive) return draft;
      return {
        ...draft,
        players: {
          ...draft.players,
          [this.playerId]: { ...me, lastAttackAt: Date.now() },
        },
        updatedAt: Date.now(),
      };
    });
  }

  useHeal(itemId?: string | null): void {
    this.transport.mutate((draft) => applyUseHeal(draft, this.playerId, itemId));
  }

  respawnSelf(spawnX: number, spawnZ: number): void {
    this.transport.mutate((draft) =>
      applyRespawnPlayer(draft, this.playerId, spawnX, spawnZ)
    );
  }

  grabPlayer(targetId: string): void {
    this.transport.mutate((draft) => applyGrabPlayer(draft, this.playerId, targetId));
  }

  throwPlayer(vx: number, vy: number, vz: number): void {
    this.transport.mutate((draft) => applyThrowPlayer(draft, this.playerId, vx, vy, vz));
  }

  breakFree(): void {
    this.transport.mutate((draft) => applyBreakFree(draft, this.playerId));
  }

  ensureNpcs(npcs: Record<string, NpcState>): void {
    this.transport.mutate((draft) => {
      if (draft.npcs && Object.keys(draft.npcs).length > 0) {
        return tickNpcRespawns(draft);
      }
      return { ...draft, npcs, updatedAt: Date.now() };
    });
  }

  tickNpcs(): void {
    this.transport.mutate((draft) => tickNpcRespawns(draft));
  }

  npcMeleeHit(npcId: string, damage: number, weaponLabel: string): void {
    this.transport.mutate((draft) => {
      const me = draft.players[this.playerId];
      if (!me || !me.alive) return draft;
      return applyNpcHit(draft, me.name, npcId, damage, Date.now(), weaponLabel);
    });
  }

  fireWeapon(
    originX: number,
    originZ: number,
    hitX: number,
    hitZ: number,
    targetKind: 'player' | 'npc' | 'none',
    targetId: string | null
  ): void {
    this.transport.mutate((draft) =>
      applyFireWeapon(
        draft,
        this.playerId,
        originX,
        originZ,
        hitX,
        hitZ,
        targetKind,
        targetId
      )
    );
  }

  destroy(): void {
    this.transport.destroy();
  }
}
