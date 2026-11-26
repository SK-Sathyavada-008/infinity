import type { TransitionType } from '../experience/components/Portal/portalTypes';
import type { SoundTextureType, WorldAudioConfig } from './WorldAudioConfig';

const SAMPLE_RATE = 22050;

function quantizeLoopFreq(hz: number, durationSec: number): number {
  const cycles = Math.max(1, Math.round(hz * durationSec));
  return cycles / durationSec;
}

function encodeWavBlobUrl(samples: Float32Array, sampleRate = SAMPLE_RATE): string | null {
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }

  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

/**
 * Generates seamless loopable PCM samples tailored to each dimension's sound identity.
 */
export function synthesizeAmbienceSamples(config: WorldAudioConfig, durationSec = 4): Float32Array {
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);
  const samples = new Float32Array(totalSamples);

  const f0 = quantizeLoopFreq(config.droneHz, durationSec);
  const f1 = quantizeLoopFreq(config.droneHz * config.harmonicRatio, durationSec);
  const f2 = quantizeLoopFreq(config.droneHz * 2, durationSec);
  const f3 = quantizeLoopFreq(config.droneHz * 3.0, durationSec);

  let noiseState = 1337;
  const nextNoise = () => {
    noiseState = (1664525 * noiseState + 1013904223) >>> 0;
    return (noiseState / 4294967296) * 2 - 1;
  };
  let lpNoise = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const phase = (i / totalSamples) * Math.PI * 2;
    const lfo = 0.5 + 0.5 * Math.sin(phase);
    const lfo2 = 0.5 + 0.5 * Math.cos(phase * 2);

    lpNoise = lpNoise * 0.94 + nextNoise() * 0.06;

    let value = 0;
    switch (config.textureType as SoundTextureType) {
      case 'void-abyss': {
        value =
          Math.sin(Math.PI * 2 * f0 * t) * 0.42 +
          Math.sin(Math.PI * 2 * f1 * t) * (0.14 + lfo * 0.1) +
          Math.sin(Math.PI * 2 * f2 * t) * 0.06 * lfo2 +
          lpNoise * 0.12;
        break;
      }
      case 'impossible-echo': {
        const chimeEnv = Math.pow(0.5 + 0.5 * Math.sin(phase * 2), 4);
        value =
          Math.sin(Math.PI * 2 * f0 * t) * 0.28 +
          Math.sin(Math.PI * 2 * f1 * t) * 0.22 +
          Math.sin(Math.PI * 2 * (f3 * 2) * t) * 0.14 * chimeEnv +
          lpNoise * 0.06;
        break;
      }
      case 'liquid-shimmer': {
        const shimmer = 0.5 + 0.5 * Math.sin(phase * 3 + Math.sin(phase) * 1.5);
        value =
          Math.sin(Math.PI * 2 * f0 * t) * 0.3 +
          Math.sin(Math.PI * 2 * f1 * t) * (0.2 + 0.12 * shimmer) +
          Math.sin(Math.PI * 2 * (f2 * 1.5) * t) * 0.12 * shimmer +
          lpNoise * (0.16 * shimmer);
        break;
      }
      case 'deep-underwater': {
        const swell = Math.pow(0.5 + 0.5 * Math.sin(phase), 2);
        value =
          Math.sin(Math.PI * 2 * f0 * t) * 0.48 +
          Math.sin(Math.PI * 2 * f1 * t) * 0.18 * swell +
          lpNoise * (0.18 + 0.08 * lfo2);
        break;
      }
      case 'fractal-synth': {
        const step = Math.floor((i / totalSamples) * 8);
        const stepEnv = Math.pow(1 - (((i / totalSamples) * 8) % 1), 2.2);
        const harm = step % 2 === 0 ? f2 : f3;
        value =
          Math.sin(Math.PI * 2 * f0 * t) * 0.26 +
          Math.sin(Math.PI * 2 * f1 * t) * 0.18 +
          Math.sin(Math.PI * 2 * harm * t) * 0.22 * stepEnv;
        break;
      }
    }

    samples[i] = value * 0.62;
  }

  return samples;
}

export function createAmbienceBlobUrl(config: WorldAudioConfig): string | null {
  return encodeWavBlobUrl(synthesizeAmbienceSamples(config, 4));
}

export function createTransitionCueBlobUrl(type: TransitionType): string | null {
  const durationSec = 0.85;
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);
  const samples = new Float32Array(totalSamples);

  const startHz = type === 'warp' ? 110 : type === 'zoom' ? 140 : type === 'dissolve' ? 220 : 90;
  const endHz = type === 'fade' ? 55 : 330;

  let phase = 0;
  for (let i = 0; i < totalSamples; i++) {
    const u = i / totalSamples;
    const env = Math.sin(Math.PI * u) * (1 - u * 0.35);
    const freq = startHz + (endHz - startHz) * Math.pow(u, 1.4);
    phase += (Math.PI * 2 * freq) / SAMPLE_RATE;
    samples[i] = (Math.sin(phase) * 0.45 + Math.sin(phase * 1.5) * 0.2) * env;
  }

  return encodeWavBlobUrl(samples);
}

export function createSpatialToneSamples(hz: number, durationSec = 2): Float32Array {
  const totalSamples = Math.floor(SAMPLE_RATE * durationSec);
  const samples = new Float32Array(totalSamples);
  const freq = quantizeLoopFreq(hz, durationSec);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = 0.55 + 0.45 * Math.sin((i / totalSamples) * Math.PI * 2);
    samples[i] =
      (Math.sin(Math.PI * 2 * freq * t) * 0.55 +
        Math.sin(Math.PI * 2 * (freq * 1.5) * t) * 0.25) *
      env *
      0.45;
  }
  return samples;
}
