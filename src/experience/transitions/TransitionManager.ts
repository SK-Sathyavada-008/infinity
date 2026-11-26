import gsap from 'gsap';
import * as THREE from 'three';
import type { AudioManager } from '../../audio/AudioManager';
import { useExperienceStore } from '../../state/experienceStore';
import type { TransitionType } from '../components/Portal/portalTypes';
import type { WorldController } from '../core/WorldController';
import type { DimensionId, NavigationKind } from '../worlds/dimensionTypes';
import { worldGraph } from '../worlds/worldRegistry';

export interface PortalEntryRequest {
  portalId: string;
  portalWorldPosition: THREE.Vector3;
  destinationId: DimensionId;
  transitionType: TransitionType;
  navigationKind?: NavigationKind;
  isReturn?: boolean;
  accentColor?: string;
}

export interface TransitionCameraOverride {
  active: boolean;
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
  fovOffset: number;
}

export interface TransitionVisualState {
  active: boolean;
  type: TransitionType;
  veilOpacity: number;
  effectIntensity: number;
  portalExpansion: number;
  outgoingOpacity: number;
  incomingOpacity: number;
  accentColor: THREE.Color;
}

const _dirToPortal = new THREE.Vector3();
const _entryStartPos = new THREE.Vector3();
const _entryRestPos = new THREE.Vector3();
const _lookVec = new THREE.Vector3();

/**
 * Coordinates cinematic GSAP-driven transitions across the WorldGraph.
 * Enforces valid destination checks, prevents duplicate triggers, preserves/restores
 * per-world camera and recursive state, records navigation history, and supports goBack().
 */
export class TransitionManager {
  private timeline: gsap.core.Timeline | null = null;
  private abortTween: gsap.core.Tween | null = null;
  private settleTimelinePromise: (() => void) | null = null;
  private isTransitioningFlag = false;
  private activeTransitionToken = 0;

  private portalExpandListeners = new Map<string, (expansion: number) => void>();

  private readonly rig = {
    approachProgress: 0,
    portalExpansion: 0,
    veilOpacity: 0,
    effectIntensity: 0,
    fovOffset: 0,
    incomingProgress: 0,
    outgoingOpacity: 1,
    incomingOpacity: 0,
  };

  private readonly startPos = new THREE.Vector3();
  private startYaw = 0;
  private startPitch = 0;

  private readonly portalTargetPos = new THREE.Vector3();
  private portalTargetYaw = 0;
  private portalTargetPitch = 0;

  private destRestYaw = 0;
  private destRestPitch = 0;

  private activePortalId: string | null = null;
  private activeType: TransitionType = 'warp';
  private readonly activeAccent = new THREE.Color('#6f8bff');

  private readonly cameraOverride: TransitionCameraOverride = {
    active: false,
    position: new THREE.Vector3(),
    yaw: 0,
    pitch: 0,
    fovOffset: 0,
  };

  private mountResolvers = new Map<DimensionId, () => void>();
  private audioManager: AudioManager | null = null;

  public setAudioManager(audioManager: AudioManager): void {
    this.audioManager = audioManager;
  }

  public isTransitioning(): boolean {
    return this.isTransitioningFlag;
  }

  public registerPortalAnimator(
    portalId: string,
    callback: (expansion: number) => void,
  ): () => void {
    this.portalExpandListeners.set(portalId, callback);
    return () => {
      if (this.portalExpandListeners.get(portalId) === callback) {
        this.portalExpandListeners.delete(portalId);
      }
    };
  }

  public notifyDimensionMounted(dimensionId: DimensionId): void {
    const resolver = this.mountResolvers.get(dimensionId);
    if (resolver) {
      this.mountResolvers.delete(dimensionId);
      resolver();
    }
  }

