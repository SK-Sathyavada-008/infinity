import type { ComponentType, LazyExoticComponent } from 'react';
import * as THREE from 'three';
import { CELESTIAL_DESCRIPTOR } from './Celestial/celestialConfig';
import { CHRONOS_DESCRIPTOR } from './Chronos/chronosConfig';
import { DEEP_DESCRIPTOR } from './Deep/deepConfig';
import type { DimensionComponentProps, DimensionDescriptor, DimensionId } from './dimensionTypes';
import { EMBER_DESCRIPTOR } from './Ember/emberConfig';
import { ETERNITY_DESCRIPTOR } from './Eternity/eternityConfig';
import { FRACTAL_DESCRIPTOR } from './Fractal/fractalConfig';
import { HYPERBOLIC_DESCRIPTOR } from './Hyperbolic/hyperbolicConfig';
import { IMPOSSIBLE_DESCRIPTOR } from './Impossible/impossibleConfig';
import { KLEIN_DESCRIPTOR } from './Klein/kleinConfig';
import { LIQUID_DESCRIPTOR } from './Liquid/liquidConfig';
import { MONOLITH_DESCRIPTOR } from './Monolith/monolithConfig';
import { SINGULARITY_DESCRIPTOR } from './Singularity/singularityConfig';
import { VERDANT_DESCRIPTOR } from './Verdant/verdantConfig';
import { VOID_DESCRIPTOR } from './Void/voidConfig';
import { WORMHOLE_DESCRIPTOR } from './Wormhole/wormholeConfig';
import { WorldGraph } from './WorldGraph';

export type { DimensionDescriptor, DimensionId } from './dimensionTypes';

const echoLoader = () =>
  import('./Procedural/ProceduralWorld').then((mod) => ({
    default: mod.ProceduralWorld,
  }));

const VOID_NEXUS_DESCRIPTOR: DimensionDescriptor = {
  id: 'void-nexus',
  name: 'The Hollow Prism',
  dimensionType: 'echo',
  movementMode: 'void-drift',
  load: echoLoader,
  cameraProfile: {
    initialPosition: new THREE.Vector3(0, 0.2, 8.6),
    initialYaw: 0,
    initialPitch: 0,
    minOriginDistance: 2.2,
    maxOriginRadius: 15.0,
    maxPitch: 1.1,
    moveSpeed: 5.8,
    zoomStepSpeed: 2.9,
  },
  interactionConfig: {
    allowLookDrag: true,
    allowKeyboardMove: true,
    allowScrollZoom: true,
    allowFocusZoom: true,
    lookSensitivityScale: 1.0,
    zoomSensitivityScale: 1.0,
    buoyancyAmplitude: 0,
    buoyancyFrequency: 0,
    ambientDriftSpeed: 0,
  },
  lightingConfig: {
    background: '#060512',
    fogColor: '#0b0924',
    fogDensity: 0.032,
    ambientColor: '#9d7bff',
    ambientIntensity: 0.36,
    keyLightColor: '#a78bfa',
    keyLightIntensity: 30,
    rimLightColor: '#38bdf8',
    rimLightIntensity: 20,
  },
  audioConfig: {
    trackId: 'echo-hollow-prism',
    droneHz: 61.7,
    harmonicRatio: 1.5,
    filterCutoffHz: 420,
    volume: 0.45,
  },
  entryOffset: [0, 0.8, 12.2],
  connections: ['liquid', 'fractal-echo', 'void'],
  portalEdges: [
    {
      id: 'nexus-to-liquid',
      from: 'void-nexus',
      to: 'liquid',
      form: 'liquid',
      transitionType: 'dissolve',
      navigationKind: 'branching',
      position: [-3.4, 0.2, -1.6],
      rotation: [0, 0.35, 0],
      primaryColor: '#6ef3d6',
      secondaryColor: '#38bdf8',
    },
    {
      id: 'nexus-to-fractal-echo',
      from: 'void-nexus',
      to: 'fractal-echo',
      form: 'fracture',
      transitionType: 'morph',
      navigationKind: 'nested',
      position: [3.4, 0.3, -1.6],
      rotation: [0, -0.35, 0],
      primaryColor: '#f43f5e',
      secondaryColor: '#a855f7',
    },
    {
      id: 'nexus-to-void',
      from: 'void-nexus',
      to: 'void',
      form: 'blackhole',
      transitionType: 'fade',
      navigationKind: 'return',
      position: [0, -2.4, -2.2],
      primaryColor: '#7c6eff',
      secondaryColor: '#1e1b4b',
    },
  ],
  generationMetadata: {
    seed: 108,
    procedural: true,
    depthLevel: 2,
    paletteHint: ['#9d7bff', '#38bdf8'],
    motif: 'octahedral',
    tags: ['nested', 'echo', 'branching'],
  },
};

