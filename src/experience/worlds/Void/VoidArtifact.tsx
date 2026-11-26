import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore, type QualityTier } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import {
  coreFragmentShader,
  coreVertexShader,
  haloFragmentShader,
  haloVertexShader,
} from './voidShaders';

const CORE_DETAIL_BY_TIER: Record<QualityTier, number> = {
  low: 3,
  medium: 4,
  high: 5,
};

interface VoidArtifactProps {
  proximityRef: React.MutableRefObject<number>;
  onDiscoveryReveal?: () => void;
}

/**
 * Central layered geometric anomaly of the Void:
 * - Distorted liquid-obsidian GLSL core
 * - Faceted dark-glass icosahedron shell with glowing edge filigree
 * - Counter-rotating wireframe lattice and twin torus containment rings
 * - Volumetric back-side halo shell and reactive internal lighting
 * - Supports hover, click selection, double-click zoom focus, proximity, and Space resonance
 */
export function VoidArtifact({ proximityRef, onDiscoveryReveal }: VoidArtifactProps) {
  const qualityTier = useExperienceStore((state) => state.qualityTier);
  const { interactionRegistry } = useExperienceServices();

  const rootRef = useRef<THREE.Group>(null);
  const interactiveRef = useRef<THREE.Group>(null);
  const coreMeshRef = useRef<THREE.Mesh>(null);
  const shellGroupRef = useRef<THREE.Group>(null);
  const latticeRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);

  const shellMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const edgeMaterialRef = useRef<THREE.LineBasicMaterial>(null);
  const latticeMaterialRef = useRef<THREE.MeshBasicMaterial>(null);
  const innerRingMaterialRef = useRef<THREE.MeshStandardMaterial>(null);
  const outerRingMaterialRef = useRef<THREE.MeshStandardMaterial>(null);

  // Interactive feedback states damped inside useFrame without triggering React re-renders
  const targetProximityRef = useRef(0);
  const hoveredTargetRef = useRef(0);
  const hoverAmountRef = useRef(0);
  const selectedTargetRef = useRef(0);
  const selectedAmountRef = useRef(0);
  const pulseEnergyRef = useRef(0);
  const resonanceCountRef = useRef(0);
  const discoveryTriggeredRef = useRef(false);

  const coreDetail = CORE_DETAIL_BY_TIER[qualityTier];

  const {
    coreGeometry,
    coreMaterial,
    shellGeometry,
    edgesGeometry,
    latticeGeometry,
    innerRingGeometry,
    outerRingGeometry,
    haloGeometry,
    haloMaterial,
  } = useMemo(() => {
    const coreGeo = new THREE.IcosahedronGeometry(0.62, coreDetail);
    const coreMat = new THREE.ShaderMaterial({
      vertexShader: coreVertexShader,
      fragmentShader: coreFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProximity: { value: 0 },
        uPulse: { value: 0 },
        uReducedMotion: { value: 0 },
      },
    });

    const shellGeo = new THREE.IcosahedronGeometry(1.06, 0);
    const edgesGeo = new THREE.EdgesGeometry(shellGeo);
    const latticeGeo = new THREE.IcosahedronGeometry(1.38, 1);
    const ringInnerGeo = new THREE.TorusGeometry(1.7, 0.015, 16, 96);
    const ringOuterGeo = new THREE.TorusGeometry(2.06, 0.011, 12, 96);

    const haloGeo = new THREE.SphereGeometry(2.7, 32, 24);
    const haloMat = new THREE.ShaderMaterial({
      vertexShader: haloVertexShader,
      fragmentShader: haloFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProximity: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    return {
      coreGeometry: coreGeo,
      coreMaterial: coreMat,
      shellGeometry: shellGeo,
      edgesGeometry: edgesGeo,
      latticeGeometry: latticeGeo,
      innerRingGeometry: ringInnerGeo,
      outerRingGeometry: ringOuterGeo,
      haloGeometry: haloGeo,
      haloMaterial: haloMat,
    };
  }, [coreDetail]);

  useEffect(() => {
    return () => {
      coreGeometry.dispose();
      coreMaterial.dispose();
      shellGeometry.dispose();
      edgesGeometry.dispose();
      latticeGeometry.dispose();
      innerRingGeometry.dispose();
      outerRingGeometry.dispose();
      haloGeometry.dispose();
      haloMaterial.dispose();
    };
  }, [
    coreGeometry,
    coreMaterial,
    edgesGeometry,
    haloGeometry,
    haloMaterial,
    innerRingGeometry,
    latticeGeometry,
    outerRingGeometry,
    shellGeometry,
  ]);

  // Register interactive geometry group (excluding BackSide halo sphere) with RaycastManager
  useInteractiveObject(
    interactiveRef,
    {
      id: 'void-anomaly',
      proximityRange: { near: 3.4, far: 11.5 },
      focusDistance: 3.8,
      onHoverChange: (hovered) => {
        hoveredTargetRef.current = hovered ? 1 : 0;
      },
      onSelectChange: (selected) => {
        selectedTargetRef.current = selected ? 1 : 0;
      },
      onClick: () => {
        pulseEnergyRef.current = 0.85;
        resonanceCountRef.current += 1;
      },
      onDoubleClick: () => {
        pulseEnergyRef.current = 1.0;
        resonanceCountRef.current += 1;
      },
      onProximityChange: (proximity) => {
        targetProximityRef.current = proximity;
      },
      onContextAction: () => {
        pulseEnergyRef.current = 1.2;
        resonanceCountRef.current += 1;
      },
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;

    proximityRef.current = damp(proximityRef.current, targetProximityRef.current, 4.2, clampedDelta);

    if (
      !discoveryTriggeredRef.current &&
      (proximityRef.current > 0.72 || resonanceCountRef.current >= 3)
    ) {
      discoveryTriggeredRef.current = true;
      onDiscoveryReveal?.();
    }
    hoverAmountRef.current = damp(hoverAmountRef.current, hoveredTargetRef.current, 7.0, clampedDelta);
    selectedAmountRef.current = damp(
      selectedAmountRef.current,
      selectedTargetRef.current,
      5.5,
      clampedDelta,
    );
    pulseEnergyRef.current = damp(pulseEnergyRef.current, 0, 2.8, clampedDelta);

    if (rootRef.current) {
      rootRef.current.position.y = reducedMotion ? 0 : Math.sin(elapsed * 0.55) * 0.18;
    }

    const proximity = proximityRef.current;
    const hover = hoverAmountRef.current;
    const selected = selectedAmountRef.current;
    const pulseWave = pulseEnergyRef.current;
    const pulse = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(elapsed * 1.35);

    coreMaterial.uniforms.uTime.value = elapsed;
    coreMaterial.uniforms.uProximity.value = proximity;
    coreMaterial.uniforms.uPulse.value = pulseWave + selected * 0.25;
    coreMaterial.uniforms.uReducedMotion.value = reducedFlag;

    haloMaterial.uniforms.uTime.value = elapsed;
    haloMaterial.uniforms.uProximity.value = Math.min(
      1,
      proximity + hover * 0.2 + selected * 0.25 + pulseWave * 0.35,
    );
    haloMaterial.uniforms.uReducedMotion.value = reducedFlag;

    if (!reducedMotion) {
      const speedBoost = 1 + proximity * 0.85 + selected * 0.35 + pulseWave * 0.65;

      if (coreMeshRef.current) {
        coreMeshRef.current.rotation.y += clampedDelta * 0.22 * speedBoost;
        coreMeshRef.current.rotation.x += clampedDelta * 0.11 * speedBoost;
        const coreScale =
          1 + Math.sin(elapsed * 1.2) * 0.025 + proximity * 0.08 + pulseWave * 0.09;
        coreMeshRef.current.scale.setScalar(coreScale);
      }

      if (shellGroupRef.current) {
        shellGroupRef.current.rotation.y += clampedDelta * 0.16 * speedBoost;
        shellGroupRef.current.rotation.z -= clampedDelta * 0.09 * speedBoost;
        const shellScale = 1 + proximity * 0.09 + hover * 0.03 + pulseWave * 0.06;
        shellGroupRef.current.scale.setScalar(shellScale);
      }

      if (latticeRef.current) {
        latticeRef.current.rotation.y -= clampedDelta * 0.11 * speedBoost;
        latticeRef.current.rotation.x += clampedDelta * 0.07 * speedBoost;
        const latticeScale = 1 + proximity * 0.14 + selected * 0.05 + pulseWave * 0.08;
        latticeRef.current.scale.setScalar(latticeScale);
      }

      if (innerRingRef.current) {
        innerRingRef.current.rotation.x += clampedDelta * 0.26 * speedBoost;
        innerRingRef.current.rotation.y += clampedDelta * 0.18 * speedBoost;
        const ringScale = 1 + proximity * 0.12 + hover * 0.04 + pulseWave * 0.1;
        innerRingRef.current.scale.setScalar(ringScale);
      }

      if (outerRingRef.current) {
        outerRingRef.current.rotation.z -= clampedDelta * 0.21 * speedBoost;
        outerRingRef.current.rotation.x -= clampedDelta * 0.12 * speedBoost;
        const outerScale = 1 + proximity * 0.18 + selected * 0.06 + pulseWave * 0.12;
        outerRingRef.current.scale.setScalar(outerScale);
      }
    }

    if (haloRef.current) {
      haloRef.current.scale.setScalar(1 + proximity * 0.22 + pulseWave * 0.16);
    }

    if (shellMaterialRef.current) {
      shellMaterialRef.current.opacity = 0.15 + proximity * 0.14 + hover * 0.06;
      shellMaterialRef.current.emissiveIntensity =
        (0.3 + proximity * 0.65 + selected * 0.35 + pulseWave * 0.5) * pulse;
    }

    if (edgeMaterialRef.current) {
      edgeMaterialRef.current.opacity = Math.min(
        1,
        (0.24 + proximity * 0.48 + hover * 0.22 + selected * 0.25 + pulseWave * 0.35) * pulse,
      );
    }

    if (latticeMaterialRef.current) {
      latticeMaterialRef.current.opacity =
        0.07 + proximity * 0.16 + hover * 0.08 + selected * 0.1 + pulseWave * 0.14;
    }

    if (innerRingMaterialRef.current) {
      innerRingMaterialRef.current.emissiveIntensity =
        (0.45 + proximity * 0.95 + hover * 0.4 + selected * 0.5 + pulseWave * 0.8) * pulse;
    }

    if (outerRingMaterialRef.current) {
      outerRingMaterialRef.current.emissiveIntensity =
        (0.35 + proximity * 0.85 + hover * 0.35 + selected * 0.45 + pulseWave * 0.7) * pulse;
    }

    if (coreLightRef.current) {
      coreLightRef.current.intensity =
        (14 + proximity * 22 + hover * 6 + selected * 8 + pulseWave * 24) * pulse;
    }
  });

  return (
    <group ref={rootRef}>
      <SpatialAudioSource soundKey="void-anomaly" frequencyHz={110} volume={0.18} />
      <pointLight
        ref={coreLightRef}
        position={[0, 0, 0]}
        color="#7b93ff"
        intensity={14}
        distance={18}
        decay={2}
      />

      {/* Volumetric aura shell (kept outside raycast target group) */}
      <mesh ref={haloRef} geometry={haloGeometry} material={haloMaterial} />

      <group ref={interactiveRef}>
        {/* Distorted liquid-obsidian singularity core */}
        <mesh ref={coreMeshRef} geometry={coreGeometry} material={coreMaterial} />

        {/* Faceted translucent shell + glowing edge filigree */}
        <group ref={shellGroupRef}>
          <mesh geometry={shellGeometry}>
            <meshStandardMaterial
              ref={shellMaterialRef}
              color="#151b3d"
              emissive="#252063"
              emissiveIntensity={0.35}
              roughness={0.14}
              metalness={0.86}
              transparent
              opacity={0.18}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>

          <lineSegments geometry={edgesGeometry}>
            <lineBasicMaterial
              ref={edgeMaterialRef}
              color="#96adff"
              transparent
              opacity={0.28}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </lineSegments>
        </group>

        {/* Outer counter-rotating wireframe lattice */}
        <mesh ref={latticeRef} geometry={latticeGeometry}>
          <meshBasicMaterial
            ref={latticeMaterialRef}
            color="#7265ff"
            wireframe
            transparent
            opacity={0.08}
            depthWrite={false}
          />
        </mesh>

        {/* Twin gyroscopic containment rings */}
        <mesh
          ref={innerRingRef}
          geometry={innerRingGeometry}
          rotation={[Math.PI * 0.34, Math.PI * 0.16, 0]}
        >
          <meshStandardMaterial
            ref={innerRingMaterialRef}
            color="#1e2752"
            emissive="#4c68ff"
            emissiveIntensity={0.5}
            roughness={0.22}
            metalness={0.88}
          />
        </mesh>

        <mesh
          ref={outerRingRef}
          geometry={outerRingGeometry}
          rotation={[-Math.PI * 0.28, Math.PI * 0.42, Math.PI * 0.1]}
        >
          <meshStandardMaterial
            ref={outerRingMaterialRef}
            color="#221b47"
            emissive="#7852ff"
            emissiveIntensity={0.4}
            roughness={0.26}
            metalness={0.85}
          />
        </mesh>
      </group>
    </group>
  );
}
