import type { DimensionId, NavigationKind } from '../../worlds/dimensionTypes';

export type PortalForm =
  | 'gate'
  | 'sphere'
  | 'fracture'
  | 'liquid'
  | 'blackhole'
  | 'distorted'
  | 'organic';

export type TransitionType =
  | 'zoom'
  | 'warp'
  | 'fade'
  | 'morph'
  | 'dissolve'
  | 'expansion';

export interface PortalProps {
  id: string;
  destinationId: DimensionId;
  form: PortalForm;
  transitionType?: TransitionType;
  navigationKind?: NavigationKind;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
  primaryColor?: string;
  secondaryColor?: string;
  animated?: boolean;
  proximityRange?: { near: number; far: number };
  focusDistance?: number;
  onEnter?: (destinationId: DimensionId) => void;
}
