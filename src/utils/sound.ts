const MUTE_KEY = 'mdg_muted';
const AMBIENT_KEY = 'mdg_ambient';
let audioCtx: AudioContext | null = null;

export type AmbientKind = 'river' | 'mountain' | 'sunset' | 'night';

let ambientSource: AudioBufferSourceNode | null = null;
let ambientGain: GainNode | null = null;
let ambientFilter: BiquadFilterNode | null = null;
let ambientChirpTimer: ReturnType<typeof setInterval> | null = null;
let activeAmbientKind: AmbientKind | null = null;

export function loadAmbientEnabled(): boolean {
  try {
    const raw = localStorage.getItem(AMBIENT_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveAmbientEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AMBIENT_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

export function resolveAmbientKind(
  weatherLabel: string,
  timeOfDay: string,
  hasWater: boolean
): AmbientKind {
  const t = timeOfDay.toLowerCase();
  const w = weatherLabel.toLowerCase();
  if (t.includes('night') || t.includes('dusk') || t.includes('star')) return 'night';
  if (hasWater || w.includes('river') || w.includes('mist') || w.includes('rain')) return 'river';
  if (t.includes('sunset') || t.includes('golden') || w.includes('warm')) return 'sunset';
  return 'mountain';
}

export function stopAmbient(): void {
  if (ambientChirpTimer) {
    clearInterval(ambientChirpTimer);
    ambientChirpTimer = null;
  }
  try {
    ambientSource?.stop();
  } catch {
    // Already stopped
  }
  ambientSource?.disconnect();
  ambientFilter?.disconnect();
  ambientGain?.disconnect();
  ambientSource = null;
  ambientFilter = null;
  ambientGain = null;
  activeAmbientKind = null;
}

export function startAmbient(kind: AmbientKind, enabled: boolean): void {
  if (!enabled) {
    stopAmbient();
    return;
  }
  if (activeAmbientKind === kind && ambientSource) return;
  stopAmbient();

  const ctx = getCtx();
  if (!ctx) return;

  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 3;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  // Soft pink-ish filtered noise bed
  let b0 = 0;
  let b1 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.05;
    b1 = 0.985 * b1 + white * 0.08;
    data[i] = (b0 + b1) * 0.45;
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = kind === 'river' ? 'bandpass' : 'lowpass';
  filter.frequency.value =
    kind === 'river' ? 540 : kind === 'mountain' ? 320 : kind === 'sunset' ? 420 : 260;
  filter.Q.value = kind === 'river' ? 0.9 : 0.6;

  const gain = ctx.createGain();
  gain.gain.value = kind === 'river' ? 0.055 : kind === 'mountain' ? 0.045 : 0.032;

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start();

  ambientSource = src;
  ambientFilter = filter;
  ambientGain = gain;
  activeAmbientKind = kind;

  if (kind === 'sunset' || kind === 'night') {
    ambientChirpTimer = setInterval(() => {
      if (activeAmbientKind !== kind) return;
      if (Math.random() > 0.45) return;
      if (kind === 'sunset') {
        blip(1480 + Math.random() * 260, 0, 0.08, 'sine', 0.016);
        blip(1760 + Math.random() * 220, 0.09, 0.1, 'sine', 0.014);
      } else {
        blip(2400 + Math.random() * 140, 0, 0.06, 'sine', 0.008);
        blip(2400 + Math.random() * 140, 0.08, 0.06, 'sine', 0.007);
      }
    }, 3400);
  }
}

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

export function playSwingWhoosh(muted: boolean): void {
  if (muted) return;
  blip(240, 0, 0.08, 'sine', 0.06);
  blip(160, 0.03, 0.07, 'triangle', 0.04);
}

export function playHitBonk(muted: boolean, heavy = false): void {
  if (muted) return;
  blip(heavy ? 180 : 240, 0, 0.1, 'square', heavy ? 0.1 : 0.07);
  blip(heavy ? 95 : 130, 0.04, 0.14, 'triangle', 0.08);
}

export function playPickupPop(muted: boolean): void {
  if (muted) return;
  blip(520, 0, 0.07, 'triangle', 0.07);
  blip(780, 0.05, 0.11, 'sine', 0.08);
}

export function playHealChime(muted: boolean): void {
  if (muted) return;
  blip(440, 0, 0.12, 'sine', 0.07);
  blip(554.37, 0.06, 0.12, 'sine', 0.07);
  blip(659.25, 0.12, 0.2, 'sine', 0.08);
}

export function playKoPop(muted: boolean): void {
  if (muted) return;
  blip(320, 0, 0.12, 'sawtooth', 0.07);
  blip(210, 0.08, 0.15, 'triangle', 0.08);
  blip(120, 0.16, 0.28, 'sine', 0.09);
}

export function playRespawnChime(muted: boolean): void {
  if (muted) return;
  blip(392, 0, 0.1, 'triangle', 0.06);
  blip(587.33, 0.08, 0.18, 'sine', 0.08);
}

export function playGrabPop(muted: boolean): void {
  if (muted) return;
  blip(280, 0, 0.07, 'triangle', 0.07);
  blip(420, 0.04, 0.09, 'sine', 0.08);
}

export function playYeetWhoosh(muted: boolean): void {
  if (muted) return;
  blip(260, 0, 0.07, 'sawtooth', 0.06);
  blip(520, 0.05, 0.12, 'triangle', 0.08);
  blip(780, 0.1, 0.14, 'sine', 0.06);
}

export function playLaserShot(muted: boolean, heavy = false): void {
  if (muted) return;
  blip(heavy ? 220 : 620, 0, heavy ? 0.14 : 0.08, heavy ? 'sawtooth' : 'square', heavy ? 0.1 : 0.06);
  blip(heavy ? 110 : 280, 0.03, 0.1, 'triangle', 0.07);
}

export function playNpcKo(muted: boolean): void {
  if (muted) return;
  blip(420, 0, 0.08, 'triangle', 0.07);
  blip(560, 0.06, 0.09, 'triangle', 0.08);
  blip(740, 0.12, 0.16, 'sine', 0.09);
}

export function playRideLaunch(muted: boolean): void {
  if (muted) return;
  blip(330, 0, 0.09, 'triangle', 0.08);
  blip(494, 0.07, 0.1, 'triangle', 0.08);
  blip(659, 0.14, 0.18, 'sine', 0.09);
}

export function playRideExit(muted: boolean): void {
  if (muted) return;
  blip(520, 0, 0.08, 'sine', 0.07);
  blip(392, 0.06, 0.12, 'triangle', 0.07);
}
