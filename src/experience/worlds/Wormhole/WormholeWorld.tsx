import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore, type QualityTier } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { WORMHOLE_DESCRIPTOR } from './wormholeConfig';

const WORMHOLE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WORMHOLE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uDive;
  uniform float uSurge;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    float motion = 1.0 - uReducedMotion;
    float flow = vUv.x * 16.0 - uTime * 0.45 * motion - uDive * 4.0;
    float twist = vUv.y * 12.0 + sin(flow * 0.4) * 1.8;

    float gridLong = smoothstep(0.92, 0.99, abs(sin(flow * 3.14159)));
    float gridLat = smoothstep(0.9, 0.99, abs(sin(twist * 3.14159)));
    float plasma = pow(0.5 + 0.5 * sin(flow * 1.4 + sin(twist * 2.0)), 3.0);

    vec3 deepVoid = vec3(0.01, 0.015, 0.05);
    vec3 dopplerCyan = vec3(0.18, 0.72, 1.0);
    vec3 shiftViolet = vec3(0.68, 0.36, 0.98);

    vec3 col = deepVoid;
    col += mix(dopplerCyan, shiftViolet, 0.5 + 0.5 * sin(flow * 0.5)) * plasma * (0.45 + uSurge * 0.7);
    col += vec3(0.55, 0.85, 1.0) * max(gridLong, gridLat) * (0.42 + uSurge * 0.65);

    float distFade = smoothstep(26.0, 4.0, length(vWorldPos - cameraPosition));
    gl_FragColor = vec4(col * (0.35 + 0.65 * distFade), 1.0);
  }
