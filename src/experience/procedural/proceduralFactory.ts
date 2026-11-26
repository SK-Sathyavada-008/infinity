import * as THREE from 'three';
import { useExperienceStore } from '../../state/experienceStore';
import type { PortalForm, TransitionType } from '../components/Portal/portalTypes';
import type {
  DimensionDescriptor,
  DimensionId,
  MovementMode,
  PortalEdge,
} from '../worlds/dimensionTypes';
import { worldGraph } from '../worlds/worldRegistry';
import {
  generateAbstractLandscape,
  generateFloatingClusters,
  generateFloatingIslands,
  generateGeometricStructure,
  generatePalette,
  generateRecursiveFractalStructure,
} from './generators';
import { hashSeed, SeededRandom } from './prng';
import { ProceduralWorldCache } from './ResourcePool';
import type { ProceduralWorldBlueprint } from './types';

const MOVEMENT_MODES: readonly MovementMode[] = [
  'void-drift',
  'impossible-float',
  'liquid-glide',
  'deep-buoyancy',
  'fractal-recursive',
];

const FRONTIER_FORMS: readonly PortalForm[] = [
  'gate',
  'sphere',
  'fracture',
  'liquid',
  'distorted',
  'organic',
];

const FRONTIER_TRANSITIONS: readonly TransitionType[] = [
  'warp',
  'morph',
  'dissolve',
  'expansion',
  'zoom',
];

const AUTHORED_ANCHORS: readonly DimensionId[] = [
  'void',
  'impossible',
  'liquid',
  'deep',
  'fractal',
  'monolith',
  'celestial',
  'ember',
  'chronos',
  'verdant',
  'wormhole',
  'singularity',
  'hyperbolic',
  'klein',
  'eternity',
];

const proceduralCache = new ProceduralWorldCache(6);

/**
 * Generates a deterministic, visually coherent world blueprint from a seed.
 * Identical inputs always yield identical structure, islands, landscape, fractal, and cluster data.
 */
export function buildProceduralBlueprint(
  seed: string | number,
  options?: {
    paletteHint?: [string, string];
    movementMode?: MovementMode;
    includeLandscape?: boolean;
  },
): ProceduralWorldBlueprint {
  const numericSeed = hashSeed(seed);
  const rng = new SeededRandom(numericSeed);
  const palette = generatePalette(numericSeed, options?.paletteHint);
  const movementMode = options?.movementMode ?? rng.pick(MOVEMENT_MODES);
  const includeLandscape = options?.includeLandscape ?? rng.chance(0.7);

  return {
    seed: numericSeed,
    palette,
    movementMode,
    fogDensity: rng.range(0.026, 0.04),
    structure: generateGeometricStructure(numericSeed),
    islands: generateFloatingIslands(numericSeed, { count: rng.int(6, 10) }),
    landscape: includeLandscape ? generateAbstractLandscape(numericSeed) : null,
    fractal: generateRecursiveFractalStructure(numericSeed),
    cluster: generateFloatingClusters(numericSeed, { count: rng.int(14, 22) }),
  };
}

/**
 * Prunes oldest procedural world descriptors from WorldGraph beyond the bounded LRU limit,
 * keeping active, transitioning, and immediate return dimensions safe.
 */
export function pruneProceduralCache(): DimensionId[] {
  const state = useExperienceStore.getState();
  const protectedIds = new Set<DimensionId>([
    state.activeDimension,
    ...AUTHORED_ANCHORS,
  ]);
  if (state.outgoingDimension) protectedIds.add(state.outgoingDimension);
  if (state.incomingDimension) protectedIds.add(state.incomingDimension);
  if (state.previousDimension) protectedIds.add(state.previousDimension);

  const evicted = proceduralCache.collectEvictions(protectedIds);
  for (const id of evicted) {
    worldGraph.unregisterNode(id);
  }
  return evicted;
}

export function getProceduralCacheIds(): DimensionId[] {
  return proceduralCache.getCachedIds();
}

/**
 * Deterministically registers and links the next frontier procedural world when a user
 * explores toward the boundary of a procedural dimension. Idempotent per (sourceId, sector).
 */
