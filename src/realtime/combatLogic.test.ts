import { describe, expect, it } from 'vitest';
import {
  applyBreakFree,
  applyFireWeapon,
  applyGrabPlayer,
  applyMeleeHit,
  applyPickupItem,
  applyRespawnPlayer,
  applyThrowPlayer,
  applyUseHeal,
  BAT_DAMAGE,
  FIST_DAMAGE,
  MEDKIT_HEAL,
  spawnDefaultNpcs,
  spawnDefaultPickups,
  tickNpcRespawns,
  tickPickupRespawns,
} from './combatLogic';
import { createDefaultRoomState, makeInitialPlayer } from './roomLogic';

describe('combatLogic pure functions', () => {
  it('picks up items, auto-equips first item, and respawns pickup after timer', () => {
    const now = 1000;
    let room = createDefaultRoomState('BOOM', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'Ada', '#f59e0b', now);
    room.pickups = spawnDefaultPickups('jaipur', () => 0);
    const batId = Object.keys(room.pickups).find((k) => room.pickups[k].kind === 'bat')!;

    room = applyPickupItem(room, 'p1', batId, now);
    expect(room.players.p1.inventory).toHaveLength(1);
    expect(room.players.p1.equippedId).toBe(room.players.p1.inventory[0].id);
    expect(room.pickups[batId].respawnAt).toBeGreaterThan(now);

    const respawned = tickPickupRespawns(room, now + 20_000);
    expect(respawned.pickups[batId].respawnAt).toBeNull();
  });

  it('deals fist and bat damage, KOs at 0 HP, and clears inventory on death and respawn', () => {
    const now = 2000;
    let room = createDefaultRoomState('BOOM', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'Attacker', '#f59e0b', now);
    room.players.p2 = makeInitialPlayer('p2', 'Target', '#38bdf8', now);
    room.pickups = spawnDefaultPickups('rishikesh', () => 0);

    const medId = Object.keys(room.pickups).find((k) => room.pickups[k].kind === 'medkit')!;
    const batId = Object.keys(room.pickups).find((k) => room.pickups[k].kind === 'bat')!;

    // Target carries a medkit
    room = applyPickupItem(room, 'p2', medId, now);
    expect(room.players.p2.inventory).toHaveLength(1);

    // Fist hit
    room = applyMeleeHit(room, 'p1', 'p2', 5, 0, now + 10);
    expect(room.players.p2.hp).toBe(100 - FIST_DAMAGE);
    expect(room.players.p2.alive).toBe(true);

    // Attacker equips bat and finishes target
    room = applyPickupItem(room, 'p1', batId, now + 20);
    for (let i = 0; i < 4; i++) {
      room = applyMeleeHit(room, 'p1', 'p2', 8, 0, now + 30 + i);
    }
    expect(room.players.p2.hp).toBe(0);
    expect(room.players.p2.alive).toBe(false);
    expect(room.players.p2.inventory).toEqual([]);
    expect(room.players.p2.equippedId).toBeNull();

    // Even if someone had items before calling respawn, respawn always clears inventory
    room.players.p2.inventory = [{ id: 'stale', kind: 'bat', name: 'Bonk Bat' }];
    room.players.p2.equippedId = 'stale';
    room = applyRespawnPlayer(room, 'p2', 2, 56, now + 4000);
    expect(room.players.p2.alive).toBe(true);
    expect(room.players.p2.hp).toBe(100);
    expect(room.players.p2.inventory).toEqual([]);
    expect(room.players.p2.equippedId).toBeNull();
    expect(BAT_DAMAGE).toBeGreaterThan(FIST_DAMAGE);
  });

  it('heals player with medkit up to max HP and consumes item', () => {
    const now = 5000;
    let room = createDefaultRoomState('BOOM', 'p1');
    room.players.p1 = { ...makeInitialPlayer('p1', 'Ada', '#f59e0b', now), hp: 40 };
    room.pickups = spawnDefaultPickups('jaipur', () => 0);
    const medId = Object.keys(room.pickups).find((k) => room.pickups[k].kind === 'medkit')!;

    room = applyPickupItem(room, 'p1', medId, now);
    room = applyUseHeal(room, 'p1', null, now + 100);
    expect(room.players.p1.hp).toBe(40 + MEDKIT_HEAL);
    expect(room.players.p1.inventory).toEqual([]);
  });

  it('grabs, throws, and breaks free cleanly', () => {
    const now = 9000;
    let room = createDefaultRoomState('BOOM', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'Carrier', '#f59e0b', now);
    room.players.p2 = makeInitialPlayer('p2', 'Buddy', '#38bdf8', now);

    room = applyGrabPlayer(room, 'p1', 'p2', now);
    expect(room.players.p1.carryingId).toBe('p2');
    expect(room.players.p2.carriedBy).toBe('p1');

    room = applyThrowPlayer(room, 'p1', 12, 11.5, -6, now + 50);
    expect(room.players.p1.carryingId).toBeNull();
    expect(room.players.p2.carriedBy).toBeNull();
    expect(room.players.p2.knockVx).toBe(12);
    expect(room.players.p2.throwVy).toBe(11.5);

    room = applyGrabPlayer(room, 'p1', 'p2', now + 100);
    room = applyBreakFree(room, 'p2', now + 150);
    expect(room.players.p1.carryingId).toBeNull();
    expect(room.players.p2.carriedBy).toBeNull();
  });

  it('fires guns, consumes ammo, kills NPCs, drops loot, and respawns NPCs', () => {
    const now = 12_000;
    let room = createDefaultRoomState('BOOM', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'Shooter', '#f59e0b', now);
    room.pickups = spawnDefaultPickups('jaipur', () => 0);
    room.npcs = spawnDefaultNpcs('jaipur', () => 0);

    const gunId = Object.keys(room.pickups).find((k) => room.pickups[k].kind === 'shotgun')!;
    const npcId = Object.keys(room.npcs)[0];
    room = applyPickupItem(room, 'p1', gunId, now);
    const startPickups = Object.keys(room.pickups).length;

    room = applyFireWeapon(room, 'p1', 0, 0, 5, 0, 'npc', npcId, now + 10);
    expect(room.lastShot?.color).toBe('#fb7185');
    expect(room.players.p1.inventory[0].ammo).toBe(5);
    expect(room.npcs[npcId].hp).toBeLessThan(60);

    // Second shotgun blast finishes the 60 HP NPC and drops loot
    room = applyFireWeapon(room, 'p1', 0, 0, 5, 0, 'npc', npcId, now + 20);
    expect(room.npcs[npcId].alive).toBe(false);
    expect(Object.keys(room.pickups).length).toBe(startPickups + 1);

    const respawned = tickNpcRespawns(room, now + 20_000);
    expect(respawned.npcs[npcId].alive).toBe(true);
    expect(respawned.npcs[npcId].hp).toBe(60);
  });
});
