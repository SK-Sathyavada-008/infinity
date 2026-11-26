import type { InputActionEvent } from './types';

const MOVEMENT_CODES = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Handles keyboard movement (WASD / Arrow keys) and contextual keys (Space, Escape)
 * without interfering with browser shortcuts or text inputs.
 */
export class KeyboardController {
  private heldCodes = new Set<string>();
  private emitAction: ((action: InputActionEvent) => void) | null = null;
  private isAttached = false;

  private readonly handleKeyDown = (event: KeyboardEvent) => {
    // Never intercept browser or OS modifier shortcuts (Ctrl+R, Cmd+W, Alt+Left, etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (isEditableTarget(event.target)) return;

    if (MOVEMENT_CODES.has(event.code)) {
      if (event.code.startsWith('Arrow')) {
        event.preventDefault();
      }
      this.heldCodes.add(event.code);
      return;
    }

    if (event.code === 'Space' && !event.repeat) {
      event.preventDefault();
      this.emitAction?.({ type: 'contextAction' });
      return;
    }

    if (event.code === 'Escape' && !event.repeat) {
      this.emitAction?.({ type: 'cancel' });
      return;
    }

    if ((event.code === 'Backspace' || event.code === 'KeyB') && !event.repeat) {
      event.preventDefault();
      this.emitAction?.({ type: 'navigateBack' });
      return;
    }

    if (event.code === 'KeyM' && !event.repeat) {
      this.emitAction?.({ type: 'toggleAudio' });
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent) => {
    this.heldCodes.delete(event.code);
  };

  public attach(onAction: (action: InputActionEvent) => void): void {
    this.detach();
    this.emitAction = onAction;
    this.isAttached = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp, { passive: true });
  }

  public getMovementAxes(): { forward: number; strafe: number } {
    let forward = 0;
    let strafe = 0;

    if (this.heldCodes.has('KeyW') || this.heldCodes.has('ArrowUp')) forward += 1;
    if (this.heldCodes.has('KeyS') || this.heldCodes.has('ArrowDown')) forward -= 1;
    if (this.heldCodes.has('KeyD') || this.heldCodes.has('ArrowRight')) strafe += 1;
    if (this.heldCodes.has('KeyA') || this.heldCodes.has('ArrowLeft')) strafe -= 1;

    // Normalize diagonal keyboard input so diagonal motion isn't faster
    const magnitude = Math.hypot(forward, strafe);
    if (magnitude > 1) {
      forward /= magnitude;
      strafe /= magnitude;
    }

    return { forward, strafe };
  }

  public reset(): void {
    this.heldCodes.clear();
  }

  public detach(): void {
    if (this.isAttached) {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      this.isAttached = false;
    }
    this.emitAction = null;
    this.reset();
  }
}
