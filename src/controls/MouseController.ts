import type { InputActionEvent, PointerNdc } from './types';

const DRAG_THRESHOLD_PX = 6;
const DOUBLE_CLICK_WINDOW_MS = 220;

/**
 * Handles desktop mouse movement, drag look deltas, and disambiguated
 * single-click vs double-click actions.
 */
export class MouseController {
  public readonly pointer: PointerNdc = { x: 0, y: 0 };
  public isDragging = false;

  private element: HTMLElement | null = null;
  private activePointerId: number | null = null;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private movedBeyondThreshold = false;

  private lookDeltaX = 0;
  private lookDeltaY = 0;

  private pendingClickTimer: number | null = null;
  private pendingClickNdc: PointerNdc | null = null;
  private lastClickTime = 0;
  private lastClickX = 0;
  private lastClickY = 0;

  private emitAction: ((action: InputActionEvent) => void) | null = null;

  private updateNdc(clientX: number, clientY: number, out: PointerNdc): void {
    if (!this.element) return;
    const rect = this.element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    out.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    out.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  }

  private clearPendingClick(): void {
    if (this.pendingClickTimer !== null) {
      window.clearTimeout(this.pendingClickTimer);
      this.pendingClickTimer = null;
      this.pendingClickNdc = null;
    }
  }

  private readonly handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;

    this.activePointerId = event.pointerId;
    this.downX = event.clientX;
    this.downY = event.clientY;
    this.lastX = event.clientX;
    this.lastY = event.clientY;
    this.movedBeyondThreshold = false;
    this.isDragging = false;

    this.updateNdc(event.clientX, event.clientY, this.pointer);
  };

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return;

    this.updateNdc(event.clientX, event.clientY, this.pointer);

    if (this.activePointerId !== event.pointerId || !this.element) return;

    const totalDist = Math.hypot(event.clientX - this.downX, event.clientY - this.downY);
    if (totalDist > DRAG_THRESHOLD_PX) {
      this.movedBeyondThreshold = true;
      this.isDragging = true;
      // Dragging cancels any pending click disambiguation
      this.clearPendingClick();
    }

    if (this.isDragging) {
      const rect = this.element.getBoundingClientRect();
      const width = Math.max(rect.width, 1);
      const height = Math.max(rect.height, 1);
      this.lookDeltaX += (event.clientX - this.lastX) / width;
      this.lookDeltaY += (event.clientY - this.lastY) / height;
    }

    this.lastX = event.clientX;
    this.lastY = event.clientY;
  };

  private readonly handlePointerUp = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || this.activePointerId !== event.pointerId) return;

    this.activePointerId = null;
    const wasDrag = this.movedBeyondThreshold;
    this.isDragging = false;
    this.movedBeyondThreshold = false;

    if (wasDrag || !this.emitAction) return;

    const ndc: PointerNdc = { x: 0, y: 0 };
    this.updateNdc(event.clientX, event.clientY, ndc);

    const now = performance.now();
    const isWithinTime = now - this.lastClickTime <= DOUBLE_CLICK_WINDOW_MS;
    const isNearLastClick =
      Math.hypot(event.clientX - this.lastClickX, event.clientY - this.lastClickY) <= 18;

    if (this.pendingClickTimer !== null && isWithinTime && isNearLastClick) {
      this.clearPendingClick();
      this.lastClickTime = 0;
      this.emitAction({ type: 'doubleClick', ndc });
      return;
    }

    this.lastClickTime = now;
    this.lastClickX = event.clientX;
    this.lastClickY = event.clientY;
    this.pendingClickNdc = ndc;

    this.pendingClickTimer = window.setTimeout(() => {
      const queuedNdc = this.pendingClickNdc;
      this.pendingClickTimer = null;
      this.pendingClickNdc = null;
      if (queuedNdc && this.emitAction) {
        this.emitAction({ type: 'click', ndc: queuedNdc });
      }
    }, DOUBLE_CLICK_WINDOW_MS);
  };

  private readonly handlePointerCancel = () => {
    this.resetDragState();
  };

  public attach(element: HTMLElement, onAction: (action: InputActionEvent) => void): void {
    this.detach();
    this.element = element;
    this.emitAction = onAction;

    element.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', this.handlePointerCancel, { passive: true });
  }

  public consumeLookDelta(): { x: number; y: number } {
    const x = this.lookDeltaX;
    const y = this.lookDeltaY;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return { x, y };
  }

  public resetDragState(): void {
    this.activePointerId = null;
    this.isDragging = false;
    this.movedBeyondThreshold = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    this.clearPendingClick();
  }

  public detach(): void {
    if (this.element) {
      this.element.removeEventListener('pointerdown', this.handlePointerDown);
      this.element = null;
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    this.emitAction = null;
    this.resetDragState();
  }
}
