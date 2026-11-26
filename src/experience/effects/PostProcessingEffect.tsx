import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { useExperienceStore } from '../../state/experienceStore';
import { damp } from '../../utils/math';
import { useExperienceServices } from '../core/ExperienceProvider';

interface DimensionPostStyle {
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
  vignette: number;
  chromatic: number;
  tint: [number, number, number];
}

const DEFAULT_STYLE: DimensionPostStyle = {
  bloomStrength: 0.42,
  bloomThreshold: 0.56,
  bloomRadius: 0.55,
  vignette: 0.36,
  chromatic: 0.0008,
  tint: [0.98, 0.99, 1.04],
};

const DIMENSION_STYLES: Record<string, DimensionPostStyle> = {
  void: {
    bloomStrength: 0.44,
    bloomThreshold: 0.55,
    bloomRadius: 0.62,
    vignette: 0.42,
    chromatic: 0.0005,
    tint: [0.96, 0.98, 1.06],
  },
  impossible: {
    bloomStrength: 0.24,
    bloomThreshold: 0.72,
    bloomRadius: 0.38,
    vignette: 0.26,
    chromatic: 0.0004,
    tint: [1.03, 1.01, 0.98],
  },
  liquid: {
    bloomStrength: 0.48,
    bloomThreshold: 0.5,
    bloomRadius: 0.68,
    vignette: 0.32,
    chromatic: 0.0022,
    tint: [0.96, 1.03, 1.04],
  },
  deep: {
    bloomStrength: 0.56,
    bloomThreshold: 0.46,
    bloomRadius: 0.74,
    vignette: 0.48,
    chromatic: 0.0011,
    tint: [0.9, 1.02, 1.08],
  },
  fractal: {
    bloomStrength: 0.6,
    bloomThreshold: 0.48,
    bloomRadius: 0.6,
    vignette: 0.38,
    chromatic: 0.0028,
    tint: [1.04, 0.96, 1.05],
  },
  monolith: {
    bloomStrength: 0.34,
    bloomThreshold: 0.62,
    bloomRadius: 0.52,
    vignette: 0.44,
    chromatic: 0.0006,
    tint: [1.06, 0.98, 0.9],
  },
  celestial: {
    bloomStrength: 0.52,
    bloomThreshold: 0.52,
    bloomRadius: 0.66,
    vignette: 0.3,
    chromatic: 0.001,
    tint: [1.05, 1.02, 0.96],
  },
  ember: {
    bloomStrength: 0.64,
    bloomThreshold: 0.44,
    bloomRadius: 0.72,
    vignette: 0.48,
    chromatic: 0.0016,
    tint: [1.08, 0.94, 0.88],
  },
  chronos: {
    bloomStrength: 0.46,
    bloomThreshold: 0.56,
    bloomRadius: 0.48,
    vignette: 0.34,
    chromatic: 0.0018,
    tint: [0.94, 1.02, 1.08],
  },
  verdant: {
    bloomStrength: 0.5,
    bloomThreshold: 0.48,
    bloomRadius: 0.68,
    vignette: 0.4,
    chromatic: 0.0009,
    tint: [0.93, 1.05, 0.98],
  },
  wormhole: {
    bloomStrength: 0.68,
    bloomThreshold: 0.42,
    bloomRadius: 0.72,
    vignette: 0.52,
    chromatic: 0.0038,
    tint: [0.94, 0.98, 1.1],
  },
  singularity: {
    bloomStrength: 0.72,
    bloomThreshold: 0.44,
    bloomRadius: 0.78,
    vignette: 0.54,
    chromatic: 0.0024,
    tint: [1.06, 0.97, 0.92],
  },
  hyperbolic: {
    bloomStrength: 0.55,
    bloomThreshold: 0.52,
    bloomRadius: 0.56,
    vignette: 0.38,
    chromatic: 0.002,
    tint: [0.96, 1.02, 1.08],
  },
  klein: {
    bloomStrength: 0.58,
    bloomThreshold: 0.48,
    bloomRadius: 0.64,
    vignette: 0.36,
    chromatic: 0.0025,
    tint: [1.03, 0.95, 1.08],
  },
  eternity: {
    bloomStrength: 0.62,
    bloomThreshold: 0.5,
    bloomRadius: 0.68,
    vignette: 0.42,
    chromatic: 0.0014,
    tint: [1.04, 1.03, 0.96],
  },
};

const finishingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.36 },
    uChromatic: { value: 0.0008 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uChromatic;
    uniform vec3 uTint;

    varying vec2 vUv;

    float dither(vec2 p) {
      return (fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.0045;
    }

    void main() {
      vec2 offset = (vUv - 0.5) * uChromatic;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      vec3 color = vec3(r, g, b) * uTint;

      float dist = distance(vUv, vec2(0.5));
      float vig = smoothstep(0.92, 0.25, dist);
      color *= mix(1.0 - uVignette, 1.0, vig);
      color += dither(gl_FragCoord.xy);

      gl_FragColor = vec4(max(color, 0.0), 1.0);
    }
  `,
};

/**
 * Selective dimension-aware post-processing pipeline (half-res UnrealBloom + unified
 * vignette/color-grade/chromatic finishing pass + OutputPass).
 * Mounted only on medium/high quality tiers; low-tier devices render directly in 1 pass.
 */
export function PostProcessingEffect() {
  const { gl, scene, camera, size } = useThree();
  const { transitionManager } = useExperienceServices();
  const postLevel = useExperienceStore((state) => state.qualityProfile.postProcessingLevel);

  const currentVignetteRef = useRef(0.36);
  const currentChromaticRef = useRef(0.0008);
  const currentBloomRef = useRef(0.42);
  const currentTintRef = useRef(new THREE.Vector3(1, 1, 1));

  const pipeline = useMemo(() => {
    const width = Math.max(size.width, 1);
    const height = Math.max(size.height, 1);
    const renderTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: postLevel === 'full' ? 2 : 0,
    });

    const composer = new EffectComposer(gl, renderTarget);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
      0.42,
      0.55,
      0.56,
    );
    const finishingPass = new ShaderPass(finishingShader);
    const outputPass = new OutputPass();

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(finishingPass);
    composer.addPass(outputPass);

    return { composer, renderTarget, renderPass, bloomPass, finishingPass, outputPass };
  }, [camera, gl, postLevel, scene]);

  useEffect(() => {
    const width = Math.max(size.width, 1);
    const height = Math.max(size.height, 1);
    const dpr = Math.min(gl.getPixelRatio(), 2);

    pipeline.composer.setPixelRatio(dpr);
    pipeline.composer.setSize(width, height);
    pipeline.bloomPass.resolution.set(Math.floor(width * 0.5), Math.floor(height * 0.5));
  }, [gl, pipeline, size.height, size.width]);

  useEffect(() => {
    return () => {
      pipeline.bloomPass.dispose();
      pipeline.finishingPass.dispose();
      pipeline.outputPass.dispose();
      pipeline.renderTarget.dispose();
      pipeline.composer.dispose();
    };
  }, [pipeline]);

  // Priority 1 replaces R3F's default render so the scene renders exactly once through EffectComposer
  useFrame((_state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const activeDimension = useExperienceStore.getState().activeDimension;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const style = DIMENSION_STYLES[activeDimension] ?? DEFAULT_STYLE;
    const visual = transitionManager.getVisualState();

    const bloomBoost = postLevel === 'full' ? 1.0 : 0.72;
    const targetBloom = style.bloomStrength * bloomBoost;
    const transitionChromatic =
      visual.active && !reducedMotion ? visual.effectIntensity * 0.0085 : 0;

    currentBloomRef.current = damp(currentBloomRef.current, targetBloom, 4.0, clampedDelta);
    currentVignetteRef.current = damp(currentVignetteRef.current, style.vignette, 3.5, clampedDelta);
    currentChromaticRef.current = damp(
      currentChromaticRef.current,
      style.chromatic + transitionChromatic,
      6.0,
      clampedDelta,
    );
    currentTintRef.current.x = damp(currentTintRef.current.x, style.tint[0], 3.5, clampedDelta);
    currentTintRef.current.y = damp(currentTintRef.current.y, style.tint[1], 3.5, clampedDelta);
    currentTintRef.current.z = damp(currentTintRef.current.z, style.tint[2], 3.5, clampedDelta);

    pipeline.bloomPass.strength = currentBloomRef.current;
    pipeline.bloomPass.threshold = style.bloomThreshold;
    pipeline.bloomPass.radius = style.bloomRadius;

    const uniforms = pipeline.finishingPass.uniforms;
    uniforms.uVignette.value = currentVignetteRef.current;
    uniforms.uChromatic.value = currentChromaticRef.current;
    (uniforms.uTint.value as THREE.Vector3).copy(currentTintRef.current);

    pipeline.composer.render();
  }, 1);

  return null;
}
