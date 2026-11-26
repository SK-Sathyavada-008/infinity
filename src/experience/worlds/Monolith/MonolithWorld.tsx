import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { MONOLITH_DESCRIPTOR } from './monolithConfig';

const MONOLITH_COUNT = 7;
const WIND_COUNT = 320;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 06: THE MONOLITH
 * Brutalist desert twilight with rolling salt-flat dunes, towering rune-carved
 * obsidian monoliths, horizontal wind-blown dust, and an interactive eclipse obelisk.
 */
export function MonolithWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = MONOLITH_DESCRIPTOR;

  const obeliskRef = useRef<THREE.Group>(null);
  const eclipseRingRef = useRef<THREE.Mesh>(null);
  const windPointsRef = useRef<THREE.Points>(null);
  const keyLightRef = useRef<THREE.PointLight>(null);

  const alignedRef = useRef(0);
  const alignAmountRef = useRef(0);
  const hoverTargetRef = useRef(0);
  const hoverAmountRef = useRef(0);

  const { duneGeo, windGeo, windPositions, monolithTransforms } = useMemo(() => {
    const dGeo = new THREE.PlaneGeometry(48, 48, 44, 44);
    dGeo.rotateX(-Math.PI * 0.5);
    const pos = dGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h =
        Math.sin(x * 0.24) * Math.cos(z * 0.18) * 0.75 +
        Math.sin((x + z) * 0.42) * 0.22;
      const dist = Math.hypot(x, z);
      const centerFlat = THREE.MathUtils.smoothstep(dist, 2.2, 6.0);
      pos.setY(i, h * centerFlat);
    }
    dGeo.computeVertexNormals();

    const wGeo = new THREE.BufferGeometry();
    const wPos = new Float32Array(WIND_COUNT * 3);
    let seed = 6101;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < WIND_COUNT; i++) {
      wPos[i * 3] = (rand() - 0.5) * 28;
      wPos[i * 3 + 1] = rand() * 7.5 - 2.6;
      wPos[i * 3 + 2] = (rand() - 0.5) * 24 - 2;
    }
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));

    const slabs = Array.from({ length: MONOLITH_COUNT }, (_, idx) => {
      const angle = -Math.PI * 0.72 + (idx / (MONOLITH_COUNT - 1)) * Math.PI * 1.44;
      const radius = 6.2 + (idx % 2) * 1.4;
      const height = 4.6 + (idx % 3) * 1.3;
      return {
        position: [Math.sin(angle) * radius, height * 0.35 - 2.8, -Math.cos(angle) * radius - 1.5] as [
          number,
          number,
          number,
        ],
        rotation: [0.05 * (idx % 2 === 0 ? 1 : -1), -angle, 0.04 * (idx - 3)] as [
          number,
          number,
          number,
        ],
        height,
      };
    });

    return { duneGeo: dGeo, windGeo: wGeo, windPositions: wPos, monolithTransforms: slabs };
  }, []);

  useEffect(() => {
    return () => {
      duneGeo.dispose();
      windGeo.dispose();
    };
  }, [duneGeo, windGeo]);

  const toggleEclipse = () => {
    alignedRef.current = alignedRef.current > 0.5 ? 0 : 1;
  };

  useInteractiveObject(
    obeliskRef,
    {
      id: 'monolith-eclipse-obelisk',
      proximityRange: { near: 2.8, far: 13.0 },
      focusDistance: 4.8,
      onHoverChange: (hovered) => {
        hoverTargetRef.current = hovered ? 1 : 0;
      },
      onClick: toggleEclipse,
      onContextAction: toggleEclipse,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    alignAmountRef.current = damp(alignAmountRef.current, alignedRef.current, 3.2, clampedDelta);
    hoverAmountRef.current = damp(hoverAmountRef.current, hoverTargetRef.current, 6.0, clampedDelta);

    if (eclipseRingRef.current) {
      eclipseRingRef.current.rotation.x = THREE.MathUtils.lerp(
        0.55,
        0.02,
        alignAmountRef.current,
      );
      if (!reducedMotion) {
        eclipseRingRef.current.rotation.z += clampedDelta * (0.14 + alignAmountRef.current * 0.28);
      }
    }

    if (keyLightRef.current) {
      keyLightRef.current.intensity =
        lightingConfig.keyLightIntensity + alignAmountRef.current * 36 + hoverAmountRef.current * 14;
    }

    if (windPointsRef.current && !reducedMotion) {
      const attr = windGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < WIND_COUNT; i++) {
        let x = windPositions[i * 3] + clampedDelta * (1.8 + (i % 4) * 0.4);
        if (x > 14) x = -14;
        windPositions[i * 3] = x;
        attr.setX(i, x);
      }
      attr.needsUpdate = true;
    }

    if (obeliskRef.current && !reducedMotion) {
      obeliskRef.current.position.y = -0.3 + Math.sin(elapsed * 0.5) * 0.08;
    }
  });

  // Keep _dummy referenced cleanly for future extensions
  void _dummy;

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        ref={keyLightRef}
        position={[0, 4.5, -3.5]}
        intensity={lightingConfig.keyLightIntensity}
        distance={42}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <directionalLight position={[-8, 3, 6]} intensity={0.85} color={lightingConfig.rimLightColor} />

      {/* Rolling ochre salt-flat dunes */}
      <mesh position={[0, -2.9, -2]} geometry={duneGeo}>
        <meshStandardMaterial color="#2a1610" roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Wind-blown desert dust */}
      <points ref={windPointsRef} geometry={windGeo} frustumCulled={false}>
        <pointsMaterial
          color="#f6ad7b"
          size={0.075}
          sizeAttenuation
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </points>

      {/* Ritual circle of towering carved monoliths */}
      {monolithTransforms.map((slab, idx) => (
        <group key={idx} position={slab.position} rotation={slab.rotation}>
          <mesh>
            <boxGeometry args={[1.05, slab.height, 0.55]} />
            <meshStandardMaterial color="#171419" roughness={0.78} metalness={0.22} />
          </mesh>
          <mesh position={[0, 0.2, 0.29]}>
            <boxGeometry args={[0.07, slab.height * 0.62, 0.03]} />
            <meshStandardMaterial
              color="#ff9e5e"
              emissive="#ff7a33"
              emissiveIntensity={0.85}
            />
          </mesh>
        </group>
      ))}

      {/* Central interactive Sun-Dial Obelisk + suspended broken Eclipse Halo */}
      <group ref={obeliskRef} position={[0, -0.3, -1.6]}>
        <SpatialAudioSource soundKey="monolith-obelisk" frequencyHz={116.54} volume={0.18} />
        <mesh>
          <cylinderGeometry args={[0.16, 0.65, 3.8, 4]} />
          <meshStandardMaterial color="#1d181e" roughness={0.55} metalness={0.45} flatShading />
        </mesh>
        <mesh ref={eclipseRingRef} position={[0, 2.8, 0]}>
          <torusGeometry args={[1.45, 0.08, 12, 64, Math.PI * 1.68]} />
          <meshStandardMaterial
            color="#3b261d"
            emissive="#ff8b42"
            emissiveIntensity={0.8}
            roughness={0.3}
            metalness={0.8}
          />
        </mesh>
      </group>

      {/* Portals */}
      <Portal
        id="monolith-to-ember"
        destinationId="ember"
        form="fracture"
        transitionType="warp"
        position={[3.8, 0.1, -1.6]}
        rotation={[0, -0.4, 0]}
        scale={0.86}
        primaryColor="#ff5722"
        secondaryColor="#fbbf24"
      />

      <Portal
        id="monolith-to-chronos"
        destinationId="chronos"
        form="gate"
        transitionType="zoom"
        position={[-3.8, 0.25, -1.6]}
        rotation={[0, 0.4, 0]}
        scale={0.86}
        primaryColor="#38bdf8"
        secondaryColor="#ff9e5e"
      />

      <Portal
        id="monolith-to-impossible"
        destinationId="impossible"
        form="sphere"
        transitionType="morph"
        navigationKind="return"
        position={[0, -1.6, 2.4]}
        scale={0.72}
        primaryColor="#e6dfd3"
        secondaryColor="#d4a853"
      />
    </>
  );
}

export default MonolithWorld;
