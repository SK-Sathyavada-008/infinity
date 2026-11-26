import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { CHRONOS_DESCRIPTOR } from './chronosConfig';

const DIAL_TICKS = 36;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 09: THE CHRONOS
 * Precision silver-cyan cosmic observatory with stepped escapement rings,
 * concentric clockwork dials, and interactive time-direction reversal.
 */
export function ChronosWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = CHRONOS_DESCRIPTOR;

  const coreRef = useRef<THREE.Mesh>(null);
  const dialRingRef = useRef<THREE.InstancedMesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const midRingRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);

  const timeDirectionRef = useRef(1);
  const chronosClockRef = useRef(0);
  const pulseRef = useRef(0);

  const { tickGeo, ringGeos } = useMemo(() => {
    const tGeo = new THREE.BoxGeometry(0.035, 0.24, 0.035);
    const rGeos = [
      new THREE.TorusGeometry(1.5, 0.02, 12, 84),
      new THREE.TorusGeometry(2.35, 0.018, 12, 96),
      new THREE.TorusGeometry(3.2, 0.025, 12, 110),
    ];
    return { tickGeo: tGeo, ringGeos: rGeos };
  }, []);

  useEffect(() => {
    return () => {
      tickGeo.dispose();
      ringGeos.forEach((g) => g.dispose());
    };
  }, [ringGeos, tickGeo]);

  useEffect(() => {
    if (!dialRingRef.current) return;
    for (let i = 0; i < DIAL_TICKS; i++) {
      const angle = (i / DIAL_TICKS) * Math.PI * 2;
      const r = 2.78;
      _dummy.position.set(Math.cos(angle) * r, Math.sin(angle) * r, -1.2);
      _dummy.rotation.set(0, 0, angle + Math.PI * 0.5);
      _dummy.scale.set(1, i % 3 === 0 ? 1.7 : 0.9, 1);
      _dummy.updateMatrix();
      dialRingRef.current.setMatrixAt(i, _dummy.matrix);
    }
    dialRingRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  const reverseTime = () => {
    timeDirectionRef.current *= -1;
    pulseRef.current = 1.1;
  };

  useInteractiveObject(
    coreRef,
    {
      id: 'chronos-pendulum-core',
      proximityRange: { near: 2.5, far: 12.0 },
      focusDistance: 4.2,
      onClick: reverseTime,
      onContextAction: reverseTime,
    },
    interactionRegistry,
  );

  useFrame((_state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    pulseRef.current = damp(pulseRef.current, 0, 3.0, clampedDelta);

    if (!reducedMotion) {
      chronosClockRef.current += clampedDelta * timeDirectionRef.current * (1 + pulseRef.current * 2);
      const t = chronosClockRef.current;

      // Stepped escapement beat: subtle tick-hold rhythm
      const beat = Math.floor(t * 2) + Math.pow(t * 2 - Math.floor(t * 2), 3);

      if (innerRingRef.current) {
        innerRingRef.current.rotation.z = -beat * 0.26;
        innerRingRef.current.rotation.x = Math.sin(t * 0.35) * 0.35;
      }
      if (midRingRef.current) {
        midRingRef.current.rotation.z = beat * 0.13;
        midRingRef.current.rotation.y = Math.cos(t * 0.25) * 0.45;
      }
      if (outerRingRef.current) {
        outerRingRef.current.rotation.z = -t * 0.08;
      }
      if (coreRef.current) {
        coreRef.current.rotation.y = t * 0.5;
        coreRef.current.rotation.x = t * 0.3;
        coreRef.current.scale.setScalar(1 + pulseRef.current * 0.14);
      }
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 2, 4]}
        intensity={lightingConfig.keyLightIntensity}
        distance={36}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-4, -3, -4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Precision grid horizon far below */}
      <gridHelper args={[44, 28, '#1e3a5f', '#0d1b33']} position={[0, -4.2, -2]} />

      {/* 36 instanced chronometer dial markers */}
      <instancedMesh ref={dialRingRef} args={[tickGeo, undefined, DIAL_TICKS]} frustumCulled={false}>
        <meshStandardMaterial
          color="#e2e8f0"
          emissive="#38bdf8"
          emissiveIntensity={0.8}
          roughness={0.2}
          metalness={0.9}
        />
      </instancedMesh>

      {/* Counter-ticking concentric clockwork rings */}
      <mesh ref={innerRingRef} position={[0, 0, -1.2]} geometry={ringGeos[0]}>
        <meshStandardMaterial color="#cbd5e1" emissive="#38bdf8" emissiveIntensity={0.75} metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh ref={midRingRef} position={[0, 0, -1.2]} geometry={ringGeos[1]}>
        <meshStandardMaterial color="#94a3b8" emissive="#0ea5e9" emissiveIntensity={0.55} metalness={0.9} roughness={0.22} />
      </mesh>
      <mesh ref={outerRingRef} position={[0, 0, -1.2]} geometry={ringGeos[2]}>
        <meshStandardMaterial color="#e2e8f0" emissive="#38bdf8" emissiveIntensity={0.45} metalness={0.85} roughness={0.25} />
      </mesh>

      {/* Interactive Chronos Core */}
      <SpatialAudioSource soundKey="chronos-core" frequencyHz={196} position={[0, 0, -1.2]} volume={0.16} />
      <mesh ref={coreRef} position={[0, 0, -1.2]}>
        <octahedronGeometry args={[0.72, 0]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#38bdf8"
          emissiveIntensity={0.95}
          roughness={0.15}
          metalness={0.95}
          flatShading
        />
      </mesh>

      {/* Portals */}
      <Portal
        id="chronos-to-fractal"
        destinationId="fractal"
        form="gate"
        transitionType="zoom"
        position={[3.8, 0.35, -1.6]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#38bdf8"
        secondaryColor="#a855f7"
      />

      <Portal
        id="chronos-to-impossible"
        destinationId="impossible"
        form="fracture"
        transitionType="expansion"
        position={[-3.8, -0.2, -1.6]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#e2e8f0"
        secondaryColor="#d4a853"
      />

      <Portal
        id="chronos-to-celestial"
        destinationId="celestial"
        form="sphere"
        transitionType="fade"
        position={[0, 2.45, -2.2]}
        scale={0.74}
        primaryColor="#ffd166"
        secondaryColor="#38bdf8"
      />
    </>
  );
}

export default ChronosWorld;
