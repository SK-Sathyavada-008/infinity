import type { DimensionAudioConfig } from '../experience/worlds/dimensionTypes';

export type SoundTextureType =
  | 'void-abyss'
  | 'impossible-echo'
  | 'liquid-shimmer'
  | 'deep-underwater'
  | 'fractal-synth';

export interface WorldAudioConfig extends DimensionAudioConfig {
  textureType: SoundTextureType;
  crossfadeMs: number;
  spatialPulseHz: number;
  /** Optional external audio URLs; if omitted, seamless PCM WAV soundscapes are synthesized */
  assetUrls?: string[];
}

export function resolveWorldAudioConfig(config: DimensionAudioConfig): WorldAudioConfig {
  const id = config.trackId;
  let textureType: SoundTextureType = 'void-abyss';
  let crossfadeMs = 1500;
  let spatialPulseHz = config.droneHz * 2;

  if (id.includes('impossible')) {
    textureType = 'impossible-echo';
    crossfadeMs = 1350;
    spatialPulseHz = 293.66;
  } else if (id.includes('liquid')) {
    textureType = 'liquid-shimmer';
    crossfadeMs = 1600;
    spatialPulseHz = 261.63;
  } else if (id.includes('deep') || id.includes('abyss')) {
    textureType = 'deep-underwater';
    crossfadeMs = 1800;
    spatialPulseHz = 146.83;
  } else if (id.includes('fractal') || id.includes('recursive')) {
    textureType = 'fractal-synth';
    crossfadeMs = 1200;
    spatialPulseHz = 329.63;
  }

  return {
    ...config,
    textureType,
    crossfadeMs,
    spatialPulseHz,
  };
}
