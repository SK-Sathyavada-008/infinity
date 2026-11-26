import type { InputActionEvent, PointerNdc } from './types';

const TAP_MAX_DURATION_MS = 260;
const TAP_MAX_TRAVEL_PX = 10;
const DOUBLE_TAP_WINDOW_MS = 240;
const SWIPE_MAX_DURATION_MS = 260;
const SWIPE_MIN_VERTICAL_PX = 28;

/**
 * Handles mobile/tablet touch gestures:
 * - One-finger drag: look around
 * - Quick vertical swipe: forward/backward depth impulse
 * - Two-finger pinch: smooth zoom
 * - Two-finger pan: lateral/forward glide
 * - Tap & double-tap: disambiguated selection and focus/zoom
 */
export class TouchController {
  public readonly pointer: PointerNdc = { x: 0, y: 0 };
  public isTouching = false;

  private element: HTMLElement | null = null;
  private emitAction: ((action: InputActionEvent) => void) | null = null;

  private startTime = 0;
  private startX = 0;
  private startY = 0;
  private lastX = 0;
  private lastY = 0;
  private maxTravel = 0;
  private lastPinchDistance: number | null = null;
  private lastMidpointX: number | null = null;
  private lastMidpointY: number | null = null;

  private lookDeltaX = 0;
  private lookDeltaY = 0;
  private swipeDelta = 0;
  private pinchDelta = 0;
  private panStrafeDelta = 0;

  private pendingTapTimer: number | null = null;
  private pendingTapNdc: PointerNdc | null = null;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  private updateNdc(clientX: number, clientY: number, out: PointerNdc): void {
    if (!this.element) return;
    const rect = this.element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    out.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    out.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  }

  private getPinchDistance(touches: TouchList): number {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  }

  private getMidpoint(touches: TouchList): { x: number; y: number } {
    return {
      x: (touches[0].clientX + touches[1].clientX) * 0.5,
      y: (touches[0].clientY + touches[1].clientY) * 0.5,
    };
  }

  private clearPendingTap(): void {
    if (this.pendingTapTimer !== null) {
      window.clearTimeout(this.pendingTapTimer);
      this.pendingTapTimer = null;
      this.pendingTapNdc = null;
    }
  }

  private readonly handleTouchStart = (event: TouchEvent) => {
    if (event.cancelable) {
      event.preventDefault();
    }
    this.isTouching = true;

    if (event.touches.length === 1) {
      const touch = event.touches[0];
      this.startTime = performance.now();
      this.startX = touch.clientX;
      this.startY = touch.clientY;
      this.lastX = touch.clientX;
      this.lastY = touch.clientY;
      this.maxTravel = 0;
      this.lastPinchDistance = null;
      this.lastMidpointX = null;
      this.lastMidpointY = null;
      this.updateNdc(touch.clientX, touch.clientY, this.pointer);
    } else if (event.touches.length >= 2) {
      this.clearPendingTap();
      this.lastPinchDistance = this.getPinchDistance(event.touches);
      const mid = this.getMidpoint(event.touches);
      this.lastMidpointX = mid.x;
      this.lastMidpointY = mid.y;
      this.maxTravel = TAP_MAX_TRAVEL_PX + 1;
    }
  };

