import type {
  FeedEntry,
  InventoryItem,
  ItemKind,
  NpcState,
  PlayerState,
  RoomState,
  ShotTracer,
  WorldPickup,
} from '../types/game';

export const MAX_HP = 100;
export const NPC_MAX_HP = 60;
export const MAX_INVENTORY_SIZE = 4;
export const RESPAWN_DELAY_MS = 3000;
export const PICKUP_RESPAWN_MS = 18000;
export const NPC_RESPAWN_MS = 15000;
export const FIST_DAMAGE = 16;
export const BAT_DAMAGE = 30;
export const MEDKIT_HEAL = 45;
export const BANDAGE_HEAL = 25;

export interface WeaponStats {
  damage: number;
  range: number;
  cooldownMs: number;
  maxAmmo: number;
  knockPower: number;
  color: string;
  label: string;
}

export function isGunKind(kind: ItemKind | undefined): kind is 'pistol' | 'smg' | 'shotgun' {
  return kind === 'pistol' || kind === 'smg' || kind === 'shotgun';
}

export function getWeaponStats(kind: ItemKind): WeaponStats | null {
  switch (kind) {
    case 'pistol':
      return {
        damage: 22,
        range: 24,
        cooldownMs: 320,
        maxAmmo: 10,
        knockPower: 10,
        color: '#38bdf8',
        label: 'Blaster',
      };
    case 'smg':
      return {
        damage: 13,
        range: 20,
        cooldownMs: 140,
        maxAmmo: 24,
        knockPower: 7,
        color: '#a78bfa',
        label: 'Bubble SMG',
      };
    case 'shotgun':
      return {
        damage: 38,
        range: 13,
        cooldownMs: 650,
        maxAmmo: 6,
        knockPower: 19,
        color: '#fb7185',
        label: 'Scatter',
      };
    default:
      return null;
  }
}

export function getItemDisplayMeta(kind: ItemKind): {
  label: string;
  shortLabel: string;
  color: string;
  isHeal: boolean;
} {
  switch (kind) {
    case 'medkit':
      return { label: 'Medkit', shortLabel: '+45 HP', color: '#f43f5e', isHeal: true };
    case 'bandage':
      return { label: 'Bandage', shortLabel: '+25 HP', color: '#34d399', isHeal: true };
    case 'bat':
      return { label: 'Bonk Bat', shortLabel: '30 DMG', color: '#f59e0b', isHeal: false };
    case 'pistol':
      return { label: 'Blaster', shortLabel: '22 DMG', color: '#38bdf8', isHeal: false };
    case 'smg':
      return { label: 'Bubble SMG', shortLabel: '13 DMG', color: '#a78bfa', isHeal: false };
    case 'shotgun':
      return { label: 'Scatter', shortLabel: '38 DMG', color: '#fb7185', isHeal: false };
  }
}

export function normalizePlayerCombat(player: Partial<PlayerState>, fallbackId: string): PlayerState {
  const maxHp = typeof player.maxHp === 'number' && player.maxHp > 0 ? player.maxHp : MAX_HP;
  const hp = typeof player.hp === 'number' ? Math.max(0, Math.min(maxHp, player.hp)) : maxHp;
  const inventory = Array.isArray(player.inventory)
    ? player.inventory
    : (Object.values(player.inventory || {}) as InventoryItem[]);
  const alive = typeof player.alive === 'boolean' ? player.alive : hp > 0;
  return {
    id: player.id || fallbackId,
    name: player.name || 'Explorer',
    color: player.color || '#f59e0b',
    x: typeof player.x === 'number' ? player.x : 4,
    y: typeof player.y === 'number' ? player.y : 56,
    vx: typeof player.vx === 'number' ? player.vx : 0,
    vy: typeof player.vy === 'number' ? player.vy : 0,
    facing: typeof player.facing === 'number' ? player.facing : Math.PI,
    lastSeen: typeof player.lastSeen === 'number' ? player.lastSeen : Date.now(),
    hp,
    maxHp,
    alive,
    respawnAt: alive ? null : player.respawnAt ?? Date.now() + RESPAWN_DELAY_MS,
    inventory,
    equippedId: player.equippedId ?? null,
    lastHitAt: player.lastHitAt,
    lastAttackAt: player.lastAttackAt,
    knockVx: player.knockVx,
    knockVz: player.knockVz,
    knockTs: player.knockTs,
    throwVy: player.throwVy,
    carriedBy: player.carriedBy ?? null,
    carryingId: player.carryingId ?? null,
  };
}

