import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { EMBER_DESCRIPTOR } from './emberConfig';

const MAGMA_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uErupt;
  uniform float uReducedMotion;

  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    float t = uTime * (1.0 - uReducedMotion);
    float pulse = sin(position.x * 4.5 + t * 1.8) * cos(position.y * 4.5 - t * 1.4) * sin(position.z * 4.5 + t);
    vec3 displaced = position + normal * pulse * (0.04 + uErupt * 0.09);

    vPos = position;
    vec4 wp = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MAGMA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uErupt;
  uniform float uReducedMotion;

  varying vec3 vPos;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    float t = uTime * (1.0 - uReducedMotion);
    float pattern = abs(
      sin(vPos.x * 5.2 + t * 0.6) * cos(vPos.y * 5.4 - t * 0.4) +
      sin(vPos.z * 6.0 + t * 0.5) * 0.65
    );
    float crack = smoothstep(0.34 + uErupt * 0.16, 0.04, pattern);

    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

    vec3 basalt = vec3(0.06, 0.03, 0.03);
    vec3 magma = mix(vec3(1.0, 0.24, 0.04), vec3(1.0, 0.85, 0.25), crack);

    vec3 col = basalt + magma * crack * (1.6 + uErupt * 1.5);
    col += vec3(1.0, 0.35, 0.08) * fresnel * (0.55 + uErupt * 0.7);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const SHARD_COUNT = 28;
const SPARK_COUNT = 460;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 08: THE EMBER
 * Volcanic crucible with cracked GLSL magma core, tumbling basalt shards, and rising sparks.
 */
export function EmberWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = EMBER_DESCRIPTOR;

  const coreRef = useRef<THREE.Mesh>(null);
  const shardsRef = useRef<THREE.InstancedMesh>(null);
  const sparksRef = useRef<THREE.Points>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);

  const eruptRef = useRef(0);

  const { coreGeo, coreMat, shardGeo, sparkGeo, sparkPositions, shardData } = useMemo(() => {
    const cGeo = new THREE.IcosahedronGeometry(1.18, 4);
    const cMat = new THREE.ShaderMaterial({
      vertexShader: MAGMA_VERTEX,
      fragmentShader: MAGMA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uErupt: { value: 0 },
        uReducedMotion: { value: 0 },
      },
    });

    const shGeo = new THREE.DodecahedronGeometry(0.28, 0);

    let seed = 8303;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const sData = Array.from({ length: SHARD_COUNT }, (_, i) => ({
      angle: (i / SHARD_COUNT) * Math.PI * 2,
      radius: 2.6 + rand() * 3.8,
      y: (rand() - 0.5) * 4.5,
      scale: 0.45 + rand() * 0.9,
      speed: 0.1 + rand() * 0.18,
    }));

    const spGeo = new THREE.BufferGeometry();
    const spPos = new Float32Array(SPARK_COUNT * 3);
    for (let i = 0; i < SPARK_COUNT; i++) {
      spPos[i * 3] = (rand() - 0.5) * 16;
      spPos[i * 3 + 1] = (rand() - 0.5) * 14;
      spPos[i * 3 + 2] = (rand() - 0.5) * 14 - 1.5;
    }
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));

    return {
      coreGeo: cGeo,
      coreMat: cMat,
      shardGeo: shGeo,
      sparkGeo: spGeo,
      sparkPositions: spPos,
      shardData: sData,
    };
  }, []);

  useEffect(() => {
    return () => {
      coreGeo.dispose();
      coreMat.dispose();
      shardGeo.dispose();
      sparkGeo.dispose();
    };
  }, [coreGeo, coreMat, shardGeo, sparkGeo]);

  const triggerEruption = () => {
    eruptRef.current = 1.25;
  };

  useInteractiveObject(
    coreRef,
    {
      id: 'ember-magma-core',
      proximityRange: { near: 2.8, far: 12.0 },
      focusDistance: 4.0,
      onClick: triggerEruption,
      onContextAction: triggerEruption,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    eruptRef.current = damp(eruptRef.current, 0, 2.1, clampedDelta);

    coreMat.uniforms.uTime.value = elapsed;
    coreMat.uniforms.uErupt.value = eruptRef.current;
    coreMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (coreRef.current && !reducedMotion) {
      coreRef.current.rotation.y += clampedDelta * 0.16;
      coreRef.current.rotation.x += clampedDelta * 0.08;
    }

    if (coreLightRef.current) {
      coreLightRef.current.intensity =
        lightingConfig.keyLightIntensity + eruptRef.current * 42;
    }

    if (shardsRef.current) {
      const t = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < SHARD_COUNT; i++) {
        const s = shardData[i];
        const theta = s.angle + t * s.speed;
        _dummy.position.set(
          Math.cos(theta) * s.radius,
          s.y + Math.sin(t * 0.8 + i) * 0.25,
          Math.sin(theta) * s.radius - 1.2,
        );
        _dummy.rotation.set(t * 0.4 + i, theta, i * 0.5);
        _dummy.scale.setScalar(s.scale);
        _dummy.updateMatrix();
        shardsRef.current.setMatrixAt(i, _dummy.matrix);
      }
      shardsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (sparksRef.current && !reducedMotion) {
      const attr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const boost = 1 + eruptRef.current * 2.5;
      for (let i = 0; i < SPARK_COUNT; i++) {
        let y = sparkPositions[i * 3 + 1] + clampedDelta * (0.9 + (i % 5) * 0.25) * boost;
        if (y > 7) y = -7;
        sparkPositions[i * 3 + 1] = y;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        ref={coreLightRef}
        position={[0, 0, -1.2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={34}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[4, 4, 4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={28}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Rising volcanic embers */}
      <points ref={sparksRef} geometry={sparkGeo} frustumCulled={false}>
        <pointsMaterial
          color="#ffb74d"
          size={0.08}
          sizeAttenuation
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Tumbling basalt fragments */}
      <instancedMesh ref={shardsRef} args={[shardGeo, undefined, SHARD_COUNT]} frustumCulled={false}>
        <meshStandardMaterial color="#1a1212" roughness={0.82} metalness={0.35} flatShading />
      </instancedMesh>

      {/* Cracked magma core */}
      <SpatialAudioSource soundKey="ember-core" frequencyHz={98} position={[0, 0, -1.2]} volume={0.18} />
      <mesh ref={coreRef} position={[0, 0, -1.2]} geometry={coreGeo} material={coreMat} />

      {/* Portals */}
      <Portal
        id="ember-to-monolith"
        destinationId="monolith"
        form="fracture"
        transitionType="morph"
        position={[-3.7, 0.3, -1.6]}
        rotation={[0, 0.36, 0]}
        scale={0.84}
        primaryColor="#ff9e5e"
        secondaryColor="#ff5722"
      />

      <Portal
        id="ember-to-fractal"
        destinationId="fractal"
        form="distorted"
        transitionType="warp"
        position={[3.7, -0.25, -1.6]}
        rotation={[0, -0.36, 0]}
        scale={0.84}
        primaryColor="#a855f7"
        secondaryColor="#fbbf24"
      />

      <Portal
        id="ember-to-deep"
        destinationId="deep"
        form="liquid"
        transitionType="dissolve"
        position={[0, -2.5, 1.8]}
        scale={0.72}
        primaryColor="#22f2e0"
        secondaryColor="#ff5722"
      />
    </>
  );
}

export default EmberWorld;
