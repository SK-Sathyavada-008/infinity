import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { CELESTIAL_DESCRIPTOR } from './celestialConfig';

const AURORA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uHarmonic;
  uniform float uReducedMotion;
  varying vec2 vUv;

  void main() {
    float t = uTime * (1.0 - uReducedMotion);
    float wave = sin(vUv.x * 18.84955 + t * 0.8) * 0.5 + 0.5;
    float wave2 = cos(vUv.x * 12.56637 - t * 0.55) * 0.5 + 0.5;
    float vertical = smoothstep(0.0, 0.4, vUv.y) * smoothstep(1.0, 0.3, vUv.y);

    vec3 gold = vec3(1.0, 0.82, 0.42);
    vec3 rose = vec3(0.96, 0.48, 0.74);
    vec3 col = mix(gold, rose, wave2);
    float alpha = vertical * (0.16 + wave * 0.24 + uHarmonic * 0.28);

    gl_FragColor = vec4(col, alpha);
  }
`;

const STAR_PEARLS = 18;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 07: THE CELESTIAL
 * Golden armillary astrolabe, flowing GLSL aurora silk ribbons, and harmonic star pearls.
 */
export function CelestialWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = CELESTIAL_DESCRIPTOR;

  const astrolabeRef = useRef<THREE.Group>(null);
  const ringsGroupRef = useRef<THREE.Group>(null);
  const pearlsRef = useRef<THREE.InstancedMesh>(null);
  const harmonicSurgeRef = useRef(0);

  const { auroraGeo, auroraMat, ringGeos, pearlGeo } = useMemo(() => {
    const aGeo = new THREE.CylinderGeometry(11, 13, 6.2, 64, 1, true);
    const aMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX,
      fragmentShader: AURORA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uHarmonic: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const rGeos = [1.55, 1.95, 2.38, 2.85, 3.35].map(
      (r, idx) => new THREE.TorusGeometry(r, idx % 2 === 0 ? 0.024 : 0.014, 14, 96),
    );
    const pGeo = new THREE.OctahedronGeometry(0.11, 1);

    return { auroraGeo: aGeo, auroraMat: aMat, ringGeos: rGeos, pearlGeo: pGeo };
  }, []);

  useEffect(() => {
    return () => {
      auroraGeo.dispose();
      auroraMat.dispose();
      ringGeos.forEach((g) => g.dispose());
      pearlGeo.dispose();
    };
  }, [auroraGeo, auroraMat, pearlGeo, ringGeos]);

  const triggerHarmonic = () => {
    harmonicSurgeRef.current = 1.2;
  };

  useInteractiveObject(
    astrolabeRef,
    {
      id: 'celestial-astrolabe',
      proximityRange: { near: 2.6, far: 12.5 },
      focusDistance: 4.5,
      onClick: triggerHarmonic,
      onContextAction: triggerHarmonic,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    harmonicSurgeRef.current = damp(harmonicSurgeRef.current, 0, 2.2, clampedDelta);

    auroraMat.uniforms.uTime.value = elapsed;
    auroraMat.uniforms.uHarmonic.value = harmonicSurgeRef.current;
    auroraMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (ringsGroupRef.current && !reducedMotion) {
      const boost = 1 + harmonicSurgeRef.current * 2.2;
      ringsGroupRef.current.children.forEach((ring, idx) => {
        const dir = idx % 2 === 0 ? 1 : -1;
        ring.rotation.x += clampedDelta * (0.08 + idx * 0.03) * dir * boost;
        ring.rotation.y += clampedDelta * (0.11 + idx * 0.02) * boost;
      });
    }

    if (pearlsRef.current) {
      const t = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < STAR_PEARLS; i++) {
        const r = 2.0 + (i % 4) * 0.65;
        const speed = 0.18 + (i % 5) * 0.06;
        const angle = (i / STAR_PEARLS) * Math.PI * 2 + t * speed;
        const y = Math.sin(angle * 2 + i) * 1.1;
        _dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r - 1.2);
        _dummy.scale.setScalar(1 + Math.sin(t * 2 + i) * 0.25);
        _dummy.updateMatrix();
        pearlsRef.current.setMatrixAt(i, _dummy.matrix);
      }
      pearlsRef.current.instanceMatrix.needsUpdate = true;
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
        distance={38}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-5, -3, -4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={32}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Overhead flowing GLSL aurora silk curtain */}
      <mesh position={[0, 2.4, -2]} rotation={[0.14, 0, 0.08]} geometry={auroraGeo} material={auroraMat} />

      {/* Orbiting celestial star pearls */}
      <instancedMesh ref={pearlsRef} args={[pearlGeo, undefined, STAR_PEARLS]} frustumCulled={false}>
        <meshStandardMaterial
          color="#fff7ed"
          emissive="#ffd166"
          emissiveIntensity={1.1}
          roughness={0.2}
          metalness={0.85}
        />
      </instancedMesh>

      {/* Interactive Golden Armillary Astrolabe */}
      <group ref={astrolabeRef} position={[0, 0, -1.2]}>
        <SpatialAudioSource soundKey="celestial-astrolabe" frequencyHz={220} volume={0.16} />
        <mesh>
          <icosahedronGeometry args={[0.68, 2]} />
          <meshStandardMaterial
            color="#fde68a"
            emissive="#f59e0b"
            emissiveIntensity={0.85}
            roughness={0.18}
            metalness={0.92}
          />
        </mesh>

        <group ref={ringsGroupRef}>
          {ringGeos.map((rGeo, idx) => (
            <mesh key={idx} geometry={rGeo} rotation={[idx * 0.55, idx * 0.4, 0]}>
              <meshStandardMaterial
                color="#fef3c7"
                emissive={idx % 2 === 0 ? '#f59e0b' : '#f472b6'}
                emissiveIntensity={0.55}
                roughness={0.2}
                metalness={0.92}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Portals */}
      <Portal
        id="celestial-to-verdant"
        destinationId="verdant"
        form="organic"
        transitionType="dissolve"
        position={[3.8, 0.3, -1.6]}
        rotation={[0, -0.38, 0]}
        scale={0.86}
        primaryColor="#34d399"
        secondaryColor="#f472b6"
      />

      <Portal
        id="celestial-to-chronos"
        destinationId="chronos"
        form="gate"
        transitionType="expansion"
        position={[-3.8, 0.3, -1.6]}
        rotation={[0, 0.38, 0]}
        scale={0.86}
        primaryColor="#38bdf8"
        secondaryColor="#ffd166"
      />

      <Portal
        id="celestial-to-void"
        destinationId="void"
        form="sphere"
        transitionType="fade"
        navigationKind="return"
        position={[0, -2.5, 2.0]}
        scale={0.72}
        primaryColor="#818cf8"
        secondaryColor="#ffd166"
      />
    </>
  );
}

export default CelestialWorld;