  private waitForDimensionMount(dimensionId: DimensionId, timeoutMs = 8000): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.mountResolvers.delete(dimensionId);
        reject(new Error(`Timed out waiting for dimension "${dimensionId}" to load.`));
      }, timeoutMs);

      this.mountResolvers.set(dimensionId, () => {
        window.clearTimeout(timer);
        resolve();
      });
    });
  }

  public getCameraOverride(): TransitionCameraOverride {
    return this.cameraOverride;
  }

  public getVisualState(): TransitionVisualState {
    return {
      active: this.isTransitioningFlag,
      type: this.activeType,
      veilOpacity: this.rig.veilOpacity,
      effectIntensity: this.rig.effectIntensity,
      portalExpansion: this.rig.portalExpansion,
      outgoingOpacity: this.rig.outgoingOpacity,
      incomingOpacity: this.rig.incomingOpacity,
      accentColor: this.activeAccent,
    };
  }

  private resetRig(): void {
    this.rig.approachProgress = 0;
    this.rig.portalExpansion = 0;
    this.rig.veilOpacity = 0;
    this.rig.effectIntensity = 0;
    this.rig.fovOffset = 0;
    this.rig.incomingProgress = 0;
    this.rig.outgoingOpacity = 1;
    this.rig.incomingOpacity = 0;
    this.cameraOverride.active = false;
    this.cameraOverride.fovOffset = 0;
  }

  private emitPortalExpansion(expansion: number): void {
    if (!this.activePortalId) return;
    this.portalExpandListeners.get(this.activePortalId)?.(expansion);
  }

  /**
   * Navigates back to the previous dimension in history while preserving overall state.
   */
  public async goBack(worldController: WorldController): Promise<boolean> {
    if (this.isTransitioningFlag) return false;

    const store = useExperienceStore.getState();
    if (store.worldHistory.length <= 1) return false;

    const previousEntry = store.worldHistory[store.worldHistory.length - 2];
    if (!worldGraph.hasNode(previousEntry.dimensionId)) return false;

    const targetPos = worldController.currentPosition.clone().add(new THREE.Vector3(0, 0, -2.5));

    return this.enterPortal(
      {
        portalId: `history-return-${previousEntry.dimensionId}`,
        portalWorldPosition: targetPos,
        destinationId: previousEntry.dimensionId,
        transitionType: 'fade',
        navigationKind: 'return',
        isReturn: true,
        accentColor: '#7c8cff',
      },
      worldController,
    );
  }

  /**
   * Initiates the portal transition sequence into a validated destination dimension.
   */
  public async enterPortal(
    request: PortalEntryRequest,
    worldController: WorldController,
  ): Promise<boolean> {
    if (this.isTransitioningFlag) {
      return false;
    }

    const store = useExperienceStore.getState();
    const sourceId = store.activeDimension;
    const isReturn = request.isReturn ?? request.navigationKind === 'return';

    // Strict graph & destination validation
    if (!worldGraph.canTraverse(sourceId, request.destinationId, isReturn)) {
      store.setTransitionState({
        transitionError: `Blocked invalid transition from "${sourceId}" to "${request.destinationId}".`,
      });
      return false;
    }

    const destinationDef = worldGraph.getNode(request.destinationId);
    if (!destinationDef) {
      return false;
    }

    const token = ++this.activeTransitionToken;
    this.isTransitioningFlag = true;
    this.activePortalId = request.portalId;
    this.activeType = request.transitionType;
    this.activeAccent.set(request.accentColor ?? '#728dff');

    this.resetRig();

    // Save outgoing world state snapshot before departing
    store.saveWorldSnapshot(sourceId, {
      position: [
        worldController.currentPosition.x,
        worldController.currentPosition.y,
        worldController.currentPosition.z,
      ],
      yaw: worldController.currentYaw,
      pitch: worldController.currentPitch,
      scrollProgress: store.explorationProgress,
      recursiveZoomDepth: worldController.recursiveZoomDepth,
      savedAt: Date.now(),
    });

    this.startPos.copy(worldController.currentPosition);
    this.startYaw = worldController.currentYaw;
    this.startPitch = worldController.currentPitch;

    this.portalTargetPos.copy(request.portalWorldPosition);
    _dirToPortal.subVectors(this.portalTargetPos, this.startPos);
    if (_dirToPortal.lengthSq() < 0.0001) {
      _dirToPortal.set(0, 0, -1);
    } else {
      _dirToPortal.normalize();
    }
    this.portalTargetYaw = Math.atan2(-_dirToPortal.x, -_dirToPortal.z);
    this.portalTargetPitch = Math.asin(THREE.MathUtils.clamp(_dirToPortal.y, -0.95, 0.95));

    // Check if returning to a previously visited dimension with a saved snapshot
    const preserved = isReturn ? store.getWorldSnapshot(request.destinationId) : undefined;

    _entryStartPos.set(...destinationDef.entryOffset);
    if (preserved) {
      _entryRestPos.set(...preserved.position);
      this.destRestYaw = preserved.yaw;
      this.destRestPitch = preserved.pitch;
    } else {
      _entryRestPos.copy(destinationDef.cameraProfile.initialPosition ?? new THREE.Vector3(0, 0, 8.8));
      this.destRestYaw = destinationDef.cameraProfile.initialYaw ?? 0;
      this.destRestPitch = destinationDef.cameraProfile.initialPitch ?? 0;
    }

    this.cameraOverride.active = true;
    this.cameraOverride.position.copy(this.startPos);
    this.cameraOverride.yaw = this.startYaw;
    this.cameraOverride.pitch = this.startPitch;
    this.cameraOverride.fovOffset = 0;

    const reducedMotion = store.reducedMotion;
    const approachDuration = reducedMotion ? 0.25 : 0.75;
    const expandDuration = reducedMotion ? 0.25 : 0.65;
    const emergeDuration = reducedMotion ? 0.35 : 0.95;

    const maxFovBoost =
      request.transitionType === 'warp'
        ? 34
        : request.transitionType === 'zoom' || request.transitionType === 'expansion'
          ? 24
          : 10;

    store.setSelectedObjectId(null);
    store.setHoveredObjectId(null);
    store.setFocusedObjectId(null);
    store.setTransitionState({
      outgoingDimension: sourceId,
      incomingDimension: request.destinationId,
      transitionPhase: 'approaching',
      transitionType: request.transitionType,
      transitionProgress: 0,
      transitionError: null,
      isReturn,
    });

    if (this.audioManager) {
      this.audioManager.transitions.playTransitionCue(
        request.transitionType,
        'approach',
        this.audioManager.isAudible(),
      );
    }

    try {
      await new Promise<void>((resolve, reject) => {
        if (token !== this.activeTransitionToken) {
          reject(new Error('Transition cancelled'));
          return;
        }

        this.settleTimelinePromise = () => {
          this.settleTimelinePromise = null;
          resolve();
        };

        const tl = gsap.timeline({
          onComplete: () => {
            this.settleTimelinePromise = null;
            resolve();
          },
        });
        this.timeline = tl;

        void destinationDef.load();

        tl.to(this.rig, {
          approachProgress: 1,
          fovOffset: reducedMotion ? 0 : maxFovBoost,
          duration: approachDuration + expandDuration * 0.7,
          ease: 'power3.in',
          onUpdate: () => {
            const t = this.rig.approachProgress;
            this.cameraOverride.position.lerpVectors(this.startPos, this.portalTargetPos, t);
            this.cameraOverride.yaw = this.lerpAngle(this.startYaw, this.portalTargetYaw, t);
            this.cameraOverride.pitch = THREE.MathUtils.lerp(
              this.startPitch,
              this.portalTargetPitch,
              t,
            );
            this.cameraOverride.fovOffset = this.rig.fovOffset;
            useExperienceStore.getState().setTransitionState({
              transitionProgress: t * 0.45,
            });
          },
        });

        tl.to(
          this.rig,
          {
            portalExpansion: 1,
            veilOpacity: 1,
            effectIntensity: 1,
            outgoingOpacity: 0,
            duration: expandDuration,
            ease: 'power2.inOut',
            onStart: () => {
              useExperienceStore.getState().setTransitionState({
                transitionPhase: 'expanding',
              });
            },
            onUpdate: () => {
              this.emitPortalExpansion(this.rig.portalExpansion);
            },
          },
          approachDuration * 0.45,
        );
      });

      if (token !== this.activeTransitionToken) return false;

      useExperienceStore.getState().setTransitionState({
        transitionPhase: 'loading',
        incomingDimension: request.destinationId,
        transitionProgress: 0.5,
      });

      await destinationDef.load();
      const mountPromise = this.waitForDimensionMount(request.destinationId);

      // Update world history & active dimension in Zustand
      const liveStore = useExperienceStore.getState();
      if (isReturn) {
        const popped = liveStore.popHistoryForReturn();
        if (!popped || popped.dimensionId !== request.destinationId) {
          liveStore.recordWorldTransition({
            dimensionId: request.destinationId,
            enteredFrom: sourceId,
            viaPortalId: request.portalId,
            navigationKind: 'return',
            transitionType: request.transitionType,
          });
        }
      } else {
        liveStore.recordWorldTransition({
          dimensionId: request.destinationId,
          enteredFrom: sourceId,
          viaPortalId: request.portalId,
          navigationKind: request.navigationKind ?? 'branching',
          transitionType: request.transitionType,
        });
      }
      liveStore.setCameraMode(destinationDef.movementMode);

      await mountPromise;

      if (token !== this.activeTransitionToken) return false;

      worldController.setDimensionBehavior(
        destinationDef.cameraProfile,
        destinationDef.movementMode,
        destinationDef.interactionConfig,
      );
      if (preserved) {
        worldController.recursiveZoomDepth = preserved.recursiveZoomDepth;
      }
      worldController.currentPosition.copy(_entryStartPos);
      worldController.targetPosition.copy(_entryRestPos);
      worldController.currentYaw = this.destRestYaw;
      worldController.targetYaw = this.destRestYaw;
      worldController.currentPitch = this.destRestPitch;
      worldController.targetPitch = this.destRestPitch;

      _lookVec.copy(_entryRestPos).negate();

      useExperienceStore.getState().setTransitionState({
        transitionPhase: 'entering',
        outgoingDimension: sourceId,
        incomingDimension: request.destinationId,
      });

      if (this.audioManager) {
        this.audioManager.transitions.playTransitionCue(
          request.transitionType,
          'emerge',
          this.audioManager.isAudible(),
        );
      }

      await new Promise<void>((resolve) => {
        this.settleTimelinePromise = () => {
          this.settleTimelinePromise = null;
          resolve();
        };

        const tl = gsap.timeline({
          onComplete: () => {
            this.settleTimelinePromise = null;
            resolve();
          },
        });
        this.timeline = tl;

        tl.to(this.rig, {
          incomingProgress: 1,
          incomingOpacity: 1,
          veilOpacity: 0,
          effectIntensity: 0,
          fovOffset: 0,
          duration: emergeDuration,
          ease: 'power3.out',
          onUpdate: () => {
            const t = this.rig.incomingProgress;
            this.cameraOverride.position.lerpVectors(_entryStartPos, _entryRestPos, t);
            this.cameraOverride.yaw = this.destRestYaw;
            this.cameraOverride.pitch = this.destRestPitch;
            this.cameraOverride.fovOffset = this.rig.fovOffset;
            useExperienceStore.getState().setTransitionState({
              transitionProgress: 0.5 + t * 0.5,
            });
          },
        });
      });

      if (token !== this.activeTransitionToken) return false;

      worldController.currentPosition.copy(_entryRestPos);
      worldController.targetPosition.copy(_entryRestPos);
      worldController.currentYaw = this.destRestYaw;
      worldController.targetYaw = this.destRestYaw;
      worldController.currentPitch = this.destRestPitch;
      worldController.targetPitch = this.destRestPitch;

      this.finishCleanly(request.destinationId);
      return true;
    } catch (error) {
      if (token === this.activeTransitionToken) {
        this.recoverFromFailure(
          sourceId,
          worldController,
          error instanceof Error ? error.message : 'Transition failed.',
        );
      }
      return false;
    }
  }

  public abort(worldController: WorldController): void {
    if (!this.isTransitioningFlag) return;

    const phase = useExperienceStore.getState().transitionPhase;
    if (phase !== 'approaching' && phase !== 'expanding') return;

    this.activeTransitionToken++;
    this.timeline?.kill();
    this.timeline = null;
    this.abortTween?.kill();
    this.abortTween = null;
    this.settleTimelinePromise?.();
    this.emitPortalExpansion(0);

    const sourceId = useExperienceStore.getState().activeDimension;
    useExperienceStore.getState().setTransitionState({
      transitionPhase: 'aborting',
    });

    if (this.audioManager) {
      this.audioManager.transitions.playTransitionCue(
        this.activeType,
        'abort',
        this.audioManager.isAudible(),
      );
    }

    this.abortTween = gsap.to(this.rig, {
      veilOpacity: 0,
      effectIntensity: 0,
      portalExpansion: 0,
      fovOffset: 0,
      outgoingOpacity: 1,
      duration: 0.35,
      ease: 'power2.out',
      onUpdate: () => {
        this.cameraOverride.position.lerp(this.startPos, 0.25);
        this.cameraOverride.fovOffset = this.rig.fovOffset;
      },
      onComplete: () => {
        this.abortTween = null;
        worldController.currentPosition.copy(this.startPos);
        worldController.targetPosition.copy(this.startPos);
        this.finishCleanly(sourceId);
      },
    });
  }

  private recoverFromFailure(
    fallbackDimension: DimensionId,
    worldController: WorldController,
    errorMessage: string,
  ): void {
    this.timeline?.kill();
    this.timeline = null;
    this.emitPortalExpansion(0);
    this.resetRig();
    this.isTransitioningFlag = false;
    this.activePortalId = null;

    const fallbackDef = worldGraph.getNode(fallbackDimension);
    if (fallbackDef) {
      worldController.setDimensionBehavior(
        fallbackDef.cameraProfile,
        fallbackDef.movementMode,
        fallbackDef.interactionConfig,
      );
      useExperienceStore.getState().setCameraMode(fallbackDef.movementMode);
    }
    worldController.resetView();

    useExperienceStore.getState().setTransitionState({
      activeDimension: fallbackDimension,
      outgoingDimension: null,
      incomingDimension: null,
      transitionPhase: 'idle',
      transitionProgress: 0,
      transitionError: errorMessage,
      isReturn: false,
    });
  }

  private finishCleanly(activeDimension: DimensionId): void {
    this.timeline?.kill();
    this.timeline = null;
    this.emitPortalExpansion(0);
    this.resetRig();
    this.isTransitioningFlag = false;
    this.activePortalId = null;

    useExperienceStore.getState().setTransitionState({
      activeDimension,
      outgoingDimension: null,
      incomingDimension: null,
      transitionPhase: 'idle',
      transitionProgress: 0,
      transitionError: null,
      isReturn: false,
    });
  }

  private lerpAngle(start: number, end: number, alpha: number): number {
    let diff = ((end - start + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return start + diff * alpha;
  }

  public dispose(): void {
    this.activeTransitionToken++;
    this.timeline?.kill();
    this.timeline = null;
    this.abortTween?.kill();
    this.abortTween = null;
    this.settleTimelinePromise?.();
    this.mountResolvers.clear();
    this.portalExpandListeners.clear();
    this.resetRig();
    this.isTransitioningFlag = false;
  }
}