  private readonly handleTouchMove = (event: TouchEvent) => {
    if (!this.element) return;
    if (event.cancelable) {
      event.preventDefault();
    }

    if (event.touches.length === 1 && this.lastPinchDistance === null) {
      const touch = event.touches[0];
      const rect = this.element.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);

      const dx = touch.clientX - this.lastX;
      const dy = touch.clientY - this.lastY;

      this.lookDeltaX += dx / width;
      this.lookDeltaY += dy / height;

      const travel = Math.hypot(touch.clientX - this.startX, touch.clientY - this.startY);
      this.maxTravel = Math.max(this.maxTravel, travel);

      this.lastX = touch.clientX;
      this.lastY = touch.clientY;
      this.updateNdc(touch.clientX, touch.clientY, this.pointer);
    } else if (event.touches.length >= 2) {
      const distance = this.getPinchDistance(event.touches);
      if (this.lastPinchDistance !== null) {
        this.pinchDelta += distance - this.lastPinchDistance;
      }
      this.lastPinchDistance = distance;

      const mid = this.getMidpoint(event.touches);
      if (this.lastMidpointX !== null && this.lastMidpointY !== null) {
        const rect = this.element.getBoundingClientRect();
        const width = Math.max(rect.width, 1);
        this.panStrafeDelta += -((mid.x - this.lastMidpointX) / width) * 2.2;
      }
      this.lastMidpointX = mid.x;
      this.lastMidpointY = mid.y;
    }
  };

  private readonly handleTouchEnd = (event: TouchEvent) => {
    if (event.touches.length < 2) {
      this.lastPinchDistance = null;
      this.lastMidpointX = null;
      this.lastMidpointY = null;
    }

    if (event.touches.length > 0) return;

    this.isTouching = false;
    const elapsed = performance.now() - this.startTime;
    const changed = event.changedTouches[0];
    if (!changed) return;

    const totalDx = changed.clientX - this.startX;
    const totalDy = changed.clientY - this.startY;
    const absDx = Math.abs(totalDx);
    const absDy = Math.abs(totalDy);

    if (
      elapsed <= SWIPE_MAX_DURATION_MS &&
      absDy >= SWIPE_MIN_VERTICAL_PX &&
      absDy > absDx * 1.5
    ) {
      this.swipeDelta += -totalDy;
      this.clearPendingTap();
      return;
    }

    if (elapsed > TAP_MAX_DURATION_MS || this.maxTravel > TAP_MAX_TRAVEL_PX || !this.emitAction) {
      return;
    }

    const ndc: PointerNdc = { x: 0, y: 0 };
    this.updateNdc(changed.clientX, changed.clientY, ndc);

    const now = performance.now();
    const isWithinTime = now - this.lastTapTime <= DOUBLE_TAP_WINDOW_MS;
    const isNearLastTap =
      Math.hypot(changed.clientX - this.lastTapX, changed.clientY - this.lastTapY) <= 28;

    if (this.pendingTapTimer !== null && isWithinTime && isNearLastTap) {
      this.clearPendingTap();
      this.lastTapTime = 0;
      this.emitAction({ type: 'doubleClick', ndc });
      return;
    }

    this.lastTapTime = now;
    this.lastTapX = changed.clientX;
    this.lastTapY = changed.clientY;
    this.pendingTapNdc = ndc;

    this.pendingTapTimer = window.setTimeout(() => {
      const queuedNdc = this.pendingTapNdc;
      this.pendingTapTimer = null;
      this.pendingTapNdc = null;
      if (queuedNdc && this.emitAction) {
        this.emitAction({ type: 'click', ndc: queuedNdc });
      }
    }, DOUBLE_TAP_WINDOW_MS);
  };

  private readonly handleTouchCancel = () => {
    this.reset();
  };

  public attach(element: HTMLElement, onAction: (action: InputActionEvent) => void): void {
    this.detach();
    this.element = element;
    this.emitAction = onAction;

    element.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    element.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    element.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    element.addEventListener('touchcancel', this.handleTouchCancel, { passive: true });
  }

  public consumeDeltas(): {
    lookDeltaX: number;
    lookDeltaY: number;
    swipeDelta: number;
    pinchDelta: number;
    panStrafeDelta: number;
  } {
    const result = {
      lookDeltaX: this.lookDeltaX,
      lookDeltaY: this.lookDeltaY,
      swipeDelta: this.swipeDelta,
      pinchDelta: this.pinchDelta,
      panStrafeDelta: this.panStrafeDelta,
    };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.swipeDelta = 0;
    this.pinchDelta = 0;
    this.panStrafeDelta = 0;
    return result;
  }

  public reset(): void {
    this.isTouching = false;
    this.lastPinchDistance = null;
    this.lastMidpointX = null;
    this.lastMidpointY = null;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.swipeDelta = 0;
    this.pinchDelta = 0;
    this.panStrafeDelta = 0;
    this.clearPendingTap();
  }

  public detach(): void {
    if (this.element) {
      this.element.removeEventListener('touchstart', this.handleTouchStart);
      this.element.removeEventListener('touchmove', this.handleTouchMove);
      this.element.removeEventListener('touchend', this.handleTouchEnd);
      this.element.removeEventListener('touchcancel', this.handleTouchCancel);
      this.element = null;
    }
    this.emitAction = null;
    this.reset();
  }
}
