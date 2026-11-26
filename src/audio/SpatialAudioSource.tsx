import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useExperienceServices } from '../experience/core/ExperienceProvider';
import { useExperienceStore } from '../state/experienceStore';

export interface SpatialAudioSourceProps {
  soundKey: string;
  frequencyHz: number;
  position?: [number, number, number];
  volume?: number;
  refDistance?: number;
  maxDistance?: number;
}

/**
 * Attaches a Three.js PositionalAudio emitter to a 3D landmark so sound pans and
 * attenuates naturally as the camera moves and rotates around the object.
 */
export function SpatialAudioSource({
  soundKey,
  frequencyHz,
  position = [0, 0, 0],
  volume = 0.22,
  refDistance = 2.8,
  maxDistance = 16,
}: SpatialAudioSourceProps) {
  const { audioManager } = useExperienceServices();
  const audioEnabled = useExperienceStore((state) => state.audioEnabled);
  const audioUnlocked = useExperienceStore((state) => state.audioUnlocked);

  const groupRef = useRef<THREE.Group>(null);
  const positionalRef = useRef<THREE.PositionalAudio | null>(null);

  useEffect(() => {
    const group = groupRef.current;
    const listener = audioManager.getOrCreateAudioListener();
    if (!group || !listener) return;

    const buffer = audioManager.getSpatialToneBuffer(soundKey, frequencyHz);
    if (!buffer) return;

    const positional = new THREE.PositionalAudio(listener);
    positional.setBuffer(buffer);
    positional.setLoop(true);
    positional.setRefDistance(refDistance);
    positional.setMaxDistance(maxDistance);
    positional.setRolloffFactor(1.3);
    positional.setVolume(volume);

    group.add(positional);
    positionalRef.current = positional;

    return () => {
      if (positional.isPlaying) {
        positional.stop();
      }
      positional.disconnect();
      group.remove(positional);
      positionalRef.current = null;
    };
  }, [audioManager, frequencyHz, maxDistance, refDistance, soundKey, volume]);

  useEffect(() => {
    const positional = positionalRef.current;
    if (!positional) return;

    const shouldPlay = audioEnabled && audioUnlocked;
    if (shouldPlay && !positional.isPlaying) {
      if (positional.context.state === 'suspended') {
        void positional.context.resume().catch(() => {});
      }
      positional.play();
    } else if (!shouldPlay && positional.isPlaying) {
      positional.pause();
    }
  }, [audioEnabled, audioUnlocked]);

  return <group ref={groupRef} position={position} />;
}