function pushFeed(feed: FeedEntry[] | undefined, text: string, now: number): FeedEntry[] {
  const list = Array.isArray(feed) ? [...feed] : [];
  list.push({ id: `${now}_${Math.random().toString(36).slice(2, 6)}`, text, ts: now });
  return list.slice(-5);
}

export function spawnDefaultPickups(
  seed: string,
  getRouteX: (z: number) => number
): Record<string, WorldPickup> {
  const specs: { kind: ItemKind; name: string; z: number; offset: number }[] = [
    { kind: 'bat', name: 'Bonk Bat', z: 48, offset: -3.2 },
    { kind: 'medkit', name: 'Medkit', z: 36, offset: 3.6 },
    { kind: 'pistol', name: 'Blaster', z: 26, offset: -4.4 },
    { kind: 'bandage', name: 'Bandage', z: 18, offset: 4.0 },
    { kind: 'smg', name: 'Bubble SMG', z: 8, offset: -3.6 },
    { kind: 'medkit', name: 'Medkit', z: -4, offset: 3.8 },
    { kind: 'shotgun', name: 'Scatter', z: -16, offset: -4.2 },
    { kind: 'bat', name: 'Bonk Bat', z: -28, offset: 4.5 },
    { kind: 'bandage', name: 'Bandage', z: -40, offset: -4.1 },
    { kind: 'pistol', name: 'Blaster', z: -50, offset: 3.4 },
    { kind: 'medkit', name: 'Medkit', z: -58, offset: -3.0 },
  ];
  const prefix = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 12) || 'map';
  const pickups: Record<string, WorldPickup> = {};
  specs.forEach((s, i) => {
    const id = `${prefix}_p${i}`;
    pickups[id] = {
      id,
      kind: s.kind,
      name: s.name,
      x: getRouteX(s.z) + s.offset,
      z: s.z,
      respawnAt: null,
    };
  });
  return pickups;
}

export function isPickupAvailable(pickup: WorldPickup, now = Date.now()): boolean {
  return !pickup.respawnAt || now >= pickup.respawnAt;
}

export function tickPickupRespawns(room: RoomState, now = Date.now()): RoomState {
  let changed = false;
  const nextPickups: Record<string, WorldPickup> = {};
  for (const [id, p] of Object.entries(room.pickups || {})) {
    if (p.respawnAt && now >= p.respawnAt) {
      nextPickups[id] = { ...p, respawnAt: null };
      changed = true;
    } else {
      nextPickups[id] = p;
    }
  }
  return changed ? { ...room, pickups: nextPickups, updatedAt: now } : room;
}

export function applyPickupItem(
  room: RoomState,
  playerId: string,
  pickupId: string,
  now = Date.now()
): RoomState {
  const player = room.players[playerId];
  const pickup = room.pickups?.[pickupId];
  if (!player || !player.alive || !pickup || !isPickupAvailable(pickup, now)) {
    return room;
  }
  if (player.inventory.length >= MAX_INVENTORY_SIZE) {
    return {
      ...room,
      feed: pushFeed(room.feed, `${player.name}'s bag is full (4/4)`, now),
      updatedAt: now,
    };
  }

  const wStats = getWeaponStats(pickup.kind);
  const newItem: InventoryItem = {
    id: `it_${now}_${Math.random().toString(36).slice(2, 6)}`,
    kind: pickup.kind,
    name: pickup.name,
    ammo: wStats?.maxAmmo,
    uses: pickup.kind === 'medkit' || pickup.kind === 'bandage' ? 1 : undefined,
  };
  const inventory = [...player.inventory, newItem];
  const equippedId = player.equippedId ?? newItem.id;

  return {
    ...room,
    players: {
      ...room.players,
      [playerId]: {
        ...player,
        inventory,
        equippedId,
      },
    },
    pickups: {
      ...room.pickups,
      [pickupId]: {
        ...pickup,
        respawnAt: now + PICKUP_RESPAWN_MS,
      },
    },
    feed: pushFeed(room.feed, `${player.name} picked up ${pickup.name}`, now),
    updatedAt: now,
  };
}