`;

const STREAK_COUNT_BY_TIER: Record<QualityTier, number> = {
  low: 60,
  medium: 110,
  high: 160,
};

const _dummy = new THREE.Object3D();
const _curvePt = new THREE.Vector3();
const _curveTan = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

/**
 * DIMENSION 11: THE WORMHOLE
 * Continuous curved Einstein-Rosen spacetime tunnel with GLSL Doppler plasma walls,
 * rushing relativistic star-streaks, and scroll/W-driven infinite tunnel progression.
 */
export function WormholeWorld() {
  const { interactionRegistry, worldController } = useExperienceServices();
  const qualityTier = useExperienceStore((state) => state.qualityTier);
  const { lightingConfig } = WORMHOLE_DESCRIPTOR;

  const anchorRef = useRef<THREE.Mesh>(null);
  const streaksRef = useRef<THREE.InstancedMesh>(null);
  const surgeRef = useRef(0);
  const polarityRef = useRef(1);

  const streakCount = STREAK_COUNT_BY_TIER[qualityTier];

  const { curve, tunnelGeo, tunnelMat, streakGeo, streakOffsets } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 24;
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(
        new THREE.Vector3(
          Math.sin(a) * 10.5,
          Math.sin(a * 2.0) * 3.8,
          Math.cos(a) * 10.5 - 10.5,
        ),
      );
    }
    const c = new THREE.CatmullRomCurve3(pts, true);
    const tGeo = new THREE.TubeGeometry(c, 128, 4.6, 32, true);
    const tMat = new THREE.ShaderMaterial({
      vertexShader: WORMHOLE_VERTEX,
      fragmentShader: WORMHOLE_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uDive: { value: 0 },
        uSurge: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      side: THREE.BackSide,
    });

    const sGeo = new THREE.CylinderGeometry(0.015, 0.015, 1.35, 6);
    sGeo.rotateX(Math.PI * 0.5);

    let seed = 11101;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const offsets = Array.from({ length: streakCount }, () => ({
      u: rand(),
      radialAngle: rand() * Math.PI * 2,
      radius: 1.8 + rand() * 2.3,
      speed: 0.06 + rand() * 0.14,
    }));

    return { curve: c, tunnelGeo: tGeo, tunnelMat: tMat, streakGeo: sGeo, streakOffsets: offsets };
  }, [streakCount]);

  useEffect(() => {
    return () => {
      tunnelGeo.dispose();
      tunnelMat.dispose();
      streakGeo.dispose();
    };
  }, [streakGeo, tunnelGeo, tunnelMat]);

  const triggerHyperWarp = () => {
    polarityRef.current *= -1;
    surgeRef.current = 1.25;
    worldController.addRecursiveDiveImpulse(1.2 * polarityRef.current);
  };

  useInteractiveObject(
    anchorRef,
    {
      id: 'wormhole-throat-anchor',
      proximityRange: { near: 2.2, far: 11.0 },
      onClick: triggerHyperWarp,
      onContextAction: triggerHyperWarp,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    surgeRef.current = damp(surgeRef.current, 0, 2.2, clampedDelta);

    tunnelMat.uniforms.uTime.value = elapsed * polarityRef.current;
    tunnelMat.uniforms.uDive.value = worldController.recursiveZoomDepth;
    tunnelMat.uniforms.uSurge.value = surgeRef.current;
    tunnelMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (anchorRef.current && !reducedMotion) {
      anchorRef.current.rotation.y += clampedDelta * 0.55 * polarityRef.current;
      anchorRef.current.rotation.z -= clampedDelta * 0.35;
      anchorRef.current.scale.setScalar(1 + surgeRef.current * 0.25);
    }

    if (streaksRef.current) {
      const dive = worldController.recursiveZoomDepth * 0.18;
      for (let i = 0; i < streakCount; i++) {
        const s = streakOffsets[i];
        const t = reducedMotion
          ? s.u
          : (((s.u + elapsed * s.speed * polarityRef.current + dive) % 1) + 1) % 1;
        curve.getPointAt(t, _curvePt);
        curve.getTangentAt(t, _curveTan);

        const radialX = Math.cos(s.radialAngle) * s.radius;
        const radialY = Math.sin(s.radialAngle) * s.radius;
        _dummy.position.set(_curvePt.x + radialX, _curvePt.y + radialY, _curvePt.z);
        _dummy.quaternion.setFromUnitVectors(_upVec, _curveTan);
        _dummy.rotateX(Math.PI * 0.5);
        _dummy.scale.set(1, 1, 1 + surgeRef.current * 2.2);
        _dummy.updateMatrix();
        streaksRef.current.setMatrixAt(i, _dummy.matrix);
      }
      streaksRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 0, 1]}
        intensity={lightingConfig.keyLightIntensity}
        distance={36}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[0, 3, -6]}
        intensity={lightingConfig.rimLightIntensity}
        distance={34}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Curved Einstein-Rosen spacetime throat */}
      <mesh geometry={tunnelGeo} material={tunnelMat} frustumCulled={false} />

      {/* Relativistic star-streaks hurtling through the throat */}
      <instancedMesh ref={streaksRef} args={[streakGeo, undefined, streakCount]} frustumCulled={false}>
        <meshBasicMaterial color="#bae6fd" transparent opacity={0.85} blending={THREE.AdditiveBlending} />
      </instancedMesh>

      {/* Interactive wormhole horizon core */}
      <SpatialAudioSource soundKey="wormhole-throat" frequencyHz={130.81} position={[0, 0, -1.6]} volume={0.18} />
      <mesh ref={anchorRef} position={[0, 0, -1.6]}>
        <torusKnotGeometry args={[0.62, 0.16, 96, 20, 2, 3]} />
        <meshStandardMaterial
          color="#0f172a"
          emissive="#38bdf8"
          emissiveIntensity={0.95}
          roughness={0.15}
          metalness={0.95}
        />
      </mesh>

      {/* Branching destinations */}
      <Portal
        id="wormhole-to-singularity"
        destinationId="singularity"
        form="blackhole"
        transitionType="warp"
        position={[3.4, 0.3, -2.0]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#fb923c"
        secondaryColor="#38bdf8"
      />

      <Portal
        id="wormhole-to-hyperbolic"
        destinationId="hyperbolic"
        form="fracture"
        transitionType="morph"
        position={[-3.4, 0.4, -2.0]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#38bdf8"
        secondaryColor="#f472b6"
      />

      <Portal
        id="wormhole-to-klein"
        destinationId="klein"
        form="distorted"
        transitionType="dissolve"
        position={[0, 2.4, -2.6]}
        scale={0.76}
        primaryColor="#e879f9"
        secondaryColor="#22d3ee"
      />

      <Portal
        id="wormhole-to-eternity"
        destinationId="eternity"
        form="gate"
        transitionType="expansion"
        position={[0, -2.4, -2.6]}
        scale={0.76}
        primaryColor="#fef08a"
        secondaryColor="#34d399"
      />
    </>
  );
}

export default WormholeWorld;
