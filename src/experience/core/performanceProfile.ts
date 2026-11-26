import type { QualityTier } from '../../state/experienceStore';

export type ShadowQuality = 'off' | 'basic' | 'soft';
export type PostProcessingLevel = 'minimal' | 'standard' | 'full';

export interface QualityProfile {
  tier: QualityTier;
  dprRange: [number, number];
  particleScale: number;
  fluidSegments: number;
  shadowQuality: ShadowQuality;
  postProcessingLevel: PostProcessingLevel;
  textureResolution: 512 | 1024 | 2048;
}

interface NavigatorWithMemory extends Navigator {
  deviceMemory?: number;
}

export function getQualityProfile(tier: QualityTier, isCompactViewport: boolean): QualityProfile {
  switch (tier) {
    case 'low':
      return {
        tier: 'low',
        dprRange: [1, 1.25],
        particleScale: 0.35,
        fluidSegments: 44,
        shadowQuality: 'off',
        postProcessingLevel: 'minimal',
        textureResolution: 512,
      };
    case 'medium':
      return {
        tier: 'medium',
        dprRange: isCompactViewport ? [1, 1.35] : [1, 1.5],
        particleScale: 0.65,
        fluidSegments: 68,
        shadowQuality: 'basic',
        postProcessingLevel: 'standard',
        textureResolution: 1024,
      };
    case 'high':
    default:
      return {
        tier: 'high',
        dprRange: isCompactViewport ? [1, 1.5] : [1, 2],
        particleScale: 1.0,
        fluidSegments: 96,
        shadowQuality: 'soft',
        postProcessingLevel: 'full',
        textureResolution: 2048,
      };
  }
}

export function detectInitialQualityProfile(): {
  profile: QualityProfile;
  isCompactViewport: boolean;
  isTouchDevice: boolean;
} {
  const width = window.innerWidth;
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as NavigatorWithMemory).deviceMemory ?? 4;
  const isCompactViewport = width < 768;
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

  let tier: QualityTier = 'high';
  if (cores <= 2 || memory <= 2) {
    tier = 'low';
  } else if (isCompactViewport || cores <= 4 || memory <= 4) {
    tier = 'medium';
  }

  return {
    profile: getQualityProfile(tier, isCompactViewport),
    isCompactViewport,
    isTouchDevice,
  };
}
