import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { FRACTAL_DESCRIPTOR } from './fractalConfig';

const LAYER_COUNT = 8;

/**
 * DIMENSION 05: THE FRACTAL
 * Infinite-looking recursive geometric space driven by continuous zoom wrapping
 * across a fixed pool of 8 nested polyhedral tiers (zero unlimited allocations).
 */
export function FractalWorld() {
  const { worldController, interactionRegistry } = useExperienceServices();
  const { lightingConfig } = FRACTAL_DESCRIPTOR;

  const layersGroupRef = useRef<THREE.Group>(null);
  const nexusRef = useRef<THREE.Mesh>(null);
  const deepDiveDiscoveredRef = useRef(false);
  const [deepPortalVisible, setDeepPortalVisible] = useState(false);

  const {
    outerOctaGeo,
    outerEdgesGeo,
    innerDodecaGeo,
    innerEdgesGeo,
    layerEdgeMaterials,
    layerCoreMaterials,
  } = useMemo(() => {
    const oGeo = new THREE.OctahedronGeometry(1.6, 0);
    const oEdges = new THREE.EdgesGeometry(oGeo);
    const iGeo = new THREE.DodecahedronGeometry(0.92, 0);
    const iEdges = new THREE.EdgesGeometry(iGeo);

    const edgeMats = Array.from({ length: LAYER_COUNT }, (_, idx) => {
      const hueColor = new THREE.Color().setHSL(0.76 - idx * 0.04, 0.85, 0.65);
      return new THREE.LineBasicMaterial({
        color: hueColor,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
    });

    const coreMats = Array.from(
      { length: LAYER_COUNT },
      () =>
        new THREE.MeshStandardMaterial({
          color: '#1b102b',
          emissive: '#6d28d9',
          emissiveIntensity: 0.45,
          roughness: 0.22,
          metalness: 0.88,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        }),
    );

    return {
      outerOctaGeo: oGeo,
      outerEdgesGeo: oEdges,
      innerDodecaGeo: iGeo,
      innerEdgesGeo: iEdges,
      layerEdgeMaterials: edgeMats,
      layerCoreMaterials: coreMats,
    };
  }, []);

  useEffect(() => {
    return () => {
      outerOctaGeo.dispose();
      outerEdgesGeo.dispose();
      innerDodecaGeo.dispose();
      innerEdgesGeo.dispose();
      layerEdgeMaterials.forEach((m) => m.dispose());
      layerCoreMaterials.forEach((m) => m.dispose());
    };
  }, [
    innerDodecaGeo,
    innerEdgesGeo,
    layerCoreMaterials,
    layerEdgeMaterials,
    outerEdgesGeo,
    outerOctaGeo,
  ]);

  const triggerRecursiveDive = () => {
    worldController.addRecursiveDiveImpulse(1.1);
  };

  useInteractiveObject(
    nexusRef,
    {
      id: 'fractal-recursive-nexus',
      proximityRange: { near: 2.5, far: 12.0 },
      onClick: triggerRecursiveDive,
      onDoubleClick: triggerRecursiveDive,
      onContextAction: triggerRecursiveDive,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const elapsed = state.clock.elapsedTime;
    const clampedDelta = Math.min(delta, 0.1);

    // Modular fractional depth [0..1) drives infinite recursive scale wrapping
    const rawDepth = worldController.recursiveZoomDepth;

    if (!deepDiveDiscoveredRef.current && Math.abs(rawDepth) >= 0.85) {
      deepDiveDiscoveredRef.current = true;
      setDeepPortalVisible(true);
    }

    if (layersGroupRef.current) {
      layersGroupRef.current.children.forEach((layerGroup, idx) => {
        const phase = (((idx / LAYER_COUNT + rawDepth) % 1) + 1) % 1;
        // Exponential scale curve creates seamless nested self-similarity
        const scale = Math.pow(2.15, phase * LAYER_COUNT - 3.6);
        layerGroup.scale.setScalar(scale);

        // Smooth fade-in at inner singularity and fade-out before clipping camera
        const fadeIn = Math.min(1, phase / 0.22);
        const fadeOut = Math.min(1, (1 - phase) / 0.18);
        const alpha = fadeIn * fadeOut;

        layerEdgeMaterials[idx].opacity = alpha * 0.85;
        layerCoreMaterials[idx].opacity = alpha * 0.22;
        if (!reducedMotion) {
          layerEdgeMaterials[idx].color.setHSL(
            (0.76 - idx * 0.04 + elapsed * 0.012) % 1,
            0.85,
            0.65,
          );
        }

        if (!reducedMotion) {
          const dir = idx % 2 === 0 ? 1 : -1;
          layerGroup.rotation.z = elapsed * 0.08 * dir + idx * 0.42;
          layerGroup.rotation.y = elapsed * 0.12 * dir + idx * 0.31;
        }
      });
    }

    if (nexusRef.current && !reducedMotion) {
      nexusRef.current.rotation.x += clampedDelta * 0.45;
      nexusRef.current.rotation.y += clampedDelta * 0.65;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 0, 2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={32}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[0, 4, -4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Interactive central recursive seed */}
      <SpatialAudioSource soundKey="fractal-nexus" frequencyHz={246.94} position={[0, 0, -0.5]} volume={0.16} />
      <mesh ref={nexusRef} position={[0, 0, -0.5]}>
        <octahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial
          color="#ff7a59"
          emissive="#a855f7"
          emissiveIntensity={0.95}
          roughness={0.18}
          metalness={0.9}
        />
      </mesh>

      {/* Fixed pool of 8 recycled recursive geometric tiers */}
      <group ref={layersGroupRef} position={[0, 0, -0.5]}>
        {Array.from({ length: LAYER_COUNT }, (_, idx) => (
          <group key={idx}>
            <lineSegments geometry={outerEdgesGeo} material={layerEdgeMaterials[idx]} />
            <mesh geometry={innerDodecaGeo} material={layerCoreMaterials[idx]} />
            <lineSegments geometry={innerEdgesGeo} material={layerEdgeMaterials[idx]} />
          </group>
        ))}
      </group>

      {/* Multiple dimensional exits */}
      <Portal
        id="fractal-to-void"
        destinationId="void"
        form="fracture"
        transitionType="zoom"
        position={[-3.6, 0.4, -1.6]}
        rotation={[0, 0.36, 0]}
        scale={0.82}
        primaryColor="#ff7a59"
        secondaryColor="#7c6bff"
      />

      <Portal
        id="fractal-to-deep"
        destinationId="deep"
        form="organic"
        transitionType="morph"
        position={[3.6, -0.35, -1.6]}
        rotation={[0, -0.36, 0]}
        scale={0.82}
        primaryColor="#22f2e0"
        secondaryColor="#a855f7"
      />

      <Portal
        id="fractal-to-impossible"
        destinationId="impossible"
        form="gate"
        transitionType="expansion"
        navigationKind="branching"
        position={[0, 2.5, -2.4]}
        scale={0.76}
        primaryColor="#ffd166"
        secondaryColor="#c084fc"
      />

      <Portal
        id="fractal-to-echo"
        destinationId="fractal-echo"
        form="distorted"
        transitionType="warp"
        navigationKind="recursive"
        position={[0, -2.45, -2.2]}
        scale={0.76}
        primaryColor="#f43f5e"
        secondaryColor="#a855f7"
      />

      <Portal
        id="fractal-to-chronos"
        destinationId="chronos"
        form="sphere"
        transitionType="zoom"
        navigationKind="branching"
        position={[2.7, 2.0, -2.0]}
        scale={0.74}
        primaryColor="#38bdf8"
        secondaryColor="#e2e8f0"
      />

      <Portal
        id="fractal-to-hyperbolic"
        destinationId="hyperbolic"
        form="gate"
        transitionType="morph"
        navigationKind="recursive"
        position={[-2.7, -2.0, -2.0]}
        scale={0.72}
        primaryColor="#38bdf8"
        secondaryColor="#f472b6"
      />

      {/* Deep-dive discovery portal emerging after crossing recursive depth strata */}
      {deepPortalVisible ? (
        <Portal
          id="fractal-hidden-liquid"
          destinationId="liquid"
          form="blackhole"
          transitionType="dissolve"
          navigationKind="nested"
          position={[0, 0.25, -3.4]}
          scale={0.68}
          primaryColor="#6ef3d6"
          secondaryColor="#f472b6"
        />
      ) : null}
    </>
  );
}

export default FractalWorld;
