import * as THREE from 'three';
import {
  BloomEffect,
  BrightnessContrastEffect,
  EffectComposer,
  EffectPass,
  HueSaturationEffect,
  NoiseEffect,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { BiomeLook, QualitySettings } from '../types/game';

export interface RenderPipelineHandle {
  render: () => void;
  setSize: (w: number, h: number) => void;
  dispose: () => void;
  updateLook: (look: BiomeLook) => void;
}

export function createRenderPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  look: BiomeLook,
  quality: QualitySettings
): RenderPipelineHandle {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;

  // PMREM environment lighting from sky gradient
  let pmrem: THREE.PMREMGenerator | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(look.skyHorizon);
    const hemi = new THREE.HemisphereLight(look.skyTop, look.groundColor, 1.2);
    envScene.add(hemi);
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;
  } catch {
    pmrem = null;
    envRT = null;
  }

  let composer: EffectComposer | null = null;
  let bloomEffect: BloomEffect | null = null;
  let bcEffect: BrightnessContrastEffect | null = null;
  let hsEffect: HueSaturationEffect | null = null;

  if (quality.postProcessing) {
    try {
      composer = new EffectComposer(renderer, {
        frameBufferType: THREE.HalfFloatType,
      });
      composer.addPass(new RenderPass(scene, camera));

      bloomEffect = new BloomEffect({
        intensity: look.bloomIntensity,
        luminanceThreshold: 0.85,
        mipmapBlur: true,
      });
      bcEffect = new BrightnessContrastEffect({
        brightness: 0.0,
        contrast: look.contrast - 1.0,
      });
      hsEffect = new HueSaturationEffect({
        hue: 0,
        saturation: look.saturation - 1.0,
      });
      const vignette = new VignetteEffect({
        eskil: false,
        offset: 0.25,
        darkness: 0.42,
      });
      const noise = new NoiseEffect({ premultiply: true });
      noise.blendMode.opacity.value = 0.03;

      const smaa = new SMAAEffect();
      const toneMapping = new ToneMappingEffect({
        mode: ToneMappingMode.ACES_FILMIC,
      });

      composer.addPass(
        new EffectPass(
          camera,
          smaa,
          bloomEffect,
          bcEffect,
          hsEffect,
          vignette,
          noise,
          toneMapping
        )
      );
    } catch {
      composer?.dispose();
      composer = null;
    }
  }

  return {
    render: () => {
      if (composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
    setSize: (w: number, h: number) => {
      renderer.setSize(w, h, false);
      if (composer) composer.setSize(w, h, false);
    },
    updateLook: (nextLook: BiomeLook) => {
      renderer.toneMappingExposure = nextLook.exposure;
      if (bloomEffect) bloomEffect.intensity = nextLook.bloomIntensity;
      if (bcEffect) bcEffect.contrast = nextLook.contrast - 1.0;
      if (hsEffect) hsEffect.saturation = nextLook.saturation - 1.0;
    },
    dispose: () => {
      composer?.dispose();
      envRT?.dispose();
      pmrem?.dispose();
    },
  };
}
