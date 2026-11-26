import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore } from '../../state/experienceStore';
import { useExperienceServices } from './ExperienceProvider';

const BASE_FOV = 50;
const _cameraEuler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Single authoritative camera movement system.
 * Samples InputManager -> updates WorldController -> applies damped position and rotation,
 * or yields smoothly to TransitionManager's active transition override.
 */
export function CameraManager() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const { inputManager, worldController, transitionManager, audioManager } = useExperienceServices();

  const hasInitializedRef = useRef(false);
  const baseFovRef = useRef(BASE_FOV);

  useEffect(() => {
    const listener = audioManager.getOrCreateAudioListener();
    if (!listener) return;
    camera.add(listener);
    return () => {
      camera.remove(listener);
    };
  }, [audioManager, camera]);

  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;

    if (!hasInitializedRef.current) {
      camera.position.copy(worldController.currentPosition);
      _cameraEuler.set(worldController.currentPitch, worldController.currentYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_cameraEuler);
      hasInitializedRef.current = true;
    }

    // Widen FOV slightly on narrow portrait screens so scenes remain well-framed on mobile
    const aspect = size.width / Math.max(size.height, 1);
    const nextBaseFov = aspect < 0.85 ? BASE_FOV + 10 : BASE_FOV;
    baseFovRef.current = nextBaseFov;

    const override = transitionManager.getCameraOverride();
    camera.fov = nextBaseFov + (override.active ? override.fovOffset : 0);
    camera.near = 0.1;
    camera.far = 220;
    camera.updateProjectionMatrix();
  }, [camera, size.height, size.width, transitionManager, worldController]);

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const override = transitionManager.getCameraOverride();

    if (override.active) {
      // Drain input deltas without moving WorldController while transition controls the camera
      inputManager.sampleFrame(clampedDelta);

      camera.position.copy(override.position);
      _cameraEuler.set(override.pitch, override.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_cameraEuler);

      if (camera instanceof THREE.PerspectiveCamera) {
        const desiredFov = baseFovRef.current + override.fovOffset;
        if (Math.abs(camera.fov - desiredFov) > 0.05) {
          camera.fov = desiredFov;
          camera.updateProjectionMatrix();
        }
      }
      return;
    }

    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - baseFovRef.current) > 0.05) {
      camera.fov = baseFovRef.current;
      camera.updateProjectionMatrix();
    }

    const frame = inputManager.sampleFrame(clampedDelta);
    worldController.step(frame, clampedDelta, state.clock.elapsedTime, reducedMotion);

    const motionIntensity = Math.min(
      1,
      Math.hypot(frame.moveForward, frame.moveStrafe) +
        Math.abs(frame.zoomDelta) * 1.5 +
        (Math.abs(frame.lookDeltaX) + Math.abs(frame.lookDeltaY)) * 3.0,
    );
    audioManager.ambient.applyMovementModulation(motionIntensity);

    camera.position.copy(worldController.currentPosition);
    _cameraEuler.set(worldController.currentPitch, worldController.currentYaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(_cameraEuler);

    if (!worldController.isInFocusMode() && useExperienceStore.getState().focusedObjectId !== null) {
      useExperienceStore.getState().setFocusedObjectId(null);
    }
  });

  return null;
}
