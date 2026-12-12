import { describe, expect, it } from 'vitest';
import {
  ROOM_CODE_ALPHABET,
  applyChallengeVote,
  applySelectPlace,
  computeSparkReward,
  createDefaultRoomState,
  generateRoomCode,
  makeInitialPlayer,
  pruneStalePlayers,
  resolveChallenge,
} from './roomLogic';

describe('roomLogic pure functions', () => {
  it('generates valid 4-character room codes from allowed alphabet', () => {
    for (let i = 0; i < 25; i++) {
      const code = generateRoomCode();
      expect(code).toHaveLength(4);
      for (const ch of code) {
        expect(ROOM_CODE_ALPHABET).toContain(ch);
      }
    }
  });

  it('computes sparkReward = max(25, ceil(100 / max(2, landmarkCount)))', () => {
    expect(computeSparkReward(1)).toBe(50);
    expect(computeSparkReward(2)).toBe(50);
    expect(computeSparkReward(3)).toBe(34);
    expect(computeSparkReward(4)).toBe(25);
    expect(computeSparkReward(6)).toBe(25);
  });

  it('prunes players unseen for 15s and reassigns host to first remaining player', () => {
    const now = 100_000;
    const room = createDefaultRoomState('K7M2', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'Host', '#f59e0b', now - 16_000);
    room.players.p2 = makeInitialPlayer('p2', 'Buddy', '#38bdf8', now - 2_000);

    const pruned = pruneStalePlayers(room, now);
    expect(Object.keys(pruned.players)).toEqual(['p2']);
    expect(pruned.hostId).toBe('p2');
  });

  it('resets Group Spark, completedLandmarks, and activeChallenge when selectedPlace changes', () => {
    const room = createDefaultRoomState('ABCD', 'p1');
    room.selectedPlace = 'Jaipur';
    room.groupSpark = 75;
    room.completedLandmarks = ['6-0', '6-1'];
    room.activeChallenge = {
      id: 'c1',
      landmarkId: '6-2',
      landmarkName: 'ATV Ride - Jaipur',
      bookingUrl: 'https://www.bucketlistt.com/jaipur/atv-ride-jaipur?ref=midnight-debuggers',
      type: 'Vibe Check',
      prompt: 'Test?',
      options: ['A', 'B', 'C', 'D'],
      sparkReward: 25,
      votes: {},
      resolved: false,
    };

    const next = applySelectPlace(room, 'select', 'Rishikesh');
    expect(next.selectedPlace).toBe('Rishikesh');
    expect(next.groupSpark).toBe(0);
    expect(next.completedLandmarks).toEqual([]);
    expect(next.activeChallenge).toBeNull();
  });

  it('resolves challenge when all online players vote, caps Group Spark at 100, and counts landmarks once', () => {
    const now = 50_000;
    let room = createDefaultRoomState('WXYZ', 'p1');
    room.players.p1 = makeInitialPlayer('p1', 'A', '#f59e0b', now);
    room.players.p2 = makeInitialPlayer('p2', 'B', '#38bdf8', now);
    room.groupSpark = 80;
    room.activeChallenge = {
      id: 'c1',
      landmarkId: 'lm-1',
      landmarkName: 'Splash Bungee (109M)',
      bookingUrl: 'https://www.bucketlistt.com/rishikesh/splash-bungy?ref=midnight-debuggers',
      type: 'Adrenaline Vibe',
      prompt: 'Who jumps first?',
      options: ['Me!', 'RPS', 'Tandem', 'GoPro'],
      sparkReward: 35,
      votes: {},
      resolved: false,
    };

    room = applyChallengeVote(room, 'p1', 0, now);
    expect(room.activeChallenge?.resolved).toBe(false);
    expect(room.groupSpark).toBe(80);

    room = applyChallengeVote(room, 'p2', 2, now);
    expect(room.activeChallenge?.resolved).toBe(true);
    expect(room.groupSpark).toBe(100);
    expect(room.completedLandmarks).toEqual(['lm-1']);

    // Resolving same landmark again should not double-count
    room.activeChallenge = {
      ...room.activeChallenge!,
      resolved: false,
    };
    const reResolved = resolveChallenge(room, now);
    expect(reResolved.completedLandmarks).toEqual(['lm-1']);
    expect(reResolved.groupSpark).toBe(100);
  });
});
