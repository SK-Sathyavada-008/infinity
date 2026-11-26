import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { ProceduralSubEnvironment } from '../Procedural/ProceduralSubEnvironment';
import { IMPOSSIBLE_DESCRIPTOR } from './impossibleConfig';
import { buildImpossibleStaircases, SUSPENDED_PLATFORMS } from './impossibleGeometry';

const _dummy = new THREE.Object3D();

/**
 * DIMENSION 02: THE IMPOSSIBLE
 * Surreal Escher-inspired floating architecture with multi-gravity staircases,
 * suspended monolith platforms, an interactive Penrose-inspired tribar centerpiece,
 * and free floating 3D navigation.
 */
export function ImpossibleWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = IMPOSSIBLE_DESCRIPTOR;

  const stairsMeshRef = useRef<THREE.InstancedMesh>(null);
  const platformsGroupRef = useRef<THREE.Group>(null);
  const monumentRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  const shiftCountRef = useRef(0);
  const currentTwistRef = useRef(0);
  const hoverTargetRef = useRef(0);
  const hoverAmountRef = useRef(0);

  const staircases = useMemo(() => buildImpossibleStaircases(), []);

  const { stepGeometry, stepMaterial, beamGeometry, brassMaterial, stoneMaterial } = useMemo(() => {
    const stepGeo = new THREE.BoxGeometry(1, 1, 1);
    const stepMat = new THREE.MeshStandardMaterial({
      color: '#e6dfd3',
      emissive: '#1e2236',
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.15,
    });
    const beamGeo = new THREE.BoxGeometry(0.42, 3.2, 0.42);
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#d4a853',
      emissive: '#593d11',
      emissiveIntensity: 0.45,
      roughness: 0.24,
      metalness: 0.88,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#cbc4b8',
      emissive: '#191d2e',
      emissiveIntensity: 0.28,
      roughness: 0.65,
      metalness: 0.1,
    });
    return {
      stepGeometry: stepGeo,
      stepMaterial: stepMat,
      beamGeometry: beamGeo,
      brassMaterial: brassMat,
      stoneMaterial: stoneMat,
    };
  }, []);

  useEffect(() => {
    return () => {
      stepGeometry.dispose();
      stepMaterial.dispose();
      beamGeometry.dispose();
      brassMaterial.dispose();
      stoneMaterial.dispose();
    };
  }, [beamGeometry, brassMaterial, stepGeometry, stepMaterial, stoneMaterial]);

  useEffect(() => {
    if (!stairsMeshRef.current) return;
    staircases.forEach((step, index) => {
      _dummy.position.copy(step.position);
      _dummy.rotation.copy(step.rotation);
      _dummy.scale.copy(step.scale);
      _dummy.updateMatrix();
      stairsMeshRef.current?.setMatrixAt(index, _dummy.matrix);
    });
    stairsMeshRef.current.instanceMatrix.needsUpdate = true;
  }, [staircases]);

  const triggerGravityShift = () => {
    shiftCountRef.current += 1;
  };

  useInteractiveObject(
    monumentRef,
    {
      id: 'impossible-tribar',
      proximityRange: { near: 3.0, far: 13.0 },
      focusDistance: 4.5,
      onHoverChange: (hovered) => {
        hoverTargetRef.current = hovered ? 1 : 0;
      },
      onClick: triggerGravityShift,
      onContextAction: triggerGravityShift,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    hoverAmountRef.current = damp(hoverAmountRef.current, hoverTargetRef.current, 6, clampedDelta);
    currentTwistRef.current = damp(
      currentTwistRef.current,
      shiftCountRef.current * (Math.PI * 0.5),
      4.2,
      clampedDelta,
    );

    if (monumentRef.current) {
      const floatY = reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.22;
      monumentRef.current.position.y = floatY;
      monumentRef.current.rotation.z = currentTwistRef.current;
      if (!reducedMotion) {
        monumentRef.current.rotation.y += clampedDelta * (0.14 + hoverAmountRef.current * 0.25);
      }
    }

    if (ringRef.current && !reducedMotion) {
      ringRef.current.rotation.x += clampedDelta * 0.09;
      ringRef.current.rotation.y -= clampedDelta * 0.12;
    }

    if (platformsGroupRef.current && !reducedMotion) {
      platformsGroupRef.current.children.forEach((platform, idx) => {
        const base = SUSPENDED_PLATFORMS[idx];
        if (!base) return;
        platform.position.y = base.position[1] + Math.sin(elapsed * 0.35 + idx * 1.4) * 0.16;
      });
    }

    brassMaterial.emissiveIntensity = 0.45 + hoverAmountRef.current * 0.65;
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <directionalLight
        position={[7, 10, 6]}
        intensity={1.75}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-7, -4, 4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={35}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Instanced Escher staircase flights (1 draw call for all 64 steps) */}
      <instancedMesh
        ref={stairsMeshRef}
        args={[stepGeometry, stepMaterial, staircases.length]}
        frustumCulled={false}
      />

      {/* Suspended monolithic platforms */}
      <group ref={platformsGroupRef}>
        {SUSPENDED_PLATFORMS.map((platform, idx) => (
          <mesh
            key={idx}
            position={platform.position}
            rotation={platform.rotation}
            material={stoneMaterial}
          >
            <boxGeometry args={platform.size} />
          </mesh>
        ))}
      </group>

      {/* Central interactive Penrose-inspired interlocking tribar monument */}
      <group ref={monumentRef} position={[0, 0, -0.8]}>
        <SpatialAudioSource soundKey="impossible-tribar" frequencyHz={293.66} volume={0.16} />
        <mesh position={[-1.1, 0, 0]} rotation={[0, 0, 0]} material={stoneMaterial}>
          <primitive object={beamGeometry} attach="geometry" />
        </mesh>
        <mesh position={[0.25, 1.38, 0]} rotation={[0, 0, Math.PI * 0.5]} material={stoneMaterial}>
          <primitive object={beamGeometry} attach="geometry" />
        </mesh>
        <mesh position={[0.9, -0.45, 0.9]} rotation={[Math.PI * 0.5, 0, 0]} material={brassMaterial}>
          <primitive object={beamGeometry} attach="geometry" />
        </mesh>
        <mesh position={[0, 0, 0]} material={brassMaterial}>
          <octahedronGeometry args={[0.52, 0]} />
        </mesh>
      </group>

      {/* Outer monumental architectural halo */}
      <mesh ref={ringRef} position={[0, 0.4, -2.0]} material={brassMaterial}>
        <torusGeometry args={[4.8, 0.035, 12, 96]} />
      </mesh>

      {/* Hybrid procedural sub-environment embedded within the authored Impossible world */}
      <ProceduralSubEnvironment
        seed={192407}
        position={[0, -0.8, -5.2]}
        scale={0.85}
        primaryColor="#d4a853"
        secondaryColor="#5c7cfa"
      />

      {/* Multiple dimensional exits */}
      <Portal
        id="impossible-to-liquid"
        destinationId="liquid"
        form="fracture"
        transitionType="morph"
        position={[-4.2, 0.6, -1.6]}
        rotation={[0, 0.4, 0]}
        scale={0.86}
        primaryColor="#6ef3d6"
        secondaryColor="#f472b6"
      />

      <Portal
        id="impossible-to-fractal"
        destinationId="fractal"
        form="gate"
        transitionType="zoom"
        position={[4.2, 0.4, -1.6]}
        rotation={[0, -0.4, 0]}
        scale={0.88}
        primaryColor="#ff8b5a"
        secondaryColor="#a855f7"
      />

      <Portal
        id="impossible-to-void"
        destinationId="void"
        form="sphere"
        transitionType="fade"
        navigationKind="return"
        position={[0, -2.5, 2.2]}
        scale={0.7}
        primaryColor="#6b84ff"
        secondaryColor="#282b52"
      />

      <Portal
        id="impossible-to-void-nexus"
        destinationId="void-nexus"
        form="distorted"
        transitionType="morph"
        navigationKind="nested"
        position={[0, 2.85, -2.4]}
        scale={0.76}
        primaryColor="#9d7bff"
        secondaryColor="#38bdf8"
      />

      <Portal
        id="impossible-to-monolith"
        destinationId="monolith"
        form="blackhole"
        transitionType="warp"
        navigationKind="branching"
        position={[-2.6, -2.0, -1.8]}
        scale={0.74}
        primaryColor="#ff9e5e"
        secondaryColor="#d4a853"
      />
    </>
  );
}

export default ImpossibleWorld;
