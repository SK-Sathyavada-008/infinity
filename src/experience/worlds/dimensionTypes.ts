import type { ComponentType } from 'react';
import type { PortalForm, TransitionType } from '../components/Portal/portalTypes';
import type { WorldNavigationProfile } from '../core/WorldController';

export type CoreDimensionId =
  | 'void'
  | 'impossible'
  | 'liquid'
  | 'deep'
  | 'fractal'
  | 'monolith'
  | 'celestial'
  | 'ember'
  | 'chronos'
  | 'verdant'
  | 'wormhole'
  | 'singularity'
  | 'hyperbolic'
  | 'klein'
  | 'eternity'
  | 'void-nexus'
  | 'deep-trench'
  | 'fractal-echo';

export type DimensionId = CoreDimensionId | (string & {});

export type DimensionType =
  | 'void'
  | 'architectural'
  | 'fluid'
  | 'abyssal'
  | 'recursive'
  | 'echo';

export type MovementMode =
  | 'void-drift'
  | 'impossible-float'
  | 'liquid-glide'
  | 'deep-buoyancy'
  | 'fractal-recursive';

export type NavigationKind =
  | 'vertical'
  | 'nested'
  | 'branching'
  | 'return'
  | 'recursive';

export type InputMode = 'pointer' | 'touch' | 'keyboard';

export interface DimensionInteractionConfig {
  allowLookDrag: boolean;
  allowKeyboardMove: boolean;
  allowScrollZoom: boolean;
  allowFocusZoom: boolean;
  lookSensitivityScale: number;
  zoomSensitivityScale: number;
  buoyancyAmplitude: number;
  buoyancyFrequency: number;
  ambientDriftSpeed: number;
}

export interface DimensionLightingConfig {
  background: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  keyLightColor: string;
  keyLightIntensity: number;
  rimLightColor: string;
  rimLightIntensity: number;
}

export interface DimensionAudioConfig {
  trackId: string;
  droneHz: number;
  harmonicRatio: number;
  filterCutoffHz: number;
  volume: number;
}

export interface PortalEdge {
  id: string;
  from: DimensionId;
  to: DimensionId;
  form: PortalForm;
  transitionType: TransitionType;
  navigationKind: NavigationKind;
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  primaryColor: string;
  secondaryColor: string;
  bidirectional?: boolean;
}

export interface GenerationMetadata {
  seed: number;
  procedural?: boolean;
  depthLevel: number;
  paletteHint?: [string, string];
  motif?: 'octahedral' | 'ring-choir' | 'prism-lattice';
  tags?: string[];
}

export interface DimensionComponentProps {
  dimensionId?: DimensionId;
}

export interface DimensionDescriptor {
  id: DimensionId;
  name: string;
  dimensionType: DimensionType;
  movementMode: MovementMode;
  load: () => Promise<{ default: ComponentType<DimensionComponentProps> }>;
  cameraProfile: Partial<WorldNavigationProfile>;
  interactionConfig: DimensionInteractionConfig;
  lightingConfig: DimensionLightingConfig;
  audioConfig: DimensionAudioConfig;
  entryOffset: [number, number, number];
  connections: DimensionId[];
  portalEdges?: PortalEdge[];
  generationMetadata?: GenerationMetadata;
}

export interface WorldHistoryEntry {
  dimensionId: DimensionId;
  enteredFrom: DimensionId | null;
  viaPortalId: string | null;
  navigationKind: NavigationKind;
  transitionType: TransitionType;
  timestamp: number;
}

export interface PreservedWorldSnapshot {
  position: [number, number, number];
  yaw: number;
  pitch: number;
  scrollProgress: number;
  recursiveZoomDepth: number;
  savedAt: number;
}