export function applyEquipItem(
  room: RoomState,
  playerId: string,
  itemId: string | null,
  now = Date.now()
): RoomState {
  const player = room.players[playerId];
  if (!player || !player.alive) return room;
  const validId =
    itemId && player.inventory.some((it) => it.id === itemId) ? itemId : null;
  return {
    ...room,
    players: {
      ...room.players,
      [playerId]: {
        ...player,
        equippedId: validId,
      },
    },
    updatedAt: now,
  };
}

export function getEquippedDamage(player: PlayerState): number {
  const equipped = player.inventory.find((it) => it.id === player.equippedId);
  if (equipped?.kind === 'bat') return BAT_DAMAGE;
  return FIST_DAMAGE;
}

export function applyMeleeHit(
  room: RoomState,
  attackerId: string,
  targetId: string,
  knockX: number,
  knockZ: number,
  now = Date.now()
): RoomState {
  const attacker = room.players[attackerId];
  const target = room.players[targetId];
  if (!attacker || !target || !attacker.alive || !target.alive || attackerId === targetId) {
    return room;
  }
  const dmg = getEquippedDamage(attacker);
  const nextHp = Math.max(0, target.hp - dmg);
  const ko = nextHp <= 0;

  const updatedTarget: PlayerState = {
    ...target,
    hp: nextHp,
    alive: !ko,
    respawnAt: ko ? now + RESPAWN_DELAY_MS : null,
    // Respawn with NOTHING: immediately wipe inventory & equipped slot on KO
    inventory: ko ? [] : target.inventory,
    equippedId: ko ? null : target.equippedId,
    carriedBy: ko ? null : target.carriedBy,
    carryingId: ko ? null : target.carryingId,
    lastHitAt: now,
    knockVx: knockX,
    knockVz: knockZ,
    throwVy: 4.5,
    knockTs: now,
  };

  const weaponLabel =
    attacker.inventory.find((it) => it.id === attacker.equippedId)?.name || 'Fists';
  const feedText = ko
    ? `${attacker.name} KO'd ${target.name} (${weaponLabel})`
    : `${attacker.name} bonked ${target.name} (-${dmg} HP)`;

  const nextPlayers: Record<string, PlayerState> = {
    ...room.players,
    [attackerId]: {
      ...attacker,
      lastAttackAt: now,
    },
    [targetId]: updatedTarget,
  };
  // If KO'd player was carrying someone or being carried, unlink cleanly
  if (ko && target.carryingId && nextPlayers[target.carryingId]) {
    nextPlayers[target.carryingId] = { ...nextPlayers[target.carryingId], carriedBy: null };
  }
  if (ko && target.carriedBy && nextPlayers[target.carriedBy]) {
    nextPlayers[target.carriedBy] = { ...nextPlayers[target.carriedBy], carryingId: null };
  }

  return {
    ...room,
    players: nextPlayers,
    feed: pushFeed(room.feed, feedText, now),
    updatedAt: now,
  };
}

