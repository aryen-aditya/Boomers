const MUTE_KEY = 'mdg_muted';
let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted));
  } catch {
    // Ignore storage errors
  }
}

function blip(
  freq: number,
  offset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  gainPeak = 0.08
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + offset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playJoinBlip(muted: boolean): void {
  if (muted) return;
  blip(523.25, 0, 0.14, 'triangle', 0.08);
  blip(659.25, 0.08, 0.18, 'triangle', 0.08);
}

export function playSelectBlip(muted: boolean): void {
  if (muted) return;
  blip(440, 0, 0.09, 'sine', 0.06);
}

export function playSparkChime(muted: boolean): void {
  if (muted) return;
  blip(587.33, 0, 0.12, 'sine', 0.08);
  blip(739.99, 0.07, 0.12, 'sine', 0.08);
  blip(880, 0.14, 0.22, 'sine', 0.09);
}

export function playUnlockFanfare(muted: boolean): void {
  if (muted) return;
  blip(523.25, 0, 0.14, 'triangle', 0.09);
  blip(659.25, 0.08, 0.14, 'triangle', 0.09);
  blip(783.99, 0.16, 0.16, 'triangle', 0.09);
  blip(1046.5, 0.24, 0.36, 'triangle', 0.11);
}