const DEEP_TRENCH_DESCRIPTOR: DimensionDescriptor = {
  id: 'deep-trench',
  name: 'The Sunken Choir',
  dimensionType: 'abyssal',
  movementMode: 'deep-buoyancy',
  load: echoLoader,
  cameraProfile: {
    initialPosition: new THREE.Vector3(0, -0.4, 9.0),
    initialYaw: 0,
    initialPitch: 0.05,
    minOriginDistance: 2.3,
    maxOriginRadius: 16.0,
    maxPitch: 1.0,
    moveSpeed: 3.4,
    zoomStepSpeed: 1.8,
  },
  interactionConfig: {
    allowLookDrag: true,
    allowKeyboardMove: true,
    allowScrollZoom: true,
    allowFocusZoom: true,
    lookSensitivityScale: 0.85,
    zoomSensitivityScale: 0.85,
    buoyancyAmplitude: 0.2,
    buoyancyFrequency: 0.45,
    ambientDriftSpeed: 0.16,
  },
  lightingConfig: {
    background: '#010810',
    fogColor: '#021220',
    fogDensity: 0.042,
    ambientColor: '#0ea5e9',
    ambientIntensity: 0.35,
    keyLightColor: '#10b981',
    keyLightIntensity: 28,
    rimLightColor: '#0ea5e9',
    rimLightIntensity: 22,
  },
  audioConfig: {
    trackId: 'abyss-sunken-choir',
    droneHz: 41.2,
    harmonicRatio: 1.25,
    filterCutoffHz: 190,
    volume: 0.5,
  },
  entryOffset: [0, 1.8, 12.6],
  connections: ['fractal-echo', 'deep', 'void'],
  portalEdges: [
    {
      id: 'trench-to-fractal-echo',
      from: 'deep-trench',
      to: 'fractal-echo',
      form: 'organic',
      transitionType: 'warp',
      navigationKind: 'vertical',
      position: [3.4, -0.2, -1.6],
      rotation: [0, -0.35, 0],
      primaryColor: '#10b981',
      secondaryColor: '#f43f5e',
    },
    {
      id: 'trench-to-deep',
      from: 'deep-trench',
      to: 'deep',
      form: 'sphere',
      transitionType: 'dissolve',
      navigationKind: 'return',
      position: [-3.4, 0.5, -1.6],
      rotation: [0, 0.35, 0],
      primaryColor: '#22f2e0',
      secondaryColor: '#0ea5e9',
    },
    {
      id: 'trench-to-void',
      from: 'deep-trench',
      to: 'void',
      form: 'blackhole',
      transitionType: 'fade',
      navigationKind: 'return',
      position: [0, 2.5, -2.4],
      primaryColor: '#38bdf8',
      secondaryColor: '#1e1b4b',
    },
  ],
  generationMetadata: {
    seed: 244,
    procedural: true,
    depthLevel: 3,
    paletteHint: ['#10b981', '#0ea5e9'],
    motif: 'ring-choir',
    tags: ['vertical', 'abyssal', 'trench'],
  },
};

