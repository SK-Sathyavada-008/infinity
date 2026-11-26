import type * as THREE from 'three';

export interface PointerNdc {
  /** Normalized device X coordinate in [-1, 1] */
  x: number;
  /** Normalized device Y coordinate in [-1, 1] */
  y: number;
}

export interface SensitivityConfig {
  scroll: number;
  mouseLook: number;
  touchLook: number;
  touchSwipe: number;
  pinchZoom: number;
  keyboardMove: number;
}

export const DEFAULT_SENSITIVITY: SensitivityConfig = {
  scroll: 0.0022,
  mouseLook: 2.35,
  touchLook: 2.65,
  touchSwipe: 0.018,
  pinchZoom: 0.016,
  keyboardMove: 1.0,
};

export interface NavigationFrame {
  /** Normalized forward (+1) / backward (-1) movement from keyboard/swipe */
  moveForward: number;
  /** Normalized strafe right (+1) / left (-1) movement from keyboard */
  moveStrafe: number;
  /** Accumulated look rotation deltas (normalized viewport units) */
  lookDeltaX: number;
  lookDeltaY: number;
  /** Accumulated zoom/approach delta (positive = closer, negative = farther) */
  zoomDelta: number;
  /** Continuous normalized exploration progress [0, 1] */
  scrollProgress: number;
  /** Current pointer NDC coordinates [-1, 1] */
  pointer: PointerNdc;
  /** Whether the user is actively dragging to look around */
  isDragging: boolean;
}

export type InputActionEvent =
  | { type: 'click'; ndc: PointerNdc }
  | { type: 'doubleClick'; ndc: PointerNdc }
  | { type: 'contextAction' }
  | { type: 'navigateBack' }
  | { type: 'toggleAudio' }
  | { type: 'cancel' };

export interface InteractiveHitInfo {
  id: string;
  object: THREE.Object3D;
  point: THREE.Vector3;
  distance: number;
}

export interface InteractiveObjectConfig {
  id: string;
  /** Distance thresholds for normalized 0..1 proximity reactivity */
  proximityRange?: { near: number; far: number };
  /** Preferred camera focus distance on double-click / double-tap */
  focusDistance?: number;
  /** Whether double-clicking this object can initiate a dimension/portal entry */
  isPortal?: boolean;
  onHoverChange?: (hovered: boolean, hit: InteractiveHitInfo | null) => void;
  onClick?: (hit: InteractiveHitInfo) => void;
  onDoubleClick?: (hit: InteractiveHitInfo) => void;
  onSelectChange?: (selected: boolean) => void;
  onProximityChange?: (proximity: number, distance: number) => void;
  onContextAction?: () => void;
}
