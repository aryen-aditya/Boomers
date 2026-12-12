import type { QualitySettings, QualityTier } from '../types/game';

const QUALITY_KEY = 'mdg_quality';

export function detectReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function runGpuTierBenchmark(): QualityTier {
  if (typeof window === 'undefined') return 'medium';
  const isTouch =
    'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const cores = navigator.hardwareConcurrency || 4;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'low';
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).toLowerCase()
      : '';
    if (
      renderer.includes('swiftshader') ||
      renderer.includes('llvmpipe') ||
      cores <= 2
    ) {
      return 'low';
    }
    if (isTouch || window.innerWidth < 768) {
      return cores >= 6 ? 'medium' : 'low';
    }
    return cores >= 6 ? 'high' : 'medium';
  } catch {
    return isTouch ? 'low' : 'medium';
  }
}

export function loadQualitySettings(): QualitySettings {
  const reducedMotion = detectReducedMotion();
  try {
    const raw = localStorage.getItem(QUALITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<QualitySettings>;
      if (parsed.tier === 'low' || parsed.tier === 'medium' || parsed.tier === 'high') {
        return {
          tier: parsed.tier,
          shadows: parsed.shadows ?? parsed.tier !== 'low',
          postProcessing: parsed.postProcessing ?? parsed.tier !== 'low',
          reducedMotion: parsed.reducedMotion ?? reducedMotion,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }

  const tier = runGpuTierBenchmark();
  return {
    tier,
    shadows: tier !== 'low',
    postProcessing: tier !== 'low',
    reducedMotion,
  };
}

export function saveQualitySettings(settings: QualitySettings): void {
  try {
    localStorage.setItem(QUALITY_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function getParticleCountForTier(tier: QualityTier): number {
  if (tier === 'low') return 300;
  if (tier === 'medium') return 1200;
  return 3000;
}
