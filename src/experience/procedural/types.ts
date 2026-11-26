import type { PortalForm, TransitionType } from '../components/Portal/portalTypes';
import type { DimensionId, MovementMode, NavigationKind } from '../worlds/dimensionTypes';

export type PolyhedronKind = 'icosahedron' | 'octahedron' | 'dodecahedron' | 'torusKnot';

export interface ProceduralColorPalette {
  background: string;
  fogColor: string;
  primary: string;
  secondary: string;
  accent: string;
}

export interface GeometricStructureSpec {
  coreShape: PolyhedronKind;
  coreRadius: number;
  ringCount: number;
  ringRadii: number[];
  ringTilts: [number, number, number][];
  wireframeScale: number;
}

export interface FloatingIslandItem {
  position: [number, number, number];
  rotation: [number, number, number];
  radius: number;
  height: number;
  hasSpire: boolean;
  spireHeight: number;
}

export interface ParticleEnvironmentData {
  count: number;
  positions: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
  colors: Float32Array;
}

export interface AbstractLandscapeData {
  width: number;
  depth: number;
  segments: number;
  amplitude: number;
  yOffset: number;
  heights: Float32Array;
}

export interface RecursiveFractalSpec {
  tierCount: number;
  baseScale: number;
  scaleRatio: number;
  twistPerTier: number;
  shape: PolyhedronKind;
}

export interface FloatingClusterItem {
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  orbitRadius: number;
  orbitSpeed: number;
  phase: number;
}

export interface PortalPlacementSpec {
  id: string;
  destinationId: DimensionId;
  form: PortalForm;
  transitionType: TransitionType;
  navigationKind: NavigationKind;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  primaryColor: string;
  secondaryColor: string;
}

export interface ProceduralWorldBlueprint {
  seed: number;
  palette: ProceduralColorPalette;
  movementMode: MovementMode;
  fogDensity: number;
  structure: GeometricStructureSpec;
  islands: FloatingIslandItem[];
  landscape: AbstractLandscapeData | null;
  fractal: RecursiveFractalSpec;
  cluster: FloatingClusterItem[];
}
