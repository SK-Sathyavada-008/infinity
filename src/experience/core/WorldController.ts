import * as THREE from 'three';
import type { NavigationFrame } from '../../controls/types';
import { clamp, damp } from '../../utils/math';
import type { DimensionInteractionConfig, MovementMode } from '../worlds/dimensionTypes';

export interface WorldNavigationProfile {
  initialPosition: THREE.Vector3;
  initialYaw: number;
  initialPitch: number;
  minOriginDistance: number;
  maxOriginRadius: number;
  maxPitch: number;
  maxYaw: number | null;
  moveSpeed: number;
  zoomStepSpeed: number;
  parallaxX: number;
  parallaxY: number;
  positionDamping: number;
  rotationDamping: number;
}

const DEFAULT_PROFILE: WorldNavigationProfile = {
  initialPosition: new THREE.Vector3(0, 0, 9.2),
  initialYaw: 0,
  initialPitch: 0,
  minOriginDistance: 2.35,
  maxOriginRadius: 16.0,
  maxPitch: 1.12,
  maxYaw: null,
  moveSpeed: 5.4,
  zoomStepSpeed: 2.8,
  parallaxX: 0.42,
  parallaxY: 0.28,
  positionDamping: 5.5,
  rotationDamping: 7.5,
};

const DEFAULT_INTERACTION: DimensionInteractionConfig = {
  allowLookDrag: true,
  allowKeyboardMove: true,
  allowScrollZoom: true,
  allowFocusZoom: true,
  lookSensitivityScale: 1,
  zoomSensitivityScale: 1,
  buoyancyAmplitude: 0,
  buoyancyFrequency: 0,
  ambientDriftSpeed: 0,
};

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _focusDir = new THREE.Vector3();

/**
 * Authoritative World Controller bridging InputManager and CameraManager.
 * Translates normalized navigation intents into dimension-specific movement
 * behaviours (Void drift, Impossible float, Liquid glide, Deep buoyancy, Fractal recursive zoom).
 */
export class WorldController {
  private profile: WorldNavigationProfile = DEFAULT_PROFILE;
  private interaction: DimensionInteractionConfig = DEFAULT_INTERACTION;
  private movementMode: MovementMode = 'void-drift';

  public readonly targetPosition = new THREE.Vector3().copy(DEFAULT_PROFILE.initialPosition);
  public readonly currentPosition = new THREE.Vector3().copy(DEFAULT_PROFILE.initialPosition);

  public targetYaw = DEFAULT_PROFILE.initialYaw;
  public targetPitch = DEFAULT_PROFILE.initialPitch;
  public currentYaw = DEFAULT_PROFILE.initialYaw;
  public currentPitch = DEFAULT_PROFILE.initialPitch;

  /** Live normalized pointer & recursive zoom state read by worlds without React re-renders */
  public readonly pointerNdc = { x: 0, y: 0 };
  public recursiveZoomDepth = 0;
  private recursiveZoomVelocity = 0;

  private isFocused = false;
  private focusAnchor = new THREE.Vector3();

  public setDimensionBehavior(
    profile: Partial<WorldNavigationProfile>,
    movementMode: MovementMode,
    interaction: DimensionInteractionConfig,
  ): void {
    this.profile = { ...DEFAULT_PROFILE, ...profile };
    this.movementMode = movementMode;
    this.interaction = interaction;
    this.recursiveZoomVelocity = 0;
  }

  public setProfile(profile: Partial<WorldNavigationProfile>): void {
    this.profile = { ...this.profile, ...profile };
  }

  public getProfile(): WorldNavigationProfile {
    return this.profile;
  }

  public getMovementMode(): MovementMode {
    return this.movementMode;
  }

  public getInteractionConfig(): DimensionInteractionConfig {
    return this.interaction;
  }

  public isInFocusMode(): boolean {
    return this.isFocused;
  }

  public addRecursiveDiveImpulse(amount: number): void {
    this.recursiveZoomVelocity += amount;
  }

  /**
   * Smoothly frames and zooms toward an interactive 3D target.
   */
  public focusOnTarget(worldPosition: THREE.Vector3, focusDistance = 3.6): void {
    if (!this.interaction.allowFocusZoom) return;

    this.isFocused = true;
    this.focusAnchor.copy(worldPosition);

    _focusDir.subVectors(this.currentPosition, worldPosition);
    if (_focusDir.lengthSq() < 0.0001) {
      _focusDir.set(0, 0, 1);
    } else {
      _focusDir.normalize();
    }

    this.targetPosition.copy(worldPosition).addScaledVector(_focusDir, focusDistance);
    this.enforceSpatialBounds(this.targetPosition);

    _focusDir.subVectors(worldPosition, this.targetPosition).normalize();
    this.targetYaw = Math.atan2(-_focusDir.x, -_focusDir.z);
    this.targetPitch = clamp(
      Math.asin(clamp(_focusDir.y, -1, 1)),
      -this.profile.maxPitch,
      this.profile.maxPitch,
    );
  }

  public exitFocus(resetToDefault = false): void {
    this.isFocused = false;
    if (resetToDefault) {
      this.resetView();
    }
  }

  public resetView(): void {
    this.isFocused = false;
    this.targetPosition.copy(this.profile.initialPosition);
    this.targetYaw = this.profile.initialYaw;
    this.targetPitch = this.profile.initialPitch;
  }