export function applyUseHeal(
  room: RoomState,
  playerId: string,
  itemId?: string | null,
  now = Date.now()
): RoomState {
  const player = room.players[playerId];
  if (!player || !player.alive || player.hp >= player.maxHp) return room;

  const healItem =
    (itemId
      ? player.inventory.find(
          (it) => it.id === itemId && (it.kind === 'medkit' || it.kind === 'bandage')
        )
      : null) ||
    player.inventory.find((it) => it.kind === 'medkit' || it.kind === 'bandage');
  if (!healItem) return room;

  const amount = healItem.kind === 'medkit' ? MEDKIT_HEAL : BANDAGE_HEAL;
  const nextHp = Math.min(player.maxHp, player.hp + amount);
  const inventory = player.inventory.filter((it) => it.id !== healItem.id);
  const equippedId =
    player.equippedId === healItem.id ? inventory[0]?.id ?? null : player.equippedId;

  return {
    ...room,
    players: {
      ...room.players,
      [playerId]: {
        ...player,
        hp: nextHp,
        inventory,
        equippedId,
      },
    },
    feed: pushFeed(room.feed, `${player.name} used ${healItem.name} (+${nextHp - player.hp} HP)`, now),
    updatedAt: now,
  };
}

export function applyRespawnPlayer(
  room: RoomState,
  playerId: string,
  spawnX: number,
  spawnZ: number,
  now = Date.now()
): RoomState {
  const player = room.players[playerId];
  if (!player) return room;
  return {
    ...room,
    players: {
      ...room.players,
      [playerId]: {
        ...player,
        hp: player.maxHp,
        alive: true,
        respawnAt: null,
        // Always respawn with NOTHING
        inventory: [],
        equippedId: null,
        x: spawnX,
        y: spawnZ,
        vx: 0,
        vy: 0,
        knockVx: 0,
        knockVz: 0,
        throwVy: 0,
        carriedBy: null,
        carryingId: null,
        lastSeen: now,
      },
    },
    feed: pushFeed(room.feed, `${player.name} respawned fresh`, now),
    updatedAt: now,
  };
}

export function applyGrabPlayer(
  room: RoomState,
  carrierId: string,
  targetId: string,
  now = Date.now()
): RoomState {
  const carrier = room.players[carrierId];
  const target = room.players[targetId];
  if (
    !carrier ||
    !target ||
    carrierId === targetId ||
    !carrier.alive ||
    !target.alive ||
    carrier.carryingId ||
    carrier.carriedBy ||
    target.carriedBy ||
    target.carryingId
  ) {
    return room;
  }
  return {
    ...room,
    players: {
      ...room.players,
      [carrierId]: { ...carrier, carryingId: targetId },
      [targetId]: { ...target, carriedBy: carrierId, vx: 0, vy: 0 },
    },
    feed: pushFeed(room.feed, `${carrier.name} grabbed ${target.name}!`, now),
    updatedAt: now,
  };
}

export function applyThrowPlayer(
  room: RoomState,
  carrierId: string,
  throwVx: number,
  throwVy: number,
  throwVz: number,
  now = Date.now()
): RoomState {
  const carrier = room.players[carrierId];
  if (!carrier || !carrier.carryingId) return room;
  const targetId = carrier.carryingId;
  const target = room.players[targetId];
  const nextPlayers: Record<string, PlayerState> = {
    ...room.players,
    [carrierId]: { ...carrier, carryingId: null },
  };
  let feed = room.feed;
  if (target) {
    nextPlayers[targetId] = {
      ...target,
      carriedBy: null,
      knockVx: throwVx,
      knockVz: throwVz,
      throwVy,
      knockTs: now,
    };
    feed = pushFeed(feed, `${carrier.name} YEETED ${target.name}!`, now);
  }
  return {
    ...room,
    players: nextPlayers,
    feed,
    updatedAt: now,
  };
}

export function applyBreakFree(
  room: RoomState,
  targetId: string,
  now = Date.now()
): RoomState {
  const target = room.players[targetId];
  if (!target || !target.carriedBy) return room;
  const carrierId = target.carriedBy;
  const carrier = room.players[carrierId];
  const nextPlayers: Record<string, PlayerState> = {
    ...room.players,
    [targetId]: {
      ...target,
      carriedBy: null,
      throwVy: 5.5,
      knockTs: now,
    },
  };
  if (carrier) {
    nextPlayers[carrierId] = { ...carrier, carryingId: null };
  }
  return {
    ...room,
    players: nextPlayers,
    feed: pushFeed(room.feed, `${target.name} broke free!`, now),
    updatedAt: now,
  };
}

