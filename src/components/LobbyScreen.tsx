import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Plus,
  ArrowRight,
  Users,
  ShieldCheck,
  Copy,
  Check,
} from 'lucide-react';
import { generateRoomCode } from '../realtime/roomLogic';

interface LobbyScreenProps {
  initialName?: string;
  onEnterRoom: (payload: { nickname: string; roomCode: string }) => void;
}

export default function LobbyScreen({
  initialName = '',
  onEnterRoom,
}: LobbyScreenProps) {
  const [nickname, setNickname] = useState(initialName);
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState('');
  const [copiedInvite, setCopiedInvite] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = params
        .get('room')
        ?.toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 4);
      if (fromUrl && fromUrl.length === 4) {
        setRoomCode(fromUrl);
      }
    } catch {
      // Ignore invalid URL
    }
  }, []);

  // Animated night-sky background
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.6 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.4,
    }));

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    let animId = 0;
    const draw = (now: number) => {
      const t = now / 1000;
      const w = canvas.width;
      const h = canvas.height;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.65, '#0f172a');
      grad.addColorStop(1, '#1e1b4b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const s of stars) {
        const alpha = 0.25 + Math.abs(Math.sin(t * s.speed + s.phase)) * 0.75;
        ctx.fillStyle = `rgba(248, 250, 252, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h * 0.85, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      animId = requestAnimationFrame(draw);
    };
    animId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const cleanName = nickname.trim();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!cleanName) {
      setError('Enter a nickname first so your crew knows who you are.');
      return;
    }
    setError('');
    onEnterRoom({ nickname: cleanName, roomCode: generateRoomCode() });
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!cleanName) {
      setError('Enter a nickname first so your crew knows who you are.');
      return;
    }
    const normalized = roomCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (normalized.length !== 4) {
      setError('Enter a valid 4-character invite code.');
      return;
    }
    setError('');
    onEnterRoom({ nickname: cleanName, roomCode: normalized });
  }

  async function handleCopyInvite() {
    const code = roomCode.length === 4 ? roomCode : generateRoomCode();
    if (roomCode.length !== 4) setRoomCode(code);
    const url = `${window.location.origin}/?room=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="relative min-h-dvh flex flex-col items-center justify-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] overflow-hidden">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none"
      />

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 text-xs font-semibold tracking-widest uppercase">
            <Compass className="w-3.5 h-3.5" />
            MIDNIGHT DEBUGGERS
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-100">
            Private Room Lobby
          </h1>
          <p className="text-sm text-slate-400">
            Create an invite-only 4-letter room or join your friends to pick your next adventure.
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-800 shadow-2xl shadow-black/60 p-5 sm:p-6 space-y-5">
          <div className="space-y-1.5">
            <label
              htmlFor="nickname-input"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-300"
            >
              YOUR NICKNAME
            </label>
            <input
              id="nickname-input"
              type="text"
              maxLength={20}
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Trailblazer"
              autoComplete="nickname"
              className="w-full min-h-11 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent text-base"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="text-xs sm:text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleCreate}>
            <button
              type="submit"
              className="w-full min-h-12 px-4 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-semibold text-base flex items-center justify-center gap-2 transition cursor-pointer shadow-lg shadow-amber-500/15"
            >
              <Plus className="w-5 h-5" />
              Create Private Room
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-800" />
            <span className="mx-3 text-xs uppercase tracking-widest text-slate-400">
              OR JOIN WITH CODE
            </span>
            <div className="flex-grow border-t border-slate-800" />
          </div>

          <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="room-code-input" className="sr-only">
              4-character room code
            </label>
            <input
              id="room-code-input"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={4}
              value={roomCode}
              onChange={(e) => {
                setRoomCode(
                  e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                );
                if (error) setError('');
              }}
              placeholder="CODE"
              className="sm:w-36 min-h-12 px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-center font-mono-badge text-lg font-bold tracking-[0.25em] text-amber-300 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:border-transparent"
            />
            <button
              type="submit"
              className="flex-1 min-h-12 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.99] border border-slate-700 text-slate-100 font-semibold text-base flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Join Room
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs text-slate-400">
              Inviting friends? Share a direct room link:
            </span>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="min-h-11 px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-medium text-amber-300 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
            >
              {copiedInvite ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Invite</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" />
            Multi-tab sync ready
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Real destinations only
          </span>
        </div>
      </div>
    </div>
  );
}