const FRACTAL_ECHO_DESCRIPTOR: DimensionDescriptor = {
  id: 'fractal-echo',
  name: 'The Infinite Mirror',
  dimensionType: 'recursive',
  movementMode: 'fractal-recursive',
  load: echoLoader,
  cameraProfile: {
    initialPosition: new THREE.Vector3(0, 0, 8.4),
    initialYaw: 0,
    initialPitch: 0,
    minOriginDistance: 2.2,
    maxOriginRadius: 14.5,
    maxPitch: 0.9,
    moveSpeed: 4.8,
    zoomStepSpeed: 2.7,
  },
  interactionConfig: {
    allowLookDrag: true,
    allowKeyboardMove: true,
    allowScrollZoom: true,
    allowFocusZoom: false,
    lookSensitivityScale: 1.0,
    zoomSensitivityScale: 1.2,
    buoyancyAmplitude: 0,
    buoyancyFrequency: 0,
    ambientDriftSpeed: 0,
  },
  lightingConfig: {
    background: '#09020a',
    fogColor: '#120416',
    fogDensity: 0.036,
    ambientColor: '#f43f5e',
    ambientIntensity: 0.34,
    keyLightColor: '#f43f5e',
    keyLightIntensity: 32,
    rimLightColor: '#a855f7',
    rimLightIntensity: 24,
  },
  audioConfig: {
    trackId: 'recursive-mirror-pulse',
    droneHz: 92.5,
    harmonicRatio: 2.0,
    filterCutoffHz: 920,
    volume: 0.44,
  },
  entryOffset: [0, 0, 12.0],
  connections: ['void-nexus', 'fractal', 'void'],
  portalEdges: [
    {
      id: 'mirror-to-nexus',
      from: 'fractal-echo',
      to: 'void-nexus',
      form: 'gate',
      transitionType: 'expansion',
      navigationKind: 'branching',
      position: [-3.5, 0.3, -1.6],
      rotation: [0, 0.35, 0],
      primaryColor: '#a855f7',
      secondaryColor: '#38bdf8',
    },
    {
      id: 'mirror-to-fractal',
      from: 'fractal-echo',
      to: 'fractal',
      form: 'distorted',
      transitionType: 'zoom',
      navigationKind: 'recursive',
      position: [3.5, -0.3, -1.6],
      rotation: [0, -0.35, 0],
      primaryColor: '#f43f5e',
      secondaryColor: '#ff7a59',
    },
    {
      id: 'mirror-to-void',
      from: 'fractal-echo',
      to: 'void',
      form: 'fracture',
      transitionType: 'fade',
      navigationKind: 'return',
      position: [0, 2.4, -2.2],
      primaryColor: '#e879f9',
      secondaryColor: '#6366f1',
    },
  ],
  generationMetadata: {
    seed: 409,
    procedural: true,
    depthLevel: 4,
    paletteHint: ['#f43f5e', '#a855f7'],
    motif: 'prism-lattice',
    tags: ['recursive', 'mirror', 'nested'],
  },
};

export const worldGraph = new WorldGraph();

// Register the 15 unique authored dimensions + 3 procedural echo nodes
[
  VOID_DESCRIPTOR,
  IMPOSSIBLE_DESCRIPTOR,
  LIQUID_DESCRIPTOR,
  DEEP_DESCRIPTOR,
  FRACTAL_DESCRIPTOR,
  MONOLITH_DESCRIPTOR,
  CELESTIAL_DESCRIPTOR,
  EMBER_DESCRIPTOR,
  CHRONOS_DESCRIPTOR,
  VERDANT_DESCRIPTOR,
  WORMHOLE_DESCRIPTOR,
  SINGULARITY_DESCRIPTOR,
  HYPERBOLIC_DESCRIPTOR,
  KLEIN_DESCRIPTOR,
  ETERNITY_DESCRIPTOR,
  VOID_NEXUS_DESCRIPTOR,
  DEEP_TRENCH_DESCRIPTOR,
  FRACTAL_ECHO_DESCRIPTOR,
].forEach((node) => worldGraph.registerNode(node));

export function getLazyDimensionComponent(
  id: DimensionId,
): LazyExoticComponent<ComponentType<DimensionComponentProps>> {
  return worldGraph.getLazyComponent(id);
}
