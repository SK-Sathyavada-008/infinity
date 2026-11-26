import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useExperienceStore, type QualityTier } from '../../state/experienceStore';
import { getQualityProfile } from './performanceProfile';

const SAMPLE_WINDOW_SEC = 1.6;
const LOW_FPS_THRESHOLD = 34;
const HIGH_FPS_THRESHOLD = 56;
const COOLDOWN_SEC = 10;

/**
 * Monitors frame rate and WebGL renderer memory (geometries, textures, draw calls)
 * without triggering per-frame React re-renders, dynamically adapting quality tiers
 * when sustained frame drops occur.
 */
export function PerformanceManager() {
  const gl = useThree((state) => state.gl);
  const frameCountRef = useRef(0);
  const elapsedWindowRef = useRef(0);
  const lowStreakRef = useRef(0);
  const highStreakRef = useRef(0);
  const lastAdaptAtRef = useRef(0);
  const hiddenRef = useRef(false);

  useEffect(() => {
    const handleVisibilityChange = () => {
      hiddenRef.current = document.hidden;
      frameCountRef.current = 0;
      elapsedWindowRef.current = 0;
      lowStreakRef.current = 0;
    };

    document.addEventListener('visibilitychange', handleVisibilityChange, { passive: true });
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useFrame((state, delta) => {
    if (hiddenRef.current) return;

    const clampedDelta = Math.min(delta, 0.25);
    frameCountRef.current += 1;
    elapsedWindowRef.current += clampedDelta;

    if (elapsedWindowRef.current < SAMPLE_WINDOW_SEC) return;

    const fps = frameCountRef.current / elapsedWindowRef.current;
    frameCountRef.current = 0;
    elapsedWindowRef.current = 0;

    const store = useExperienceStore.getState();
    const now = state.clock.elapsedTime;

    store.setRendererStats({
      fps: Math.round(fps),
      drawCalls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      geometries: gl.info.memory.geometries,
      textures: gl.info.memory.textures,
    });

    if (now - lastAdaptAtRef.current < COOLDOWN_SEC) return;

    const isCompact = window.innerWidth < 768;
    const currentTier = store.qualityTier;

    if (fps < LOW_FPS_THRESHOLD) {
      lowStreakRef.current += 1;
      highStreakRef.current = 0;

      if (lowStreakRef.current >= 2 && currentTier !== 'low') {
        const nextTier: QualityTier = currentTier === 'high' ? 'medium' : 'low';
        const nextProfile = getQualityProfile(nextTier, isCompact);
        store.setQualityTier(nextTier);
        store.setDprRange(nextProfile.dprRange);
        store.setQualityProfile(nextProfile);
        lastAdaptAtRef.current = now;
        lowStreakRef.current = 0;
      }
    } else if (fps >= HIGH_FPS_THRESHOLD) {
      highStreakRef.current += 1;
      lowStreakRef.current = 0;

      // Cautiously step up from 'low' to 'medium' if headroom returns
      if (highStreakRef.current >= 4 && currentTier === 'low') {
        const nextProfile = getQualityProfile('medium', isCompact);
        store.setQualityTier('medium');
        store.setDprRange(nextProfile.dprRange);
        store.setQualityProfile(nextProfile);
        lastAdaptAtRef.current = now;
        highStreakRef.current = 0;
      }
    } else {
      lowStreakRef.current = 0;
      highStreakRef.current = 0;
    }
  });

  return null;
}
