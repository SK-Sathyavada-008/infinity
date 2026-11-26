import { Howl } from 'howler';
import type { TransitionType } from '../experience/components/Portal/portalTypes';
import { createTransitionCueBlobUrl } from './proceduralSoundSynth';

interface CachedCue {
  howl: Howl;
  blobUrl: string | null;
}

/**
 * Manages cached portal transition cues via Howler.js,
 * avoiding duplicate cue overlaps and reusing synthesized assets.
 */
export class TransitionAudioController {
  private cueCache = new Map<TransitionType, CachedCue>();
  private lastCueAt = 0;

  private getOrCreateCue(type: TransitionType): Howl | null {
    const cached = this.cueCache.get(type);
    if (cached) return cached.howl;

    const blobUrl = createTransitionCueBlobUrl(type);
    if (!blobUrl) return null;

    const howl = new Howl({
      src: [blobUrl],
      format: ['wav'],
      loop: false,
      volume: 0.36,
      preload: true,
    });

    this.cueCache.set(type, { howl, blobUrl });
    return howl;
  }

  public playTransitionCue(
    type: TransitionType,
    phase: 'approach' | 'emerge' | 'abort',
    isAudible: boolean,
  ): void {
    if (!isAudible) return;

    const now = performance.now();
    if (now - this.lastCueAt < 180) return;
    this.lastCueAt = now;

    const howl = this.getOrCreateCue(type);
    if (!howl) return;

    const rate = phase === 'approach' ? 1.0 : phase === 'emerge' ? 1.18 : 0.78;
    const targetVolume = phase === 'abort' ? 0.22 : 0.34;

    const id = howl.play();
    howl.rate(rate, id);
    howl.volume(targetVolume, id);
  }

  public dispose(): void {
    for (const entry of this.cueCache.values()) {
      try {
        entry.howl.stop();
        entry.howl.unload();
      } catch {
        // Ignore teardown errors if browser audio backend is unavailable
      }
      if (entry.blobUrl) {
        URL.revokeObjectURL(entry.blobUrl);
      }
    }
    this.cueCache.clear();
  }
}
