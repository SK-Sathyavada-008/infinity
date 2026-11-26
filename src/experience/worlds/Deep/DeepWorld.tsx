import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore, type QualityTier } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { DEEP_DESCRIPTOR } from './deepConfig';
import {
  causticShaftFragmentShader,
  causticShaftVertexShader,
  medusaBellFragmentShader,
  medusaBellVertexShader,
} from './deepShaders';

const SNOW_COUNT_BY_TIER: Record<QualityTier, number> = {
  low: 180,
  medium: 320,
  high: 520,
};

interface MedusaSpec {
  position: [number, number, number];
  scale: number;
  phase: number;
  primary: string;
  secondary: string;
}

const MEDUSAE: MedusaSpec[] = [
  { position: [-1.4, 0.6, -1.6], scale: 1.05, phase: 0.0, primary: '#14f1d9', secondary: '#7c6cff' },
  { position: [1.9, -0.7, -2.5], scale: 0.78, phase: 2.1, primary: '#38bdf8', secondary: '#c084fc' },
  { position: [-2.8, -1.4, -3.4], scale: 0.65, phase: 4.0, primary: '#2dd4bf', secondary: '#6366f1' },
  { position: [0.4, 2.2, -3.8], scale: 0.85, phase: 1.3, primary: '#22d3ee', secondary: '#818cf8' },
];

/**
 * DIMENSION 04: THE DEEP
 * Bioluminescent abyssal ocean with volumetric caustic light shafts,
 * slow-swimming medusa organisms, drifting marine snow, and buoyant navigation.
 */
