import { Howler } from 'howler';
import * as THREE from 'three';
import type { DimensionAudioConfig } from '../experience/worlds/dimensionTypes';
import { AmbientSoundController } from './AmbientSoundController';
import { createSpatialToneSamples } from './proceduralSoundSynth';
import { TransitionAudioController } from './TransitionAudioController';
import { resolveWorldAudioConfig, type WorldAudioConfig } from './WorldAudioConfig';

const SESSION_AUDIO_KEY = 'infinite:audioEnabled';

/**
 * Central adaptive audio manager using Howler.js + Three.js positional audio buffers.
 * Respects browser autoplay restrictions, persists session preference, prevents duplicate
 * loops, and crossfades soundscapes across dimension transitions.
 */
export class AudioManager {
  public readonly ambient = new AmbientSoundController();
  public readonly transitions = new TransitionAudioController();

  private activeConfig: WorldAudioConfig | null = null;
  private enabled = true;
  private unlocked = false;
  private listener: THREE.AudioListener | null = null;
  private spatialBuffers = new Map<string, AudioBuffer>();

  constructor() {
    this.enabled = this.readSessionPreference();
    Howler.mute(!this.enabled);
  }

  private readSessionPreference(): boolean {
    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return true;
      const saved = window.sessionStorage.getItem(SESSION_AUDIO_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  }

  private writeSessionPreference(value: boolean): void {
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(SESSION_AUDIO_KEY, String(value));
      }
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  public isAudible(): boolean {
    return this.enabled && this.unlocked;
  }

  /**
   * Unlocks WebAudio safely inside a user interaction gesture.
   * Never autoplays audible audio prior to user interaction.
   */
  public unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;

    const ctx = Howler.ctx as AudioContext | undefined;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (this.enabled) {
      Howler.mute(false);
      this.ambient.syncAudibility(true);
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.writeSessionPreference(enabled);

    if (enabled && !this.unlocked) {
      this.unlock();
    }

    Howler.mute(!enabled);
    this.ambient.syncAudibility(this.isAudible());
  }

  public toggleEnabled(): boolean {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  public applyDimensionAudio(config: DimensionAudioConfig): void {
    const resolved = resolveWorldAudioConfig(config);
    this.activeConfig = resolved;
    this.ambient.crossfadeTo(resolved, this.isAudible());
  }

  public getActiveConfig(): WorldAudioConfig | null {
    return this.activeConfig;
  }

  public getOrCreateAudioListener(): THREE.AudioListener | null {
    if (typeof window === 'undefined') return null;
    if (this.listener) return this.listener;

    try {
      this.listener = new THREE.AudioListener();
      return this.listener;
    } catch {
      return null;
    }
  }

  public getSpatialToneBuffer(key: string, hz: number): AudioBuffer | null {
    const existing = this.spatialBuffers.get(key);
    if (existing) return existing;

    const listener = this.getOrCreateAudioListener();
    const ctx = listener?.context;
    if (!ctx) return null;

    const samples = createSpatialToneSamples(hz, 2);
    const buffer = ctx.createBuffer(1, samples.length, 22050);
    buffer.copyToChannel(new Float32Array(samples), 0);
    this.spatialBuffers.set(key, buffer);
    return buffer;
  }

  public dispose(): void {
    this.ambient.dispose();
    this.transitions.dispose();
    this.spatialBuffers.clear();
    if (this.listener) {
      this.listener.parent?.remove(this.listener);
      this.listener = null;
    }
    this.activeConfig = null;
  }
}
