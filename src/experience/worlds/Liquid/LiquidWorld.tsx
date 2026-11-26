import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { LIQUID_DESCRIPTOR } from './liquidConfig';
import {
  liquidBlobVertexShader,
  liquidPlaneVertexShader,
  liquidSurfaceFragmentShader,
} from './liquidShaders';

/**
 * DIMENSION 03: THE LIQUID WORLD
 * Iridescent fluid horizon, morphing mercury sculptures, ultra-smooth camera glide,
 * and real-time surface reactions to mouse/touch movement.
 */
export function LiquidWorld() {
  const { worldController, interactionRegistry } = useExperienceServices();
  const fluidSegments = useExperienceStore((state) => state.qualityProfile.fluidSegments);
  const { lightingConfig } = LIQUID_DESCRIPTOR;

  const blobGroupRef = useRef<THREE.Group>(null);
  const smoothedPointerRef = useRef(new THREE.Vector2(0, 0));
  const rippleRef = useRef(0);
  const discoveryRef = useRef(false);
  const [hiddenPortalVisible, setHiddenPortalVisible] = useState(false);

  const { planeGeo, planeMat, blobGeo, blobMat } = useMemo(() => {
    const pGeo = new THREE.PlaneGeometry(36, 36, fluidSegments, fluidSegments);
    pGeo.rotateX(-Math.PI * 0.5);

    const pMat = new THREE.ShaderMaterial({
      vertexShader: liquidPlaneVertexShader,
      fragmentShader: liquidSurfaceFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uRipple: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
    });

    const bGeo = new THREE.IcosahedronGeometry(1.15, 4);
    const bMat = new THREE.ShaderMaterial({
      vertexShader: liquidBlobVertexShader,
      fragmentShader: liquidSurfaceFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uRipple: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
    });

    return { planeGeo: pGeo, planeMat: pMat, blobGeo: bGeo, blobMat: bMat };
  }, [fluidSegments]);

  useEffect(() => {
    return () => {
      planeGeo.dispose();
      planeMat.dispose();
      blobGeo.dispose();
      blobMat.dispose();
    };
  }, [blobGeo, blobMat, planeGeo, planeMat]);

  const emitFluidPulse = () => {
    rippleRef.current = 1.2;
  };

  useInteractiveObject(
    blobGroupRef,
    {
      id: 'liquid-mercury-sculpture',
      proximityRange: { near: 2.8, far: 12.0 },
      focusDistance: 4.2,
      onClick: emitFluidPulse,
      onContextAction: emitFluidPulse,
      onProximityChange: (proximity) => {
        if (!discoveryRef.current && proximity > 0.72) {
          discoveryRef.current = true;
          setHiddenPortalVisible(true);
        }
      },
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;

    smoothedPointerRef.current.x = damp(
      smoothedPointerRef.current.x,
      worldController.pointerNdc.x,
      4.5,
      clampedDelta,
    );
    smoothedPointerRef.current.y = damp(
      smoothedPointerRef.current.y,
      worldController.pointerNdc.y,
      4.5,
      clampedDelta,
    );
    rippleRef.current = damp(rippleRef.current, 0, 2.2, clampedDelta);

    planeMat.uniforms.uTime.value = elapsed;
    planeMat.uniforms.uPointer.value.copy(smoothedPointerRef.current);
    planeMat.uniforms.uRipple.value = rippleRef.current;
    planeMat.uniforms.uReducedMotion.value = reducedFlag;

    blobMat.uniforms.uTime.value = elapsed;
    blobMat.uniforms.uPointer.value.copy(smoothedPointerRef.current);
    blobMat.uniforms.uRipple.value = rippleRef.current;
    blobMat.uniforms.uReducedMotion.value = reducedFlag;

    if (blobGroupRef.current && !reducedMotion) {
      blobGroupRef.current.rotation.y += clampedDelta * 0.18;
      blobGroupRef.current.position.y = 0.75 + Math.sin(elapsed * 0.8) * 0.25;
      blobGroupRef.current.rotation.x = smoothedPointerRef.current.y * 0.35;
      blobGroupRef.current.rotation.z = -smoothedPointerRef.current.x * 0.35;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[4, 6, 5]}
        intensity={lightingConfig.keyLightIntensity}
        distance={36}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-5, 2, -4]}
        intensity={lightingConfig.rimLightIntensity}
        distance={32}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Reactive iridescent fluid sea */}
      <mesh position={[0, -2.2, -1.5]} geometry={planeGeo} material={planeMat} />

      {/* Morphing iridescent mercury sculpture & satellites */}
      <group ref={blobGroupRef} position={[0, 0.75, -1.0]}>
        <SpatialAudioSource soundKey="liquid-mercury" frequencyHz={196} volume={0.18} />
        <mesh geometry={blobGeo} material={blobMat} />
        <mesh position={[-2.1, 0.6, -0.8]} scale={0.42} geometry={blobGeo} material={blobMat} />
        <mesh position={[2.2, -0.3, -0.6]} scale={0.34} geometry={blobGeo} material={blobMat} />
      </group>

      {/* Portals to The Deep and back to The Impossible */}
      <Portal
        id="liquid-to-deep"
        destinationId="deep"
        form="liquid"
        transitionType="dissolve"
        position={[3.6, 0.35, -1.4]}
        rotation={[0, -0.35, 0]}
        scale={0.86}
        primaryColor="#22f2e0"
        secondaryColor="#38bdf8"
      />

      <Portal
        id="liquid-to-impossible"
        destinationId="impossible"
        form="distorted"
        transitionType="expansion"
        position={[-3.6, 0.5, -1.5]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#f472b6"
        secondaryColor="#d4a853"
      />

      <Portal
        id="liquid-to-verdant"
        destinationId="verdant"
        form="organic"
        transitionType="morph"
        position={[0, -0.45, -3.5]}
        scale={0.8}
        primaryColor="#34d399"
        secondaryColor="#f472b6"
      />

      {/* Unexpected condensed mercury return sphere revealed on close approach */}
      {hiddenPortalVisible ? (
        <Portal
          id="liquid-hidden-void"
          destinationId="void"
          form="sphere"
          transitionType="fade"
          navigationKind="return"
          position={[0, 2.55, -2.5]}
          scale={0.72}
          primaryColor="#8ef9f3"
          secondaryColor="#6284ff"
        />
      ) : null}
    </>
  );
}

export default LiquidWorld;