export function spawnDefaultNpcs(
  seed: string,
  getRouteX: (z: number) => number
): Record<string, NpcState> {
  const roster: { name: string; color: string; z: number; offset: number; mood: NpcState['mood'] }[] = [
    { name: 'Chai Bot', color: '#f59e0b', z: 40, offset: 5.5, mood: 'chill' },
    { name: 'Golu', color: '#ec4899', z: 22, offset: -5.8, mood: 'flee' },
    { name: 'Babu Rao', color: '#22c55e', z: 4, offset: 5.2, mood: 'bonk' },
    { name: 'Pappu', color: '#38bdf8', z: -14, offset: -5.5, mood: 'flee' },
    { name: 'Raju', color: '#a78bfa', z: -34, offset: 5.4, mood: 'chill' },
    { name: 'Circuit', color: '#fb7185', z: -50, offset: -5.0, mood: 'bonk' },
  ];
  const prefix = seed.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 12) || 'map';
  const npcs: Record<string, NpcState> = {};
  roster.forEach((r, i) => {
    const id = `${prefix}_npc${i}`;
    const hx = getRouteX(r.z) + r.offset;
    npcs[id] = {
      id,
      name: r.name,
      color: r.color,
      x: hx,
      z: r.z,
      homeX: hx,
      homeZ: r.z,
      facing: Math.PI,
      hp: NPC_MAX_HP,
      maxHp: NPC_MAX_HP,
      alive: true,
      respawnAt: null,
      mood: r.mood,
    };
  });
  return npcs;
}

export function tickNpcRespawns(room: RoomState, now = Date.now()): RoomState {
  let changed = false;
  const nextNpcs: Record<string, NpcState> = {};
  for (const [id, npc] of Object.entries(room.npcs || {})) {
    if (!npc.alive && npc.respawnAt && now >= npc.respawnAt) {
      nextNpcs[id] = {
        ...npc,
        hp: npc.maxHp,
        alive: true,
        respawnAt: null,
        x: npc.homeX,
        z: npc.homeZ,
      };
      changed = true;
    } else {
      nextNpcs[id] = npc;
    }
  }
  return changed ? { ...room, npcs: nextNpcs, updatedAt: now } : room;
}

function makeDropPickup(npc: NpcState, now: number): WorldPickup {
  const pool: { kind: ItemKind; name: string }[] = [
    { kind: 'medkit', name: 'Medkit' },
    { kind: 'bandage', name: 'Bandage' },
    { kind: 'pistol', name: 'Blaster' },
    { kind: 'smg', name: 'Bubble SMG' },
    { kind: 'shotgun', name: 'Scatter' },
  ];
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: `drop_${npc.id}_${now}`,
    kind: pick.kind,
    name: pick.name,
    x: npc.x,
    z: npc.z,
    respawnAt: null,
  };
}

export function applyNpcHit(
  room: RoomState,
  attackerName: string,
  npcId: string,
  damage: number,
  now = Date.now(),
  weaponLabel = 'Fists'
): RoomState {
  const npc = room.npcs?.[npcId];
  if (!npc || !npc.alive) return room;
  const nextHp = Math.max(0, npc.hp - damage);
  const ko = nextHp <= 0;
  const updatedNpc: NpcState = {
    ...npc,
    hp: nextHp,
    alive: !ko,
    respawnAt: ko ? now + NPC_RESPAWN_MS : null,
    lastHitAt: now,
  };
  const nextPickups = { ...(room.pickups || {}) };
  if (ko) {
    const drop = makeDropPickup(npc, now);
    nextPickups[drop.id] = drop;
  }
  const feedText = ko
    ? `${attackerName} KO'd ${npc.name} (${weaponLabel}) — loot dropped!`
    : `${attackerName} hit ${npc.name} (-${damage} HP)`;
  return {
    ...room,
    npcs: {
      ...room.npcs,
      [npcId]: updatedNpc,
    },
    pickups: nextPickups,
    feed: pushFeed(room.feed, feedText, now),
    updatedAt: now,
  };
}

