import { Howl } from 'howler';
import { createAmbienceBlobUrl } from './proceduralSoundSynth';
import type { WorldAudioConfig } from './WorldAudioConfig';

interface CachedTrackEntry {
  howl: Howl;
  blobUrl: string | null;
  baseVolume: number;
}

const MAX_CACHED_TRACKS = 10;

/**
 * Manages dimension ambient loops via Howler.js.
 * Guarantees smooth crossfades, reuses cached Howl assets, prevents duplicate
 * overlapping playback, and bounds memory with LRU eviction.
 */
export class AmbientSoundController {
  private trackCache = new Map<string, CachedTrackEntry>();
  private lruOrder: string[] = [];
  private activeTrackId: string | null = null;
  private activeSoundId: number | null = null;
  private activeConfig: WorldAudioConfig | null = null;
  private cleanupTimers = new Map<string, number>();

  private touchLru(id: string): void {
    this.lruOrder = this.lruOrder.filter((item) => item !== id);
    this.lruOrder.push(id);

    while (this.lruOrder.length > MAX_CACHED_TRACKS) {
      const oldest = this.lruOrder.find((item) => item !== this.activeTrackId);
      if (!oldest) break;
      this.lruOrder = this.lruOrder.filter((item) => item !== oldest);
      this.unloadTrack(oldest);
    }
  }

  private unloadTrack(id: string): void {
    const entry = this.trackCache.get(id);
    if (!entry) return;
    try {
      entry.howl.stop();
      entry.howl.unload();
    } catch {
      // Ignore teardown errors if browser audio backend is unavailable
    }
    if (entry.blobUrl) {
      URL.revokeObjectURL(entry.blobUrl);
    }
    this.trackCache.delete(id);
  }

  private getOrCreateTrack(config: WorldAudioConfig): CachedTrackEntry | null {
    const existing = this.trackCache.get(config.trackId);
    if (existing) {
      this.touchLru(config.trackId);
      return existing;
    }

    let blobUrl: string | null = null;
    let src: string[] = [];

    if (config.assetUrls && config.assetUrls.length > 0) {
      src = config.assetUrls;
    } else {
      blobUrl = createAmbienceBlobUrl(config);
      if (blobUrl) {
        src = [blobUrl];
      }
    }

    if (src.length === 0) return null;

    const howl = new Howl({
      src,
      format: blobUrl ? ['wav'] : undefined,
      loop: true,
      volume: 0,
      preload: true,
    });

    const entry: CachedTrackEntry = {
      howl,
      blobUrl,
      baseVolume: config.volume,
    };

    this.trackCache.set(config.trackId, entry);
    this.touchLru(config.trackId);
    return entry;
  }

  public getActiveTrackId(): string | null {
    return this.activeTrackId;
  }

  public getCachedTrackCount(): number {
    return this.trackCache.size;
  }

  /**
   * Crossfades smoothly from the previous dimension's ambience into the new dimension.
   * No-ops if the exact same track is already playing.
   */
  public crossfadeTo(config: WorldAudioConfig, isAudible: boolean): void {
    const prevId = this.activeTrackId;
    const prevSoundId = this.activeSoundId;
    this.activeConfig = config;

    if (prevId === config.trackId && prevSoundId !== null) {
      const existing = this.trackCache.get(prevId);
      if (existing && isAudible && !existing.howl.playing(prevSoundId)) {
        existing.howl.play(prevSoundId);
        existing.howl.fade(0, config.volume, config.crossfadeMs, prevSoundId);
      }
      return;
    }

    // Cancel any pending stop timer if quickly returning to a fading track
    const pendingStop = this.cleanupTimers.get(config.trackId);
    if (pendingStop !== undefined) {
      window.clearTimeout(pendingStop);
      this.cleanupTimers.delete(config.trackId);
    }

    // 1. Gradually fade out previous ambience
    if (prevId && prevSoundId !== null) {
      const prevEntry = this.trackCache.get(prevId);
      if (prevEntry) {
        const currentVol = prevEntry.howl.volume(prevSoundId) as number;
        prevEntry.howl.fade(currentVol, 0, config.crossfadeMs, prevSoundId);
        const timer = window.setTimeout(() => {
          this.cleanupTimers.delete(prevId);
          if (this.activeTrackId !== prevId) {
            prevEntry.howl.stop(prevSoundId);
          }
        }, config.crossfadeMs + 60);
        this.cleanupTimers.set(prevId, timer);
      }
    }

    this.activeTrackId = config.trackId;
    this.activeSoundId = null;

    if (!isAudible) return;

    // 2. Start and smoothly fade in the new ambience
    const nextEntry = this.getOrCreateTrack(config);
    if (!nextEntry) return;

    const soundId = nextEntry.howl.play();
    this.activeSoundId = soundId;
    nextEntry.howl.volume(0, soundId);
    nextEntry.howl.fade(0, config.volume, config.crossfadeMs, soundId);
  }

  /**
   * Resumes or pauses active ambience when user toggles audio or unlocks context.
   */
  public syncAudibility(isAudible: boolean): void {
    if (!this.activeConfig) return;

    if (!isAudible) {
      if (this.activeTrackId && this.activeSoundId !== null) {
        const entry = this.trackCache.get(this.activeTrackId);
        if (entry) {
          const curVol = entry.howl.volume(this.activeSoundId) as number;
          entry.howl.fade(curVol, 0, 320, this.activeSoundId);
          const idToStop = this.activeSoundId;
          window.setTimeout(() => {
            if (this.activeSoundId !== idToStop) return;
            entry.howl.pause(idToStop);
          }, 340);
        }
      }
      return;
    }

    const entry = this.getOrCreateTrack(this.activeConfig);
    if (!entry) return;

    if (this.activeSoundId !== null && entry.howl.playing(this.activeSoundId)) {
      entry.howl.fade(
        entry.howl.volume(this.activeSoundId) as number,
        this.activeConfig.volume,
        450,
        this.activeSoundId,
      );
      return;
    }

    const soundId = this.activeSoundId ?? entry.howl.play();
    if (!entry.howl.playing(soundId)) {
      entry.howl.play(soundId);
    }
    this.activeSoundId = soundId;
    entry.howl.volume(0, soundId);
    entry.howl.fade(0, this.activeConfig.volume, 650, soundId);
  }

  /**
   * Subtle movement-reactive modulation (e.g., shimmer surge during fluid movement).
   */
  public applyMovementModulation(intensity01: number): void {
    if (!this.activeTrackId || this.activeSoundId === null || !this.activeConfig) return;
    const entry = this.trackCache.get(this.activeTrackId);
    if (!entry || !entry.howl.playing(this.activeSoundId)) return;

    const rate = 0.96 + Math.min(1, Math.max(0, intensity01)) * 0.08;
    entry.howl.rate(rate, this.activeSoundId);
  }

  public dispose(): void {
    for (const timer of this.cleanupTimers.values()) {
      window.clearTimeout(timer);
    }
    this.cleanupTimers.clear();
    for (const id of Array.from(this.trackCache.keys())) {
      this.unloadTrack(id);
    }
    this.lruOrder = [];
    this.activeTrackId = null;
    this.activeSoundId = null;
    this.activeConfig = null;
  }
}
