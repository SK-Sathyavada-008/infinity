import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore } from '../../../state/experienceStore';
import { Portal } from '../../components/Portal/Portal';
import { VoidArtifact } from './VoidArtifact';
import { VoidParticles } from './VoidParticles';
import { VOID_DESCRIPTOR } from './voidConfig';
import { backdropFragmentShader, backdropVertexShader } from './voidShaders';

/**
 * DIMENSION 01: THE VOID
 * A boundless, dark indigo-violet expanse housing distant stars,
 * drifting dust, volumetric-style depth, a proximity-reactive central anomaly,
 * and one distant dimensional entrance.
 */
export function VoidWorld() {
  const proximityRef = useRef(0);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const [latentPortalRevealed, setLatentPortalRevealed] = useState(false);
  const { lightingConfig } = VOID_DESCRIPTOR;

  const { backdropGeometry, backdropMaterial } = useMemo(() => {
    const geometry = new THREE.SphereGeometry(120, 32, 24);
    const material = new THREE.ShaderMaterial({
      vertexShader: backdropVertexShader,
      fragmentShader: backdropFragmentShader,
      uniforms: {
        uTime: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });
    return { backdropGeometry: geometry, backdropMaterial: material };
  }, []);

  useEffect(() => {
    return () => {
      backdropGeometry.dispose();
      backdropMaterial.dispose();
    };
  }, [backdropGeometry, backdropMaterial]);

  useFrame((state) => {
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const elapsed = state.clock.elapsedTime;

    backdropMaterial.uniforms.uTime.value = reducedMotion ? 0 : elapsed;

    if (rimLightRef.current) {
      const subtleBreath = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(elapsed * 0.72 + 1.1);
      rimLightRef.current.intensity =
        (lightingConfig.keyLightIntensity + proximityRef.current * 14) * subtleBreath;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        ref={rimLightRef}
        position={[5.5, 4.8, 5.2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={36}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-6.0, -3.8, -4.5]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      <mesh geometry={backdropGeometry} material={backdropMaterial} frustumCulled={false} />
      <VoidParticles proximityRef={proximityRef} />
      <VoidArtifact
        proximityRef={proximityRef}
        onDiscoveryReveal={() => setLatentPortalRevealed(true)}
      />

      {/* Mysterious distant singularity entrance to The Impossible */}
      <Portal
        id="void-to-impossible"
        destinationId="impossible"
        form="blackhole"
        transitionType="warp"
        position={[3.8, 0.45, -1.8]}
        rotation={[0.08, -0.42, 0]}
        scale={0.78}
        primaryColor="#6284ff"
        secondaryColor="#b374ff"
      />

      {/* Distant golden celestial sphere entrance */}
      <Portal
        id="void-to-celestial"
        destinationId="celestial"
        form="sphere"
        transitionType="fade"
        position={[-3.8, 0.75, -2.1]}
        rotation={[0, 0.42, 0]}
        scale={0.74}
        primaryColor="#ffd166"
        secondaryColor="#f472b6"
      />

      {/* High wormhole rift curving above the Void */}
      <Portal
        id="void-to-wormhole"
        destinationId="wormhole"
        form="distorted"
        transitionType="warp"
        position={[0, 2.75, -2.8]}
        rotation={[0.25, 0, 0]}
        scale={0.72}
        primaryColor="#38bdf8"
        secondaryColor="#c084fc"
      />

      {/* Unexpected discovery portal revealed when approaching or resonating with the Void Anomaly */}
      {latentPortalRevealed ? (
        <Portal
          id="void-hidden-fractal"
          destinationId="fractal"
          form="fracture"
          transitionType="morph"
          navigationKind="nested"
          position={[-3.6, -0.75, -2.5]}
          rotation={[0.06, 0.42, 0]}
          scale={0.72}
          primaryColor="#a855f7"
          secondaryColor="#ff7a59"
        />
      ) : null}
    </>
  );
}

export default VoidWorld;