export function applyFireWeapon(
  room: RoomState,
  shooterId: string,
  originX: number,
  originZ: number,
  hitX: number,
  hitZ: number,
  targetKind: 'player' | 'npc' | 'none',
  targetId: string | null,
  now = Date.now()
): RoomState {
  const shooter = room.players[shooterId];
  if (!shooter || !shooter.alive) return room;
  const equipped = shooter.inventory.find((it) => it.id === shooter.equippedId);
  if (!equipped || !isGunKind(equipped.kind)) return room;
  const stats = getWeaponStats(equipped.kind);
  if (!stats) return room;

  const ammoLeft = (equipped.ammo ?? stats.maxAmmo) - 1;
  const nextInv =
    ammoLeft <= 0
      ? shooter.inventory.filter((it) => it.id !== equipped.id)
      : shooter.inventory.map((it) =>
          it.id === equipped.id ? { ...it, ammo: ammoLeft } : it
        );
  const nextEquippedId = ammoLeft <= 0 ? nextInv[0]?.id ?? null : equipped.id;

  const lastShot: ShotTracer = {
    id: `sh_${now}_${Math.random().toString(36).slice(2, 5)}`,
    x: originX,
    z: originZ,
    tx: hitX,
    tz: hitZ,
    color: stats.color,
    ts: now,
  };

  let nextRoom: RoomState = {
    ...room,
    players: {
      ...room.players,
      [shooterId]: {
        ...shooter,
        inventory: nextInv,
        equippedId: nextEquippedId,
        lastAttackAt: now,
      },
    },
    lastShot,
    updatedAt: now,
  };

  if (targetKind === 'player' && targetId && targetId !== shooterId) {
    const target = nextRoom.players[targetId];
    if (target && target.alive) {
      const dx = hitX - originX;
      const dz = hitZ - originZ;
      const len = Math.hypot(dx, dz) || 1;
      const nextHp = Math.max(0, target.hp - stats.damage);
      const ko = nextHp <= 0;
      const nextPlayers: Record<string, PlayerState> = {
        ...nextRoom.players,
        [targetId]: {
          ...target,
          hp: nextHp,
          alive: !ko,
          respawnAt: ko ? now + RESPAWN_DELAY_MS : null,
          inventory: ko ? [] : target.inventory,
          equippedId: ko ? null : target.equippedId,
          carriedBy: ko ? null : target.carriedBy,
          carryingId: ko ? null : target.carryingId,
          lastHitAt: now,
          knockVx: (dx / len) * stats.knockPower,
          knockVz: (dz / len) * stats.knockPower,
          throwVy: 5.5,
          knockTs: now,
        },
      };
      if (ko && target.carryingId && nextPlayers[target.carryingId]) {
        nextPlayers[target.carryingId] = { ...nextPlayers[target.carryingId], carriedBy: null };
      }
      if (ko && target.carriedBy && nextPlayers[target.carriedBy]) {
        nextPlayers[target.carriedBy] = { ...nextPlayers[target.carriedBy], carryingId: null };
      }
      const msg = ko
        ? `${shooter.name} blasted ${target.name} (${stats.label})!`
        : `${shooter.name} tagged ${target.name} (-${stats.damage} HP)`;
      nextRoom = {
        ...nextRoom,
        players: nextPlayers,
        feed: pushFeed(nextRoom.feed, msg, now),
      };
    }
  } else if (targetKind === 'npc' && targetId) {
    nextRoom = applyNpcHit(nextRoom, shooter.name, targetId, stats.damage, now, stats.label);
  }

  return nextRoom;
}
