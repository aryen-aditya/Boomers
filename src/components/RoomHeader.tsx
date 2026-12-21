import { useState } from 'react';
import {
  Copy,
  Check,
  LogOut,
  Users,
  Volume2,
  VolumeX,
  Share2,
  Crown,
  SlidersHorizontal,
} from 'lucide-react';
import type { PlayerState, QualitySettings } from '../types/game';
import QualityMenu from './QualityMenu';

interface RoomHeaderProps {
  roomCode: string;
  hostId: string;
  localPlayerId: string;
  players: PlayerState[];
  muted: boolean;
  ambientEnabled: boolean;
  quality: QualitySettings;
  onToggleMute: () => void;
  onToggleAmbient: () => void;
  onChangeQuality: (next: QualitySettings) => void;
  onLeave: () => void;
}

export default function RoomHeader({
  roomCode,
  hostId,
  localPlayerId,
  players,
  muted,
  ambientEnabled,
  quality,
  onToggleMute,
  onToggleAmbient,
  onChangeQuality,
  onLeave,
}: RoomHeaderProps) {
  const [copiedMode, setCopiedMode] = useState<'code' | 'invite' | null>(null);
  const [showGraphics, setShowGraphics] = useState(false);

  async function handleCopy(mode: 'code' | 'invite') {
    const text =
      mode === 'invite'
        ? `${window.location.origin}/?room=${roomCode}`
        : roomCode;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <header className="relative sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800 pt-[env(safe-area-inset-top)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleCopy('code')}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 flex items-center gap-1.5 transition cursor-pointer"
          >
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              ROOM
            </span>
            <span className="font-mono-badge font-bold tracking-[0.2em] text-amber-400 text-sm">
              {roomCode}
            </span>
            {copiedMode === 'code' ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleCopy('invite')}
            className="min-h-11 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100 flex items-center gap-1.5 transition cursor-pointer"
          >
            {copiedMode === 'invite' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-300">Copied!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Invite Link</span>
              </>
            )}
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-400 pl-1">
            <Users className="w-3.5 h-3.5" />
            <span className="font-mono-badge">{players.length || 1} online</span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-[36vw] sm:max-w-xs">
            {players.map((p) => {
              const isMe = p.id === localPlayerId;
              const isHost = p.id === hostId;
              return (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-100 shrink-0"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="truncate max-w-24">
                    {p.name}
                    {isMe ? ' (You)' : ''}
                  </span>
                  {isHost && (
                    <Crown
                      className="w-3 h-3 text-amber-400 shrink-0"
                      aria-label="Room host"
                    />
                  )}
                </span>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label="Mute sound effects"
            aria-pressed={muted}
            className="min-h-11 min-w-11 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 inline-flex items-center justify-center transition cursor-pointer"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-slate-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowGraphics((v) => !v)}
            aria-label="Graphics settings"
            className="min-h-11 min-w-11 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 inline-flex items-center justify-center transition cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-200" />
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="min-h-11 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 hover:text-white inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      {showGraphics && (
        <QualityMenu
          settings={quality}
          ambientEnabled={ambientEnabled}
          onToggleAmbient={onToggleAmbient}
          onChange={onChangeQuality}
          onClose={() => setShowGraphics(false)}
        />
      )}
    </header>
  );
}