export function DeepWorld() {
  const qualityTier = useExperienceStore((state) => state.qualityTier);
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = DEEP_DESCRIPTOR;

  const organismsGroupRef = useRef<THREE.Group>(null);
  const snowRef = useRef<THREE.Points>(null);
  const sonarRef = useRef(0);

  const snowCount = SNOW_COUNT_BY_TIER[qualityTier];

  const {
    shaftGeo,
    shaftMat,
    bellGeo,
    tentacleGeo,
    tentacleMat,
    medusaMaterials,
    snowGeo,
    snowMat,
  } = useMemo(() => {
    const sGeo = new THREE.ConeGeometry(3.2, 18, 24, 1, true);
    const sMat = new THREE.ShaderMaterial({
      vertexShader: causticShaftVertexShader,
      fragmentShader: causticShaftFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const bGeo = new THREE.SphereGeometry(0.75, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.62);
    const tGeo = new THREE.CylinderGeometry(0.015, 0.004, 1.9, 6);
    const tMat = new THREE.MeshBasicMaterial({
      color: '#4ef5e6',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const mMats = MEDUSAE.map(
      (spec) =>
        new THREE.ShaderMaterial({
          vertexShader: medusaBellVertexShader,
          fragmentShader: medusaBellFragmentShader,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: spec.phase },
            uSonar: { value: 0 },
            uReducedMotion: { value: 0 },
            uPrimaryColor: { value: new THREE.Color(spec.primary) },
            uSecondaryColor: { value: new THREE.Color(spec.secondary) },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
    );

    const pGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(snowCount * 3);
    let seed = 5519;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < snowCount; i++) {
      positions[i * 3] = (rand() - 0.5) * 24;
      positions[i * 3 + 1] = (rand() - 0.5) * 18;
      positions[i * 3 + 2] = (rand() - 0.5) * 20 - 2;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const pMat = new THREE.PointsMaterial({
      color: '#5efce8',
      size: 0.065,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    return {
      shaftGeo: sGeo,
      shaftMat: sMat,
      bellGeo: bGeo,
      tentacleGeo: tGeo,
      tentacleMat: tMat,
      medusaMaterials: mMats,
      snowGeo: pGeo,
      snowMat: pMat,
    };
  }, [snowCount]);

  useEffect(() => {
    return () => {
      shaftGeo.dispose();
      shaftMat.dispose();
      bellGeo.dispose();
      tentacleGeo.dispose();
      tentacleMat.dispose();
      medusaMaterials.forEach((m) => m.dispose());
      snowGeo.dispose();
      snowMat.dispose();
    };
  }, [bellGeo, medusaMaterials, shaftGeo, shaftMat, snowGeo, snowMat, tentacleGeo, tentacleMat]);

  const emitSonar = () => {
    sonarRef.current = 1.25;
  };

  useInteractiveObject(
    organismsGroupRef,
    {
      id: 'deep-medusa-cluster',
      proximityRange: { near: 2.8, far: 12.0 },
      focusDistance: 4.5,
      onClick: emitSonar,
      onContextAction: emitSonar,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;

    sonarRef.current = damp(sonarRef.current, 0, 1.8, clampedDelta);

    shaftMat.uniforms.uTime.value = elapsed;
    shaftMat.uniforms.uReducedMotion.value = reducedFlag;

    for (const mat of medusaMaterials) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uSonar.value = sonarRef.current;
      mat.uniforms.uReducedMotion.value = reducedFlag;
    }

    tentacleMat.opacity = 0.35 + sonarRef.current * 0.45;

    if (organismsGroupRef.current && !reducedMotion) {
      organismsGroupRef.current.children.forEach((child, idx) => {
        const spec = MEDUSAE[idx];
        if (!spec) return;
        child.position.y = spec.position[1] + Math.sin(elapsed * 0.6 + spec.phase) * 0.35;
        child.position.x = spec.position[0] + Math.cos(elapsed * 0.35 + spec.phase) * 0.18;
        child.rotation.z = Math.sin(elapsed * 0.45 + spec.phase) * 0.12;
      });
    }

    if (snowRef.current && !reducedMotion) {
      snowRef.current.rotation.y += clampedDelta * 0.015;
      snowRef.current.position.y = Math.sin(elapsed * 0.25) * 0.4;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 7, 2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={34}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-4, -4, -3]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Volumetric surface caustic light cones */}
      <mesh position={[-3.5, 2.5, -5]} rotation={[0.1, 0, -0.22]} geometry={shaftGeo} material={shaftMat} />
      <mesh position={[2.0, 3.0, -6]} rotation={[0.08, 0, 0.16]} geometry={shaftGeo} material={shaftMat} />
      <mesh position={[5.2, 2.0, -7]} rotation={[0.12, 0, -0.1]} geometry={shaftGeo} material={shaftMat} />

      {/* Marine snow & glowing spores */}
      <points ref={snowRef} geometry={snowGeo} material={snowMat} frustumCulled={false} />

      {/* Bioluminescent abyssal medusae */}
      <group ref={organismsGroupRef}>
        <SpatialAudioSource
          soundKey="deep-medusa"
          frequencyHz={130.81}
          position={[-1.4, 0.6, -1.6]}
          volume={0.2}
        />
        {MEDUSAE.map((spec, idx) => (
          <group key={idx} position={spec.position} scale={spec.scale}>
            <mesh geometry={bellGeo} material={medusaMaterials[idx]} />
            {[0, 1, 2, 3, 4].map((tIdx) => {
              const angle = (tIdx / 5) * Math.PI * 2;
              return (
                <mesh
                  key={tIdx}
                  position={[Math.cos(angle) * 0.24, -0.85, Math.sin(angle) * 0.24]}
                  geometry={tentacleGeo}
                  material={tentacleMat}
                />
              );
            })}
          </group>
        ))}
      </group>

      {/* Multiple dimensional exits */}
      <Portal
        id="deep-to-fractal"
        destinationId="fractal"
        form="organic"
        transitionType="warp"
        position={[3.8, 0.35, -1.8]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#22f2e0"
        secondaryColor="#a855f7"
      />

      <Portal
        id="deep-to-liquid"
        destinationId="liquid"
        form="sphere"
        transitionType="dissolve"
        position={[-3.8, 0.45, -1.8]}
        rotation={[0, 0.35, 0]}
        scale={0.82}
        primaryColor="#38bdf8"
        secondaryColor="#f472b6"
      />

      <Portal
        id="deep-to-void"
        destinationId="void"
        form="blackhole"
        transitionType="fade"
        navigationKind="return"
        position={[0, -2.5, -2.2]}
        scale={0.72}
        primaryColor="#3b82f6"
        secondaryColor="#1e1b4b"
      />

      <Portal
        id="deep-to-trench"
        destinationId="deep-trench"
        form="liquid"
        transitionType="dissolve"
        navigationKind="vertical"
        position={[0, 2.65, -2.6]}
        scale={0.76}
        primaryColor="#10b981"
        secondaryColor="#0ea5e9"
      />

      <Portal
        id="deep-to-ember"
        destinationId="ember"
        form="fracture"
        transitionType="warp"
        navigationKind="branching"
        position={[2.8, -2.0, -2.2]}
        scale={0.74}
        primaryColor="#ff5722"
        secondaryColor="#22f2e0"
      />
    </>
  );
}

export default DeepWorld;
