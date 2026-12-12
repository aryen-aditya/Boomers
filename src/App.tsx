import { useCallback, useEffect, useRef, useState } from 'react';
import LobbyScreen from './components/LobbyScreen';
import RoomHeader from './components/RoomHeader';
import DestinationPicker from './components/DestinationPicker';
import { getDestinationByPlace } from './data/destinations';
import { loadMuted, saveMuted, playJoinBlip, playSelectBlip } from './utils/sound';
import {
  loadQualitySettings,
  saveQualitySettings,
} from './utils/qualityManager';
import { PLAYER_COLORS, createPlayerId } from './realtime/roomLogic';
import { RoomClient } from './realtime/roomClient';
import type { QualitySettings, RoomState } from './types/game';

interface SessionInfo {
  roomCode: string;
  player: { id: string; name: string; color: string };
}

export default function App() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [roomState, setRoomState] = useState<RoomState | null>(null);
  const [muted, setMuted] = useState<boolean>(loadMuted);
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

  if (!session || !roomState) {
    return <LobbyScreen onEnterRoom={handleEnterRoom} />;
  }

  const players = Object.values(roomState.players);

  return (
    <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col">
      <RoomHeader
        roomCode={roomState.code}
        hostId={roomState.hostId}
        localPlayerId={session.player.id}
        players={players}
        muted={muted}
        quality={quality}
        onToggleMute={handleToggleMute}
        onChangeQuality={handleChangeQuality}
        onLeave={handleLeave}
      />

      <main className="flex-1 flex flex-col">
        {roomState.stage === 'world' ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <div className="text-xl font-bold text-amber-400">
              3D World Shell Ready ({roomState.selectedPlace})
            </div>
            <p className="text-sm text-slate-400">
              Phase 2 will mount the full Three.js + postprocessing 3D explorer here.
            </p>
            <button
              type="button"
              onClick={() => clientRef.current?.setStage('select')}
              className="min-h-11 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cities
            </button>
          </div>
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
