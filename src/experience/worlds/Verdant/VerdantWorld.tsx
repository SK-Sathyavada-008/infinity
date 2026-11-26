import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { VERDANT_DESCRIPTOR } from './verdantConfig';

const PETAL_COUNT = 12;
const FLORA_COUNT = 16;
const POLLEN_COUNT = 380;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 10: THE VERDANT
 * Bioluminescent botanical canopy with a blooming heart-flower centerpiece,
 * swaying flora spires, and floating emerald-sakura firefly pollen.
 */
export function VerdantWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = VERDANT_DESCRIPTOR;

  const blossomRef = useRef<THREE.Group>(null);
  const petalsGroupRef = useRef<THREE.Group>(null);
  const floraSpiresRef = useRef<THREE.InstancedMesh>(null);
  const pollenRef = useRef<THREE.Points>(null);

  const bloomTargetRef = useRef(0);
  const bloomAmountRef = useRef(0);

  const { petalGeo, spireGeo, pollenGeo, floraTransforms } = useMemo(() => {
    const pGeo = new THREE.SphereGeometry(0.45, 16, 12);
    pGeo.scale(0.55, 1.85, 0.16);
    pGeo.translate(0, 0.72, 0);

    const sGeo = new THREE.ConeGeometry(0.18, 2.4, 7);

    let seed = 10505;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const poGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(POLLEN_COUNT * 3);
    for (let i = 0; i < POLLEN_COUNT; i++) {
      positions[i * 3] = (rand() - 0.5) * 20;
      positions[i * 3 + 1] = (rand() - 0.5) * 14;
      positions[i * 3 + 2] = (rand() - 0.5) * 18 - 1.5;
    }
    poGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const spires = Array.from({ length: FLORA_COUNT }, (_, i) => {
      const angle = (i / FLORA_COUNT) * Math.PI * 2;
      const radius = 4.6 + (i % 3) * 2.2;
      return {
        x: Math.cos(angle) * radius,
        y: -2.4 + (i % 4) * 0.45,
        z: Math.sin(angle) * radius - 1.5,
        scale: 0.7 + rand() * 0.8,
        phase: rand() * Math.PI * 2,
      };
    });

    return { petalGeo: pGeo, spireGeo: sGeo, pollenGeo: poGeo, floraTransforms: spires };
  }, []);

  useEffect(() => {
    return () => {
      petalGeo.dispose();
      spireGeo.dispose();
      pollenGeo.dispose();
    };
  }, [petalGeo, pollenGeo, spireGeo]);

  const toggleBloom = () => {
    bloomTargetRef.current = bloomTargetRef.current > 0.5 ? 0 : 1;
  };

  useInteractiveObject(
    blossomRef,
    {
      id: 'verdant-heart-blossom',
      proximityRange: { near: 2.6, far: 11.5 },
      focusDistance: 4.0,
      onClick: toggleBloom,
      onContextAction: toggleBloom,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    bloomAmountRef.current = damp(bloomAmountRef.current, bloomTargetRef.current, 3.0, clampedDelta);

    if (petalsGroupRef.current) {
      const openTilt = 0.36 + bloomAmountRef.current * 0.75;
      petalsGroupRef.current.children.forEach((petalGroup, idx) => {
        const sway = reducedMotion ? 0 : Math.sin(elapsed * 1.1 + idx * 0.6) * 0.06;
        petalGroup.rotation.x = openTilt + sway;
      });
    }

    if (blossomRef.current && !reducedMotion) {
      blossomRef.current.rotation.y += clampedDelta * 0.12;
      blossomRef.current.position.y = Math.sin(elapsed * 0.65) * 0.2;
    }

    if (floraSpiresRef.current) {
      const t = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < FLORA_COUNT; i++) {
        const f = floraTransforms[i];
        _dummy.position.set(f.x, f.y, f.z);
        _dummy.rotation.set(
          Math.sin(t * 0.7 + f.phase) * 0.12,
          f.phase,
          Math.cos(t * 0.6 + f.phase) * 0.12,
        );
        _dummy.scale.setScalar(f.scale);
        _dummy.updateMatrix();
        floraSpiresRef.current.setMatrixAt(i, _dummy.matrix);
      }
      floraSpiresRef.current.instanceMatrix.needsUpdate = true;
    }

    if (pollenRef.current && !reducedMotion) {
      pollenRef.current.rotation.y += clampedDelta * 0.02;
      pollenRef.current.position.y = Math.sin(elapsed * 0.35) * 0.28;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 4, 3]}
        intensity={lightingConfig.keyLightIntensity}
        distance={36}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-4, -2, -3]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Firefly pollen */}
      <points ref={pollenRef} geometry={pollenGeo} frustumCulled={false}>
        <pointsMaterial
          color="#a7f3d0"
          size={0.08}
          sizeAttenuation
          transparent
          opacity={0.78}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>

      {/* Swaying botanical spires */}
      <instancedMesh ref={floraSpiresRef} args={[spireGeo, undefined, FLORA_COUNT]} frustumCulled={false}>
        <meshStandardMaterial
          color="#064e3b"
          emissive="#10b981"
          emissiveIntensity={0.45}
          roughness={0.4}
          metalness={0.25}
        />
      </instancedMesh>

      {/* Interactive Blooming Heart Blossom */}
      <group ref={blossomRef} position={[0, 0, -1.2]}>
        <SpatialAudioSource soundKey="verdant-blossom" frequencyHz={138.59} volume={0.18} />
        <mesh>
          <sphereGeometry args={[0.38, 20, 16]} />
          <meshStandardMaterial
            color="#f9a8d4"
            emissive="#ec4899"
            emissiveIntensity={1.1}
            roughness={0.25}
            metalness={0.35}
          />
        </mesh>

        <group ref={petalsGroupRef}>
          {Array.from({ length: PETAL_COUNT }, (_, idx) => {
            const angle = (idx / PETAL_COUNT) * Math.PI * 2;
            return (
              <group key={idx} rotation={[0, angle, 0]}>
                <mesh geometry={petalGeo}>
                  <meshStandardMaterial
                    color={idx % 2 === 0 ? '#10b981' : '#f472b6'}
                    emissive={idx % 2 === 0 ? '#059669' : '#db2777'}
                    emissiveIntensity={0.55}
                    roughness={0.25}
                    metalness={0.2}
                    transparent
                    opacity={0.78}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      </group>

      {/* Portals */}
      <Portal
        id="verdant-to-deep"
        destinationId="deep"
        form="organic"
        transitionType="dissolve"
        position={[3.7, -0.25, -1.6]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#14f1d9"
        secondaryColor="#34d399"
      />

      <Portal
        id="verdant-to-celestial"
        destinationId="celestial"
        form="sphere"
        transitionType="fade"
        position={[-3.7, 0.35, -1.6]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#ffd166"
        secondaryColor="#f472b6"
      />

      <Portal
        id="verdant-to-liquid"
        destinationId="liquid"
        form="liquid"
        transitionType="morph"
        position={[0, 2.4, -2.2]}
        scale={0.74}
        primaryColor="#6ef3d6"
        secondaryColor="#a7f3d0"
      />
    </>
  );
}

export default VerdantWorld;
