import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { ETERNITY_DESCRIPTOR } from './eternityConfig';

const LOOM_MIRROR_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LOOM_MIRROR_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uDive;
  uniform float uIgnition;
  uniform float uReducedMotion;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float angle = atan(p.y, p.x);
    float t = uTime * (1.0 - uReducedMotion) + uDive * 1.5;

    float rings = smoothstep(0.88, 0.98, abs(sin(r * 28.0 - t * 1.4)));
    float spokes = smoothstep(0.94, 0.99, abs(sin(angle * 12.0 + t * 0.25)));
    float grid = max(rings, spokes);

    vec3 gold = vec3(1.0, 0.92, 0.55);
    vec3 emerald = vec3(0.2, 0.85, 0.62);
    vec3 col = mix(emerald, gold, 0.5 + 0.5 * sin(r * 8.0 - t)) * grid * (0.65 + uIgnition * 1.1);

    float fade = smoothstep(1.0, 0.12, r);
    gl_FragColor = vec4(col, fade * 0.85);
  }
`;

const SHELL_COUNT = 5;

/**
 * DIMENSION 15: THE ETERNITY LOOM
 * Nested counter-rotating Dyson megastructure shells around a white-gold star core,
 * framed between infinite harmonic ceiling & floor reflection mirrors.
 */
export function EternityWorld() {
  const { interactionRegistry, worldController } = useExperienceServices();
  const { lightingConfig } = ETERNITY_DESCRIPTOR;

  const starCoreRef = useRef<THREE.Mesh>(null);
  const shellsGroupRef = useRef<THREE.Group>(null);
  const starLightRef = useRef<THREE.PointLight>(null);
  const ignitionRef = useRef(0);

  const { mirrorGeo, mirrorMat, shellGeos, shellEdgeGeos, conduitGeo } = useMemo(() => {
    const mGeo = new THREE.PlaneGeometry(34, 34);
    const mMat = new THREE.ShaderMaterial({
      vertexShader: LOOM_MIRROR_VERTEX,
      fragmentShader: LOOM_MIRROR_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uDive: { value: 0 },
        uIgnition: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const sGeos = Array.from({ length: SHELL_COUNT }, (_, i) => {
      const r = 1.25 + i * 0.45;
      return new THREE.IcosahedronGeometry(r, i % 2);
    });
    const eGeos = sGeos.map((g) => new THREE.EdgesGeometry(g));
    const cGeo = new THREE.TorusGeometry(2.6, 0.025, 12, 96);

    return {
      mirrorGeo: mGeo,
      mirrorMat: mMat,
      shellGeos: sGeos,
      shellEdgeGeos: eGeos,
      conduitGeo: cGeo,
    };
  }, []);

  useEffect(() => {
    return () => {
      mirrorGeo.dispose();
      mirrorMat.dispose();
      shellGeos.forEach((g) => g.dispose());
      shellEdgeGeos.forEach((g) => g.dispose());
      conduitGeo.dispose();
    };
  }, [conduitGeo, mirrorGeo, mirrorMat, shellEdgeGeos, shellGeos]);

  const triggerIgnition = () => {
    ignitionRef.current = 1.3;
    worldController.addRecursiveDiveImpulse(0.95);
  };

  useInteractiveObject(
    starCoreRef,
    {
      id: 'eternity-dyson-star',
      proximityRange: { near: 2.8, far: 13.0 },
      onClick: triggerIgnition,
      onContextAction: triggerIgnition,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    ignitionRef.current = damp(ignitionRef.current, 0, 2.0, clampedDelta);

    mirrorMat.uniforms.uTime.value = elapsed;
    mirrorMat.uniforms.uDive.value = worldController.recursiveZoomDepth;
    mirrorMat.uniforms.uIgnition.value = ignitionRef.current;
    mirrorMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (shellsGroupRef.current && !reducedMotion) {
      const diveMod = worldController.recursiveZoomDepth * 0.4;
      shellsGroupRef.current.children.forEach((shell, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        shell.rotation.y += clampedDelta * (0.09 + idx * 0.03) * dir * (1 + ignitionRef.current);
        shell.rotation.x += clampedDelta * 0.05 * dir;
        const breathe = 1 + Math.sin(elapsed * 0.9 + idx * 0.8 + diveMod) * 0.03 + ignitionRef.current * 0.12;
        shell.scale.setScalar(breathe);
      });
    }

    if (starCoreRef.current && !reducedMotion) {
      starCoreRef.current.scale.setScalar(1 + Math.sin(elapsed * 2.2) * 0.06 + ignitionRef.current * 0.25);
    }

    if (starLightRef.current) {
      starLightRef.current.intensity = lightingConfig.keyLightIntensity + ignitionRef.current * 45;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        ref={starLightRef}
        position={[0, 0, -1.2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={42}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-5, 3, 2]}
        intensity={lightingConfig.rimLightIntensity}
        distance={32}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Infinite harmonic ceiling & floor mirror looms */}
      <mesh position={[0, -4.6, -1.5]} rotation={[-Math.PI * 0.5, 0, 0]} geometry={mirrorGeo} material={mirrorMat} />
      <mesh position={[0, 4.6, -1.5]} rotation={[Math.PI * 0.5, 0, 0]} geometry={mirrorGeo} material={mirrorMat} />

      {/* Central white-gold Dyson star */}
      <SpatialAudioSource soundKey="eternity-dyson" frequencyHz={130.81} position={[0, 0, -1.2]} volume={0.18} />
      <mesh ref={starCoreRef} position={[0, 0, -1.2]}>
        <icosahedronGeometry args={[0.58, 2]} />
        <meshStandardMaterial
          color="#fef9c3"
          emissive="#fef08a"
          emissiveIntensity={1.6}
          roughness={0.15}
          metalness={0.5}
        />
      </mesh>

      {/* Nested Dyson geodesic shells */}
      <group ref={shellsGroupRef} position={[0, 0, -1.2]}>
        {shellEdgeGeos.map((eGeo, idx) => (
          <group key={idx}>
            <lineSegments geometry={eGeo}>
              <lineBasicMaterial
                color={idx % 2 === 0 ? '#fef08a' : '#34d399'}
                transparent
                opacity={0.62 - idx * 0.06}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </lineSegments>
            {idx === 2 ? (
              <mesh geometry={conduitGeo} rotation={[Math.PI * 0.35, 0.4, 0]}>
                <meshStandardMaterial
                  color="#34d399"
                  emissive="#10b981"
                  emissiveIntensity={0.8}
                  metalness={0.9}
                  roughness={0.2}
                />
              </mesh>
            ) : null}
          </group>
        ))}
      </group>

      {/* Portals */}
      <Portal
        id="eternity-to-singularity"
        destinationId="singularity"
        form="blackhole"
        transitionType="warp"
        position={[-4.0, 0.35, -1.6]}
        rotation={[0, 0.38, 0]}
        scale={0.84}
        primaryColor="#fb923c"
        secondaryColor="#60a5fa"
      />

      <Portal
        id="eternity-to-wormhole"
        destinationId="wormhole"
        form="distorted"
        transitionType="zoom"
        position={[4.0, -0.25, -1.6]}
        rotation={[0, -0.38, 0]}
        scale={0.84}
        primaryColor="#38bdf8"
        secondaryColor="#c084fc"
      />

      <Portal
        id="eternity-to-void"
        destinationId="void"
        form="sphere"
        transitionType="fade"
        navigationKind="return"
        position={[0, -2.6, 2.0]}
        scale={0.72}
        primaryColor="#818cf8"
        secondaryColor="#fef08a"
      />
    </>
  );
}

export default EternityWorld;
