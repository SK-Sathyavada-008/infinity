import * as THREE from 'three';
import type { PortalForm, TransitionType } from '../components/Portal/portalTypes';
import type { DimensionId, NavigationKind } from '../worlds/dimensionTypes';
import { SeededRandom } from './prng';
import type {
  AbstractLandscapeData,
  FloatingClusterItem,
  FloatingIslandItem,
  GeometricStructureSpec,
  ParticleEnvironmentData,
  PolyhedronKind,
  PortalPlacementSpec,
  ProceduralColorPalette,
  RecursiveFractalSpec,
} from './types';

const POLYHEDRA: readonly PolyhedronKind[] = [
  'icosahedron',
  'octahedron',
  'dodecahedron',
  'torusKnot',
];

const PORTAL_FORMS: readonly PortalForm[] = [
  'gate',
  'sphere',
  'fracture',
  'liquid',
  'blackhole',
  'distorted',
  'organic',
];

const TRANSITION_TYPES: readonly TransitionType[] = [
  'zoom',
  'warp',
  'fade',
  'morph',
  'dissolve',
  'expansion',
];

/**
 * Generates a cohesive dark-universe palette with guaranteed readable contrast.
 */
export function generatePalette(seed: string | number, hint?: [string, string]): ProceduralColorPalette {
  if (hint) {
    const rng = new SeededRandom(seed).derive('palette-hint');
    const bgCol = new THREE.Color(hint[0]).multiplyScalar(0.06);
    const fogCol = new THREE.Color(hint[0]).multiplyScalar(0.1);
    return {
      background: `#${bgCol.getHexString()}`,
      fogColor: `#${fogCol.getHexString()}`,
      primary: hint[0],
      secondary: hint[1],
      accent: `#${new THREE.Color().setHSL(rng.range(0, 1), 0.75, 0.68).getHexString()}`,
    };
  }

  const rng = new SeededRandom(seed).derive('palette');
  const baseHue = rng.range(0, 1);
  const secondaryHue = (baseHue + rng.range(0.14, 0.36)) % 1;
  const accentHue = (baseHue + rng.range(0.45, 0.65)) % 1;

  const bg = new THREE.Color().setHSL(baseHue, 0.45, 0.03);
  const fog = new THREE.Color().setHSL(baseHue, 0.5, 0.055);
  const primary = new THREE.Color().setHSL(baseHue, 0.78, 0.62);
  const secondary = new THREE.Color().setHSL(secondaryHue, 0.75, 0.64);
  const accent = new THREE.Color().setHSL(accentHue, 0.85, 0.68);

  return {
    background: `#${bg.getHexString()}`,
    fogColor: `#${fog.getHexString()}`,
    primary: `#${primary.getHexString()}`,
    secondary: `#${secondary.getHexString()}`,
    accent: `#${accent.getHexString()}`,
  };
}

/**
 * 1. Reusable geometric centerpiece generator.
 */
export function generateGeometricStructure(
  seed: string | number,
  options?: { maxRings?: number },
): GeometricStructureSpec {
  const rng = new SeededRandom(seed).derive('structure');
  const maxRings = options?.maxRings ?? 3;
  const ringCount = rng.int(1, maxRings);
  const ringRadii: number[] = [];
  const ringTilts: [number, number, number][] = [];

  for (let i = 0; i < ringCount; i++) {
    ringRadii.push(1.45 + i * rng.range(0.32, 0.48));
    ringTilts.push([
      rng.range(-Math.PI * 0.45, Math.PI * 0.45),
      rng.range(-Math.PI * 0.45, Math.PI * 0.45),
      rng.range(-0.3, 0.3),
    ]);
  }

  return {
    coreShape: rng.pick(POLYHEDRA),
    coreRadius: rng.range(0.85, 1.25),
    ringCount,
    ringRadii,
    ringTilts,
    wireframeScale: rng.range(1.22, 1.42),
  };
}

/**
 * 2. Reusable floating island terraces generator (non-overlapping golden-angle layout).
 */
export function generateFloatingIslands(
  seed: string | number,
  options?: { count?: number; minRadius?: number; maxRadius?: number },
): FloatingIslandItem[] {
  const rng = new SeededRandom(seed).derive('islands');
  const count = options?.count ?? rng.int(6, 10);
  const minR = options?.minRadius ?? 4.8;
  const maxR = options?.maxRadius ?? 11.5;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  const islands: FloatingIslandItem[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const radial = minR + Math.sqrt(t) * (maxR - minR);
    const angle = i * goldenAngle + rng.range(-0.18, 0.18);
    const y = rng.range(-3.2, 2.2);

    islands.push({
      position: [Math.cos(angle) * radial, y, Math.sin(angle) * radial - 1.5],
      rotation: [rng.range(-0.08, 0.08), rng.range(0, Math.PI * 2), rng.range(-0.08, 0.08)],
      radius: rng.range(0.65, 1.55),
      height: rng.range(0.28, 0.72),
      hasSpire: rng.chance(0.55),
      spireHeight: rng.range(0.6, 1.4),
    });
  }

  return islands;
}

/**
 * 3. Reusable stratified particle field generator.
 */
export function generateParticleEnvironment(
  seed: string | number,
  options: { count: number; minRadius: number; maxRadius: number; palette: [string, string] },
): ParticleEnvironmentData {
  const rng = new SeededRandom(seed).derive('particles');
  const { count, minRadius, maxRadius, palette } = options;

  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const c1 = new THREE.Color(palette[0]);
  const c2 = new THREE.Color(palette[1]);
  const cMix = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const [x, y, z] = rng.spherePoint(minRadius, maxRadius);
    const offset = i * 3;
    positions[offset] = x;
    positions[offset + 1] = y;
    positions[offset + 2] = z;

    sizes[i] = rng.range(0.5, 1.65);
    phases[i] = rng.range(0, Math.PI * 2);

    cMix.copy(c1).lerp(c2, rng.next());
    colors[offset] = cMix.r;
    colors[offset + 1] = cMix.g;
    colors[offset + 2] = cMix.b;
  }

  return { count, positions, sizes, phases, colors };
}

