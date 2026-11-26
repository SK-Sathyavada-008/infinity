import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore, type QualityTier } from '../../../state/experienceStore';
import {
  dustFragmentShader,
  dustVertexShader,
  starFragmentShader,
  starVertexShader,
} from './voidShaders';

interface ParticleTierConfig {
  starCount: number;
  dustCount: number;
}

const TIER_CONFIG: Record<QualityTier, ParticleTierConfig> = {
  low: { starCount: 750, dustCount: 110 },
  medium: { starCount: 1400, dustCount: 220 },
  high: { starCount: 2200, dustCount: 360 },
};

function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

interface VoidParticlesProps {
  proximityRef: React.MutableRefObject<number>;
}

/**
 * Renders multi-depth procedural stars and subtle drifting void dust,
 * scaling particle density to the detected device quality tier.
 */
export function VoidParticles({ proximityRef }: VoidParticlesProps) {
  const qualityTier = useExperienceStore((state) => state.qualityTier);
  const gl = useThree((state) => state.gl);
  const starsRef = useRef<THREE.Points>(null);

  const { starCount, dustCount } = TIER_CONFIG[qualityTier];

  const { starGeometry, starMaterial } = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);

    const rand = createSeededRandom(4207);
    const palette = [
      new THREE.Color('#c8d8ff'),
      new THREE.Color('#8ea5ff'),
      new THREE.Color('#b69eff'),
      new THREE.Color('#e6ecff'),
    ];

    for (let i = 0; i < starCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);

      // Bias stars across near, mid, and deep shells for strong parallax depth
      const layerRoll = rand();
      const radius =
        layerRoll < 0.2
          ? 16 + rand() * 18
          : layerRoll < 0.65
            ? 34 + rand() * 32
            : 66 + rand() * 34;

      const offset = i * 3;
      positions[offset] = radius * Math.sin(phi) * Math.cos(theta);
      positions[offset + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[offset + 2] = radius * Math.cos(phi);

      sizes[i] = 0.55 + rand() * 1.45;
      phases[i] = rand() * Math.PI * 2;

      const chosen = palette[Math.floor(rand() * palette.length)];
      colors[offset] = chosen.r;
      colors[offset + 1] = chosen.g;
      colors[offset + 2] = chosen.b;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.ShaderMaterial({
      vertexShader: starVertexShader,
      fragmentShader: starFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { starGeometry: geometry, starMaterial: material };
  }, [gl, starCount]);

  const { dustGeometry, dustMaterial } = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(dustCount * 3);
    const sizes = new Float32Array(dustCount);
    const phases = new Float32Array(dustCount);
    const speeds = new Float32Array(dustCount);

    const rand = createSeededRandom(9137);

    for (let i = 0; i < dustCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const radius = 2.6 + Math.pow(rand(), 0.75) * 16.0;

      const offset = i * 3;
      positions[offset] = radius * Math.sin(phi) * Math.cos(theta);
      positions[offset + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[offset + 2] = radius * Math.cos(phi);

      sizes[i] = 0.45 + rand() * 1.25;
      phases[i] = rand() * Math.PI * 2;
      speeds[i] = 0.14 + rand() * 0.24;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));

    const material = new THREE.ShaderMaterial({
      vertexShader: dustVertexShader,
      fragmentShader: dustFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
        uReducedMotion: { value: 0 },
        uProximity: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return { dustGeometry: geometry, dustMaterial: material };
  }, [dustCount, gl]);

  useEffect(() => {
    return () => {
      starGeometry.dispose();
      starMaterial.dispose();
    };
  }, [starGeometry, starMaterial]);

  useEffect(() => {
    return () => {
      dustGeometry.dispose();
      dustMaterial.dispose();
    };
  }, [dustGeometry, dustMaterial]);

  useFrame((state, delta) => {
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;
    const clampedDelta = Math.min(delta, 0.1);
    const pixelRatio = Math.min(gl.getPixelRatio(), 2);

    starMaterial.uniforms.uTime.value = state.clock.elapsedTime;
    starMaterial.uniforms.uPixelRatio.value = pixelRatio;
    starMaterial.uniforms.uReducedMotion.value = reducedFlag;

    dustMaterial.uniforms.uTime.value = state.clock.elapsedTime;
    dustMaterial.uniforms.uPixelRatio.value = pixelRatio;
    dustMaterial.uniforms.uReducedMotion.value = reducedFlag;
    dustMaterial.uniforms.uProximity.value = proximityRef.current;

    if (!reducedMotion && starsRef.current) {
      starsRef.current.rotation.y += clampedDelta * 0.008;
      starsRef.current.rotation.x += clampedDelta * 0.003;
    }
  });

  return (
    <group>
      <points ref={starsRef} geometry={starGeometry} material={starMaterial} frustumCulled={false} />
      <points geometry={dustGeometry} material={dustMaterial} frustumCulled={false} />
    </group>
  );
}
