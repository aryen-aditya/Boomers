import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import LobbyScreen from './components/LobbyScreen';
import RoomHeader from './components/RoomHeader';
import DestinationPicker from './components/DestinationPicker';
import { getDestinationByPlace, getRouteX } from './data/destinations';
import { spawnDefaultNpcs, spawnDefaultPickups } from './realtime/combatLogic';
import {
  loadAmbientEnabled,
  loadMuted,
  playJoinBlip,
  playSelectBlip,
  resolveAmbientKind,
  saveAmbientEnabled,
  saveMuted,
  startAmbient,
  stopAmbient,
} from './utils/sound';
import {
  loadQualitySettings,
  saveQualitySettings,
} from './utils/qualityManager';
import { PLAYER_COLORS, createPlayerId } from './realtime/roomLogic';
import { RoomClient } from './realtime/roomClient';
import type { QualitySettings, RoomState } from './types/game';

const World3DView = lazy(() => import('./components/World3DView'));

interface SessionInfo {
  roomCode: string;
  player: { id: string; name: string; color: string };
}

export default function App() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [muted, setMuted] = useState<boolean>(loadMuted);
  const [ambientEnabled, setAmbientEnabled] = useState<boolean>(loadAmbientEnabled);
  const [quality, setQuality] = useState<QualitySettings>(loadQualitySettings);
  const clientRef = useRef<RoomClient | null>(null);

  useEffect(() => {
    if (!session) return undefined;
    const client = new RoomClient(session.roomCode, session.player, (next) => {
      setRoomState(next);
    });
    clientRef.current = client;
    return () => {
      client.destroy();
      clientRef.current = null;
    };
  }, [session]);

  useEffect(() => {
    const dest = getDestinationByPlace(roomState?.selectedPlace || null);
    document.documentElement.style.setProperty('--dest-accent', dest.accent);
  }, [roomState?.selectedPlace]);

  function handleEnterRoom({
    nickname,
    roomCode,
  }: {
    nickname: string;
    roomCode: string;
  }) {
    const color =
      PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
    const player = { id: createPlayerId(), name: nickname, color };
    playJoinBlip(muted);
    setSession({ roomCode, player });
  }

  function handleLeave() {
    setSession(null);
    setRoomState(null);
  }

  function handleToggleMute() {
    setMuted((prev) => {
      const next = !prev;
      saveMuted(next);
      return next;
    });
  }

  function handleToggleAmbient() {
    setAmbientEnabled((prev) => {
      const next = !prev;
      saveAmbientEnabled(next);
      return next;
    });
  }

  function handleChangeQuality(next: QualitySettings) {
    setQuality(next);
    saveQualitySettings(next);
  }

  const handleSelectPlace = useCallback(
    (placeName: string) => {
      playSelectBlip(muted);
      clientRef.current?.setStage('select', placeName);
    },
    [muted]
  );

  const handleEnterWorld = useCallback(
    (placeName: string) => {
      playSelectBlip(muted);
      clientRef.current?.setStage('world', placeName);
    },
    [muted]
  );

  const handlePositionUpdate = useCallback(
    (x: number, y: number, vx: number, vy: number, facing: number) => {
      clientRef.current?.updatePosition(x, y, vx, vy, facing);
    },
    []
  );

  const activeDestForEffect = getDestinationByPlace(roomState?.selectedPlace || null);
  useEffect(() => {
    if (!session || roomState?.stage !== 'world') return undefined;
    clientRef.current?.ensurePickups(spawnDefaultPickups(activeDestForEffect.id, getRouteX));
    clientRef.current?.ensureNpcs(spawnDefaultNpcs(activeDestForEffect.id, getRouteX));
    const t = setInterval(() => {
      clientRef.current?.tickPickups();
      clientRef.current?.tickNpcs();
    }, 3000);
    return () => clearInterval(t);
  }, [session, roomState?.stage, activeDestForEffect.id]);

  useEffect(() => {
    if (!session || roomState?.stage !== 'world') {
      stopAmbient();
      return undefined;
    }
    const kind = resolveAmbientKind(
      activeDestForEffect.weatherLabel,
      activeDestForEffect.timeOfDay,
      Boolean(activeDestForEffect.look.waterColor)
    );
    startAmbient(kind, ambientEnabled && !muted);
    return () => stopAmbient();
  }, [
    session,
    roomState?.stage,
    activeDestForEffect.weatherLabel,
    activeDestForEffect.timeOfDay,
    activeDestForEffect.look.waterColor,
    ambientEnabled,
    muted,
  ]);

  if (!session || !roomState) {
    return <LobbyScreen onEnterRoom={handleEnterRoom} />;
  }

  const players = Object.values(roomState.players);
  const isWorld = roomState.stage === 'world';
  const activeDest = getDestinationByPlace(roomState.selectedPlace);

  return (
    <div
      className={`${
        isWorld ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      } bg-slate-950 text-slate-100 flex flex-col`}
    >
      <RoomHeader
        roomCode={roomState.code}
        hostId={roomState.hostId}
        localPlayerId={session.player.id}
        players={players}
        muted={muted}
        ambientEnabled={ambientEnabled}
        quality={quality}
        onToggleMute={handleToggleMute}
        onToggleAmbient={handleToggleAmbient}
        onChangeQuality={handleChangeQuality}
        onLeave={handleLeave}
      />

      <main className="flex-1 min-h-0 flex flex-col">
        {isWorld ? (
          <Suspense
            fallback={
              <div className="flex-1 flex items-center justify-center text-sm text-slate-300">
                Loading 3D Explorer...
              </div>
            }
          >
            <World3DView
              destination={activeDest}
              localPlayerId={session.player.id}
              players={players}
              pickups={roomState.pickups || {}}
              npcs={roomState.npcs || {}}
              lastShot={roomState.lastShot || null}
              feed={roomState.feed || []}
              groupSpark={roomState.groupSpark}
              completedLandmarks={roomState.completedLandmarks}
              activeChallenge={roomState.activeChallenge}
              muted={muted}
              quality={quality}
              onPositionUpdate={handlePositionUpdate}
              onPickupItem={(id) => clientRef.current?.pickupItem(id)}
              onEquipItem={(id) => clientRef.current?.equipItem(id)}
              onMeleeHit={(targetId, kx, kz) => clientRef.current?.meleeHit(targetId, kx, kz)}
              onNpcMeleeHit={(npcId, dmg, label) => clientRef.current?.npcMeleeHit(npcId, dmg, label)}
              onFireWeapon={(ox, oz, hx, hz, tk, tid) =>
                clientRef.current?.fireWeapon(ox, oz, hx, hz, tk, tid)
              }
              onMarkAttack={() => clientRef.current?.markAttack()}
              onUseHeal={(itemId) => clientRef.current?.useHeal(itemId)}
              onRespawnSelf={(sx, sz) => clientRef.current?.respawnSelf(sx, sz)}
              onGrabPlayer={(targetId) => clientRef.current?.grabPlayer(targetId)}
              onThrowPlayer={(vx, vy, vz) => clientRef.current?.throwPlayer(vx, vy, vz)}
              onBreakFree={() => clientRef.current?.breakFree()}
              onStartChallenge={(c) => clientRef.current?.startChallenge(c)}
              onCastVote={(idx) => clientRef.current?.castVote(idx)}
              onResolveNow={() => clientRef.current?.resolveNow()}
              onCloseChallenge={() => clientRef.current?.closeChallenge()}
              onBackToCities={() => clientRef.current?.setStage('select')}
            />
          </Suspense>
        ) : (
          <DestinationPicker
            selectedPlace={roomState.selectedPlace}
            onSelectPlace={handleSelectPlace}
            onEnterWorld={handleEnterWorld}
          />
        )}
      </main>
    </div>
  );
}