export function ensureProceduralFrontierWorld(
  sourceId: DimensionId,
  sectorIndex: number,
  approachDirection: [number, number, number],
): { nodeId: DimensionId; edge: PortalEdge } | null {
  const sourceNode = worldGraph.getNode(sourceId);
  if (!sourceNode) return null;

  const parentSeed = sourceNode.generationMetadata?.seed ?? hashSeed(sourceId);
  const childSeed = hashSeed(`${parentSeed}:frontier:${sectorIndex}`);
  const childId: DimensionId = `proc-${childSeed}`;
  const edgeId = `${sourceId}--frontier-${sectorIndex}`;

  const existingEdge = worldGraph.getOutgoingEdges(sourceId).find((e) => e.id === edgeId);
  if (existingEdge && worldGraph.hasNode(childId)) {
    proceduralCache.touch(childId);
    return { nodeId: childId, edge: existingEdge };
  }

  const rng = new SeededRandom(childSeed);
  const parentPalette = sourceNode.generationMetadata?.paletteHint;
  const palette = generatePalette(childSeed, parentPalette ? [parentPalette[1], generatePalette(childSeed).secondary] : undefined);
  const authoredReturn = rng.pick(AUTHORED_ANCHORS);
  const nextDepth = (sourceNode.generationMetadata?.depthLevel ?? 1) + 1;
  const mode = rng.pick(MOVEMENT_MODES);

  if (!worldGraph.hasNode(childId)) {
    const descriptor: DimensionDescriptor = {
      id: childId,
      name: `Horizon ${childSeed.toString(16).slice(0, 4).toUpperCase()}`,
      dimensionType: 'echo',
      movementMode: mode,
      load: () =>
        import('../worlds/Procedural/ProceduralWorld').then((mod) => ({
          default: mod.ProceduralWorld,
        })),
      cameraProfile: {
        initialPosition: new THREE.Vector3(0, 0.2, 8.8),
        initialYaw: 0,
        initialPitch: 0,
        minOriginDistance: 2.3,
        maxOriginRadius: 16.5,
        maxPitch: 1.1,
        moveSpeed: mode === 'deep-buoyancy' ? 3.8 : 5.6,
        zoomStepSpeed: 2.7,
      },
      interactionConfig: {
        allowLookDrag: true,
        allowKeyboardMove: true,
        allowScrollZoom: true,
        allowFocusZoom: mode !== 'fractal-recursive',
        lookSensitivityScale: 1.0,
        zoomSensitivityScale: 1.0,
        buoyancyAmplitude: mode === 'deep-buoyancy' ? 0.16 : 0,
        buoyancyFrequency: mode === 'deep-buoyancy' ? 0.45 : 0,
        ambientDriftSpeed: mode === 'deep-buoyancy' ? 0.15 : 0,
      },
      lightingConfig: {
        background: palette.background,
        fogColor: palette.fogColor,
        fogDensity: 0.032,
        ambientColor: palette.primary,
        ambientIntensity: 0.36,
        keyLightColor: palette.primary,
        keyLightIntensity: 30,
        rimLightColor: palette.secondary,
        rimLightIntensity: 20,
      },
      audioConfig: {
        trackId: `procedural-${childSeed}`,
        droneHz: rng.range(44, 88),
        harmonicRatio: rng.pick([1.25, 1.333, 1.5, 1.618]),
        filterCutoffHz: rng.range(240, 720),
        volume: 0.46,
      },
      entryOffset: [0, 0.8, 12.6],
      connections: [sourceId, authoredReturn],
      portalEdges: [
        {
          id: `${childId}-back-${sourceId}`,
          from: childId,
          to: sourceId,
          form: 'sphere',
          transitionType: 'fade',
          navigationKind: 'return',
          position: [-3.4, 0.3, -1.5],
          rotation: [0, 0.34, 0],
          scale: 0.8,
          primaryColor: palette.secondary,
          secondaryColor: palette.primary,
        },
        {
          id: `${childId}-to-authored-${authoredReturn}`,
          from: childId,
          to: authoredReturn,
          form: rng.pick(FRONTIER_FORMS),
          transitionType: rng.pick(FRONTIER_TRANSITIONS),
          navigationKind: 'branching',
          position: [3.4, -0.2, -1.5],
          rotation: [0, -0.34, 0],
          scale: 0.84,
          primaryColor: palette.accent,
          secondaryColor: palette.primary,
        },
      ],
      generationMetadata: {
        seed: childSeed,
        procedural: true,
        depthLevel: nextDepth,
        paletteHint: [palette.primary, palette.secondary],
        motif: rng.pick(['octahedral', 'ring-choir', 'prism-lattice']),
        tags: ['procedural', 'frontier'],
      },
    };

    worldGraph.registerNode(descriptor);
  }

  // Place the frontier portal smoothly ahead of the user's boundary approach direction
  const dir = new THREE.Vector3(...approachDirection);
  if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
  dir.normalize();
  const portalPos: [number, number, number] = [
    dir.x * 13.6,
    THREE.MathUtils.clamp(dir.y * 8.0, -2.5, 2.5),
    dir.z * 13.6,
  ];
  const yawToCenter = Math.atan2(-portalPos[0], -portalPos[2]);

  const edge: PortalEdge = {
    id: edgeId,
    from: sourceId,
    to: childId,
    form: rng.pick(FRONTIER_FORMS),
    transitionType: rng.pick(FRONTIER_TRANSITIONS),
    navigationKind: 'vertical',
    position: portalPos,
    rotation: [0, yawToCenter, 0],
    scale: 0.86,
    primaryColor: palette.primary,
    secondaryColor: palette.accent,
  };

  worldGraph.addEdge(edge);
  proceduralCache.touch(childId);
  pruneProceduralCache();

  return { nodeId: childId, edge };
}
