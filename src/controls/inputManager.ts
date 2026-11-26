import type { InputMode } from '../experience/worlds/dimensionTypes';
import { useExperienceStore } from '../state/experienceStore';
import { clamp } from '../utils/math';
import { KeyboardController } from './KeyboardController';
import { MouseController } from './MouseController';
import { ScrollController } from './ScrollController';
import { TouchController } from './TouchController';
import {
  DEFAULT_SENSITIVITY,
  type InputActionEvent,
  type NavigationFrame,
  type PointerNdc,
  type SensitivityConfig,
} from './types';

/**
 * Centralized input coordinator.
 * Aggregates Scroll, Mouse, Keyboard, and Touch controllers into normalized
 * navigation intents and queued discrete interaction events without modifying
 * the camera directly.
 */
export class InputManager {
  public readonly scroll = new ScrollController();
  public readonly mouse = new MouseController();
  public readonly keyboard = new KeyboardController();
  public readonly touch = new TouchController();

  private sensitivity: SensitivityConfig = { ...DEFAULT_SENSITIVITY };
  private scrollProgress = 0.3;
  private activeInputMode: InputMode = 'pointer';
  private virtualForward = 0;
  private virtualStrafe = 0;
  private actionQueue: InputActionEvent[] = [];
  private target: HTMLElement | null = null;
  private isAttached = false;

  private syncInputMode(mode: InputMode): void {
    if (this.activeInputMode === mode) return;
    this.activeInputMode = mode;
    useExperienceStore.getState().setInputMode(mode);
  }

  public setVirtualMovement(forward: number, strafe: number): void {
    this.virtualForward = clamp(forward, -1, 1);
    this.virtualStrafe = clamp(strafe, -1, 1);
    if (forward !== 0 || strafe !== 0) {
      this.syncInputMode('touch');
    }
  }

  public triggerAction(action: InputActionEvent): void {
    this.actionQueue.push(action);
  }

  private readonly enqueueAction = (action: InputActionEvent) => {
    this.actionQueue.push(action);
  };

  private readonly handleWindowBlur = () => {
    this.mouse.resetDragState();
    this.keyboard.reset();
    this.touch.reset();
    this.scroll.reset();
  };

  private readonly handleWindowFocus = () => {
    this.keyboard.reset();
  };

  public setSensitivity(partial: Partial<SensitivityConfig>): void {
    this.sensitivity = { ...this.sensitivity, ...partial };
  }

  public getSensitivity(): SensitivityConfig {
    return this.sensitivity;
  }

  public getScrollProgress(): number {
    return this.scrollProgress;
  }

  public setScrollProgress(progress: number): void {
    this.scrollProgress = clamp(progress, 0, 1);
  }

  public getPointerNdc(): PointerNdc {
    return this.touch.isTouching ? this.touch.pointer : this.mouse.pointer;
  }

  public attach(element: HTMLElement): () => void {
    this.detach();
    this.target = element;
    this.isAttached = true;

    this.scroll.attach(element);
    this.mouse.attach(element, this.enqueueAction);
    this.keyboard.attach(this.enqueueAction);
    this.touch.attach(element, this.enqueueAction);

    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('focus', this.handleWindowFocus);
    window.addEventListener('orientationchange', this.handleWindowBlur);

    return () => this.detach();
  }

  /**
   * Drains per-frame continuous movement & look deltas into normalized intent.
   */
  public sampleFrame(deltaTime: number): NavigationFrame {
    const wheelDelta = this.scroll.consumeDelta();
    const mouseLook = this.mouse.consumeLookDelta();
    const touchDeltas = this.touch.consumeDeltas();
    const keyAxes = this.keyboard.getMovementAxes();

    const zoomDelta =
      wheelDelta * this.sensitivity.scroll +
      touchDeltas.pinchDelta * this.sensitivity.pinchZoom +
      touchDeltas.swipeDelta * this.sensitivity.touchSwipe;

    const moveForward = clamp(
      keyAxes.forward + this.virtualForward,
      -1,
      1,
    );
    const moveStrafe = clamp(
      keyAxes.strafe + this.virtualStrafe + touchDeltas.panStrafeDelta * 8,
      -1,
      1,
    );

    // Update normalized scrollProgress [0..1] for world controllers
    const progressStep = zoomDelta * 0.08 + moveForward * deltaTime * 0.16;
    if (progressStep !== 0) {
      this.scrollProgress = clamp(this.scrollProgress + progressStep, 0, 1);
    }

    const lookDeltaX =
      mouseLook.x * this.sensitivity.mouseLook +
      touchDeltas.lookDeltaX * this.sensitivity.touchLook;
    const lookDeltaY =
      mouseLook.y * this.sensitivity.mouseLook +
      touchDeltas.lookDeltaY * this.sensitivity.touchLook;

    if (
      this.touch.isTouching ||
      touchDeltas.pinchDelta !== 0 ||
      touchDeltas.swipeDelta !== 0 ||
      this.virtualForward !== 0 ||
      this.virtualStrafe !== 0
    ) {
      this.syncInputMode('touch');
    } else if (keyAxes.forward !== 0 || keyAxes.strafe !== 0) {
      this.syncInputMode('keyboard');
    } else if (this.mouse.isDragging || wheelDelta !== 0 || mouseLook.x !== 0 || mouseLook.y !== 0) {
      this.syncInputMode('pointer');
    }

    return {
      moveForward: moveForward * this.sensitivity.keyboardMove,
      moveStrafe: moveStrafe * this.sensitivity.keyboardMove,
      lookDeltaX,
      lookDeltaY,
      zoomDelta,
      scrollProgress: this.scrollProgress,
      pointer: this.getPointerNdc(),
      isDragging: this.mouse.isDragging || this.touch.isTouching,
    };
  }

  public consumeActions(): InputActionEvent[] {
    if (this.actionQueue.length === 0) return [];
    const actions = this.actionQueue;
    this.actionQueue = [];
    return actions;
  }

  public detach(): void {
    if (this.isAttached) {
      window.removeEventListener('blur', this.handleWindowBlur);
      window.removeEventListener('focus', this.handleWindowFocus);
      window.removeEventListener('orientationchange', this.handleWindowBlur);
      this.isAttached = false;
    }
    this.virtualForward = 0;
    this.virtualStrafe = 0;

    this.scroll.detach();
    this.mouse.detach();
    this.keyboard.detach();
    this.touch.detach();
    this.actionQueue = [];
    this.target = null;
  }

  public getAttachedElement(): HTMLElement | null {
    return this.target;
  }
}