/**
 * 4. Reusable abstract undulating landscape heightfield generator.
 */
export function generateAbstractLandscape(
  seed: string | number,
  options?: { width?: number; depth?: number; segments?: number; amplitude?: number; yOffset?: number },
): AbstractLandscapeData {
  const rng = new SeededRandom(seed).derive('landscape');
  const width = options?.width ?? 34;
  const depth = options?.depth ?? 34;
  const segments = options?.segments ?? 42;
  const amplitude = options?.amplitude ?? rng.range(0.8, 1.65);
  const yOffset = options?.yOffset ?? -3.6;

  const freqA = rng.range(0.22, 0.38);
  const freqB = rng.range(0.35, 0.58);
  const phaseA = rng.range(0, Math.PI * 2);
  const phaseB = rng.range(0, Math.PI * 2);

  const stride = segments + 1;
  const heights = new Float32Array(stride * stride);

  for (let iz = 0; iz < stride; iz++) {
    const nz = (iz / segments - 0.5) * depth;
    for (let ix = 0; ix < stride; ix++) {
      const nx = (ix / segments - 0.5) * width;
      const dist = Math.hypot(nx, nz);
      const ridge =
        Math.sin(nx * freqA + phaseA) * Math.cos(nz * freqA - phaseB) * 0.65 +
        Math.sin((nx + nz) * freqB + phaseB) * 0.35;
      // Gently depress center beneath the artifact/portals and taper outer edges
      const centerBasin = THREE.MathUtils.smoothstep(dist, 2.0, 7.5);
      const edgeFade = 1.0 - THREE.MathUtils.smoothstep(dist, 12.0, 17.5);
      heights[iz * stride + ix] = ridge * amplitude * centerBasin * edgeFade;
    }
  }

  return { width, depth, segments, amplitude, yOffset, heights };
}

/**
 * 5. Reusable recursive fractal tier specification generator.
 */
export function generateRecursiveFractalStructure(
  seed: string | number,
  options?: { tierCount?: number },
): RecursiveFractalSpec {
  const rng = new SeededRandom(seed).derive('fractal');
  return {
    tierCount: options?.tierCount ?? rng.int(4, 6),
    baseScale: rng.range(0.55, 0.75),
    scaleRatio: rng.range(1.42, 1.65),
    twistPerTier: rng.range(0.24, 0.52),
    shape: rng.pick(['octahedron', 'icosahedron', 'dodecahedron']),
  };
}

/**
 * 6. Reusable floating object cluster generator.
 */
export function generateFloatingClusters(
  seed: string | number,
  options?: { count?: number; minOrbit?: number; maxOrbit?: number },
): FloatingClusterItem[] {
  const rng = new SeededRandom(seed).derive('cluster');
  const count = options?.count ?? rng.int(14, 24);
  const minOrbit = options?.minOrbit ?? 2.6;
  const maxOrbit = options?.maxOrbit ?? 6.8;

  const items: FloatingClusterItem[] = [];
  for (let i = 0; i < count; i++) {
    const orbitRadius = rng.range(minOrbit, maxOrbit);
    const angle = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
    const y = rng.range(-2.2, 2.2);

    items.push({
      position: [Math.cos(angle) * orbitRadius, y, Math.sin(angle) * orbitRadius - 1.2],
      rotation: [rng.range(0, Math.PI), rng.range(0, Math.PI), rng.range(0, Math.PI)],
      scale: rng.range(0.14, 0.36),
      orbitRadius,
      orbitSpeed: rng.range(0.06, 0.22) * (rng.chance(0.5) ? 1 : -1),
      phase: angle,
    });
  }

  return items;
}

/**
 * 7. Reusable non-overlapping portal arrangement generator.
 */
export function generatePortalArrangements(
  seed: string | number,
  sourceId: DimensionId,
  destinations: Array<{ to: DimensionId; navigationKind: NavigationKind; preferredForm?: PortalForm }>,
  palette: ProceduralColorPalette,
  options?: { ringRadius?: number },
): PortalPlacementSpec[] {
  const rng = new SeededRandom(seed).derive('portals');
  const ringRadius = options?.ringRadius ?? 4.0;
  const count = Math.max(destinations.length, 1);

  return destinations.map((dest, index) => {
    const arcSpan = Math.PI * 1.15;
    const angle =
      count === 1
        ? 0
        : -arcSpan * 0.5 + (index / (count - 1)) * arcSpan + rng.range(-0.08, 0.08);
    const x = Math.sin(angle) * ringRadius;
    const z = -Math.cos(angle) * (ringRadius * 0.45) - 1.2;
    const y = ((index % 2 === 0 ? 1 : -1) * 0.45) + rng.range(-0.25, 0.25);

    return {
      id: `${sourceId}-to-${dest.to}`,
      destinationId: dest.to,
      form: dest.preferredForm ?? rng.pick(PORTAL_FORMS),
      transitionType: rng.pick(TRANSITION_TYPES),
      navigationKind: dest.navigationKind,
      position: [x, y, z],
      rotation: [0, -angle * 0.65, 0],
      scale: rng.range(0.76, 0.9),
      primaryColor: index % 2 === 0 ? palette.primary : palette.accent,
      secondaryColor: palette.secondary,
    };
  });
}