  private enforceSpatialBounds(pos: THREE.Vector3): void {
    const length = pos.length();
    if (length > this.profile.maxOriginRadius) {
      pos.multiplyScalar(this.profile.maxOriginRadius / length);
    } else if (length < this.profile.minOriginDistance) {
      if (length < 0.0001) {
        pos.set(0, 0, this.profile.minOriginDistance);
      } else {
        pos.multiplyScalar(this.profile.minOriginDistance / length);
      }
    }
  }

  /**
   * Updates target and damped camera transforms from normalized InputManager state.
   */
  public step(frame: NavigationFrame, deltaTime: number, elapsedTime: number, reducedMotion: boolean): void {
    this.pointerNdc.x = frame.pointer.x;
    this.pointerNdc.y = frame.pointer.y;

    const lookScale = this.interaction.allowLookDrag ? this.interaction.lookSensitivityScale : 0;
    const moveScale = this.interaction.allowKeyboardMove ? 1 : 0;
    const zoomScale = this.interaction.allowScrollZoom ? this.interaction.zoomSensitivityScale : 0;

    const lookX = frame.lookDeltaX * lookScale;
    const lookY = frame.lookDeltaY * lookScale;
    const moveForward = frame.moveForward * moveScale;
    const moveStrafe = frame.moveStrafe * moveScale;
    const zoomDelta = frame.zoomDelta * zoomScale;

    const hasManualInput =
      Math.abs(moveForward) > 0.001 ||
      Math.abs(moveStrafe) > 0.001 ||
      Math.abs(zoomDelta) > 0.001 ||
      Math.abs(lookX) > 0.001 ||
      Math.abs(lookY) > 0.001;

    if (this.isFocused && hasManualInput) {
      this.isFocused = false;
    }

    if (lookX !== 0 || lookY !== 0) {
      this.targetYaw -= lookX;
      this.targetPitch = clamp(
        this.targetPitch - lookY,
        -this.profile.maxPitch,
        this.profile.maxPitch,
      );

      if (this.profile.maxYaw !== null) {
        this.targetYaw = clamp(this.targetYaw, -this.profile.maxYaw, this.profile.maxYaw);
      }
    }

    _euler.set(this.targetPitch, this.targetYaw, 0, 'YXZ');
    _forward.set(0, 0, -1).applyEuler(_euler).normalize();
    _right.set(1, 0, 0).applyEuler(_euler).normalize();

    if (this.movementMode === 'fractal-recursive') {
      // Scroll & W/S drive continuous recursive zoom depth instead of clamping against center
      const recursiveInput = zoomDelta * 0.22 + moveForward * deltaTime * 0.45;
      this.recursiveZoomVelocity = damp(this.recursiveZoomVelocity, recursiveInput * 12, 6.0, deltaTime);
      this.recursiveZoomDepth +=
        (recursiveInput + this.recursiveZoomVelocity * deltaTime * 0.15) +
        (reducedMotion ? 0 : deltaTime * 0.025);

      // Subtle lateral camera orbit/strafe remains available in Fractal space
      if (moveStrafe !== 0) {
        this.targetPosition.addScaledVector(_right, moveStrafe * this.profile.moveSpeed * deltaTime);
      }
    } else {
      const forwardDistance =
        moveForward * this.profile.moveSpeed * deltaTime +
        zoomDelta * this.profile.zoomStepSpeed;
      const strafeDistance = moveStrafe * this.profile.moveSpeed * deltaTime;

      if (forwardDistance !== 0) {
        this.targetPosition.addScaledVector(_forward, forwardDistance);
      }
      if (strafeDistance !== 0) {
        this.targetPosition.addScaledVector(_right, strafeDistance);
      }
    }

    // Underwater buoyancy & current drift in The Deep
    let buoyancyOffsetY = 0;
    let currentOffsetX = 0;
    if (!reducedMotion && this.interaction.buoyancyAmplitude > 0) {
      buoyancyOffsetY =
        Math.sin(elapsedTime * this.interaction.buoyancyFrequency) *
        this.interaction.buoyancyAmplitude;
      currentOffsetX =
        Math.cos(elapsedTime * this.interaction.ambientDriftSpeed) *
        (this.interaction.buoyancyAmplitude * 0.55);
    }

    this.enforceSpatialBounds(this.targetPosition);

    this.currentPosition.x = damp(
      this.currentPosition.x,
      this.targetPosition.x + currentOffsetX,
      this.profile.positionDamping,
      deltaTime,
    );
    this.currentPosition.y = damp(
      this.currentPosition.y,
      this.targetPosition.y + buoyancyOffsetY,
      this.profile.positionDamping,
      deltaTime,
    );
    this.currentPosition.z = damp(
      this.currentPosition.z,
      this.targetPosition.z,
      this.profile.positionDamping,
      deltaTime,
    );

    const parallaxScale = reducedMotion || frame.isDragging || this.isFocused ? 0 : 1;
    const idleDriftX = reducedMotion ? 0 : Math.sin(elapsedTime * 0.21) * 0.035;
    const idleDriftY = reducedMotion ? 0 : Math.cos(elapsedTime * 0.17) * 0.025;

    const desiredYaw =
      this.targetYaw - (frame.pointer.x * 0.08 * this.profile.parallaxX + idleDriftX) * parallaxScale;
    const desiredPitch = clamp(
      this.targetPitch + (frame.pointer.y * 0.06 * this.profile.parallaxY + idleDriftY) * parallaxScale,
      -this.profile.maxPitch,
      this.profile.maxPitch,
    );

    this.currentYaw = damp(this.currentYaw, desiredYaw, this.profile.rotationDamping, deltaTime);
    this.currentPitch = damp(this.currentPitch, desiredPitch, this.profile.rotationDamping, deltaTime);
  }
}
