import { useEffect, useRef, useState } from 'react';
import { useExperienceServices } from '../experience/core/ExperienceProvider';
import { useExperienceStore } from '../state/experienceStore';

const PAD_RADIUS_PX = 36;

/**
 * Adaptive touch-only navigation controls:
 * - Translucent virtual drift pad feeding normalized forward/strafe input into InputManager
 * - Contextual Exit / Back / Pulse pills for worlds with free movement or focus states
 * Never modifies the camera directly; all inputs route through InputManager.
 */
export function MobileTouchControls() {
  const { inputManager } = useExperienceServices();

  const isTouchDevice = useExperienceStore((state) => state.isTouchDevice);
  const inputMode = useExperienceStore((state) => state.inputMode);
  const isTransitioning = useExperienceStore((state) => state.activeTransition.active);
  const focusedObjectId = useExperienceStore((state) => state.focusedObjectId);
  const historyLength = useExperienceStore((state) => state.worldHistory.length);
  const contextLost = useExperienceStore((state) => state.contextLost);

  const padRef = useRef<HTMLDivElement>(null);
  const activeTouchIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const visible = (isTouchDevice || inputMode === 'touch') && !contextLost && !isTransitioning;

  useEffect(() => {
    if (!visible) {
      activeTouchIdRef.current = null;
      inputManager.setVirtualMovement(0, 0);
      setKnobOffset({ x: 0, y: 0 });
    }
  }, [inputManager, visible]);

  useEffect(() => {
    const resetPad = () => {
      activeTouchIdRef.current = null;
      inputManager.setVirtualMovement(0, 0);
      setKnobOffset({ x: 0, y: 0 });
    };

    window.addEventListener('blur', resetPad);
    window.addEventListener('orientationchange', resetPad);
    return () => {
      window.removeEventListener('blur', resetPad);
      window.removeEventListener('orientationchange', resetPad);
      inputManager.setVirtualMovement(0, 0);
    };
  }, [inputManager]);

  if (!visible) return null;

  const updateFromClient = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.5;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);
    if (dist > PAD_RADIUS_PX) {
      const scale = PAD_RADIUS_PX / dist;
      dx *= scale;
      dy *= scale;
    }

    setKnobOffset({ x: dx, y: dy });
    // Up (-dy) moves forward (+1), right (+dx) strafes right (+1)
    inputManager.setVirtualMovement(-dy / PAD_RADIUS_PX, dx / PAD_RADIUS_PX);
  };

  return (
    <div className="infinite-touch-hud" aria-label="Touch navigation controls">
      <div
        ref={padRef}
        className="infinite-touch-pad"
        role="application"
        aria-label="Movement drift pad"
        onTouchStart={(event) => {
          if (event.cancelable) event.preventDefault();
          event.stopPropagation();
          const touch = event.changedTouches[0];
          if (!touch) return;
          activeTouchIdRef.current = touch.identifier;
          updateFromClient(touch.clientX, touch.clientY);
        }}
        onTouchMove={(event) => {
          if (event.cancelable) event.preventDefault();
          event.stopPropagation();
          const touch = Array.from(event.touches).find(
            (t) => t.identifier === activeTouchIdRef.current,
          );
          if (!touch) return;
          updateFromClient(touch.clientX, touch.clientY);
        }}
        onTouchEnd={(event) => {
          event.stopPropagation();
          activeTouchIdRef.current = null;
          inputManager.setVirtualMovement(0, 0);
          setKnobOffset({ x: 0, y: 0 });
        }}
        onTouchCancel={(event) => {
          event.stopPropagation();
          activeTouchIdRef.current = null;
          inputManager.setVirtualMovement(0, 0);
          setKnobOffset({ x: 0, y: 0 });
        }}
      >
        <div
          className="infinite-touch-knob"
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      <div className="infinite-touch-actions">
        <button
          type="button"
          className="infinite-touch-pill"
          onClick={() => inputManager.triggerAction({ type: 'contextAction' })}
          aria-label="Interact with current dimension"
        >
          Pulse
        </button>

        {focusedObjectId ? (
          <button
            type="button"
            className="infinite-touch-pill"
            onClick={() => inputManager.triggerAction({ type: 'cancel' })}
            aria-label="Exit focus view"
          >
            Exit
          </button>
        ) : null}

        {historyLength > 1 ? (
          <button
            type="button"
            className="infinite-touch-pill"
            onClick={() => inputManager.triggerAction({ type: 'navigateBack' })}
            aria-label="Return to previous dimension"
          >
            Return
          </button>
        ) : null}
      </div>
    </div>
  );
}
