import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import {
  portalOrbFragmentShader,
  portalRiftFragmentShader,
  portalSurfaceVertexShader,
} from './portalShaders';
import type { PortalProps } from './portalTypes';

const _portalWorldPos = new THREE.Vector3();

/**
 * Reusable dimensional portal supporting 7 distinct visual forms,
 * proximity reactivity, hover/click/double-click/Space entry, and GSAP expansion.
 */
export function Portal({
  id,
  destinationId,
  form,
  transitionType = 'warp',
  navigationKind = 'branching',
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  primaryColor = '#5b7cff',
  secondaryColor = '#b366ff',
  animated = true,
  proximityRange = { near: 2.5, far: 12.0 },
  focusDistance = 3.2,
  onEnter,
}: PortalProps) {
  const { interactionRegistry, transitionManager, worldController } = useExperienceServices();

  const rootRef = useRef<THREE.Group>(null);
  const interactiveRef = useRef<THREE.Group>(null);
  const frameRef = useRef<THREE.Mesh>(null);
  const secondaryRingRef = useRef<THREE.Mesh>(null);
  const shardsRef = useRef<THREE.Group>(null);
  const lightRef = useRef<THREE.PointLight>(null);

  const proximityTargetRef = useRef(0);
  const proximityRef = useRef(0);
  const hoverTargetRef = useRef(0);
  const hoverRef = useRef(0);
  const expansionRef = useRef(0);

  const baseScaleVec = useMemo(() => {
    if (Array.isArray(scale)) {
      return new THREE.Vector3(scale[0], scale[1], scale[2]);
    }
    return new THREE.Vector3(scale, scale, scale);
  }, [scale]);

  const {
    surfaceMaterial,
    orbMaterial,
    gateOuterGeo,
    gateInnerGeo,
    riftPlaneGeo,
    orbGeo,
    fractureShardGeo,
    fractureEdgesGeo,
    torusKnotGeo,
    organicGeo,
    accretionGeo,
  } = useMemo(() => {
    const primary = new THREE.Color(primaryColor);
    const secondary = new THREE.Color(secondaryColor);
    const isDistorted = form === 'liquid' || form === 'organic' || form === 'distorted';

    const surfaceMat = new THREE.ShaderMaterial({
      vertexShader: portalSurfaceVertexShader,
      fragmentShader: portalRiftFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProximity: { value: 0 },
        uHover: { value: 0 },
        uExpansion: { value: 0 },
        uIsBlackHole: { value: form === 'blackhole' ? 1 : 0 },
        uReducedMotion: { value: 0 },
        uDistortion: { value: isDistorted ? 1.5 : 0.45 },
        uPrimaryColor: { value: primary },
        uSecondaryColor: { value: secondary },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const orbMat = new THREE.ShaderMaterial({
      vertexShader: portalSurfaceVertexShader,
      fragmentShader: portalOrbFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uProximity: { value: 0 },
        uHover: { value: 0 },
        uExpansion: { value: 0 },
        uIsBlackHole: { value: form === 'blackhole' ? 1 : 0 },
        uReducedMotion: { value: 0 },
        uDistortion: { value: form === 'organic' || form === 'liquid' ? 1.9 : 0.7 },
        uPrimaryColor: { value: primary },
        uSecondaryColor: { value: secondary },
      },
      transparent: true,
      side: THREE.DoubleSide,
    });

    const shardBase = new THREE.OctahedronGeometry(0.95, 0);

    return {
      surfaceMaterial: surfaceMat,
      orbMaterial: orbMat,
      gateOuterGeo: new THREE.TorusGeometry(0.98, 0.032, 16, 72),
      gateInnerGeo: new THREE.TorusGeometry(0.82, 0.016, 12, 64),
      riftPlaneGeo: new THREE.CircleGeometry(0.92, 48),
      orbGeo: new THREE.IcosahedronGeometry(0.76, 4),
      fractureShardGeo: shardBase,
      fractureEdgesGeo: new THREE.EdgesGeometry(shardBase),
      torusKnotGeo: new THREE.TorusKnotGeometry(0.68, 0.16, 96, 20, 2, 3),
      organicGeo: new THREE.IcosahedronGeometry(0.84, 5),
      accretionGeo: new THREE.TorusGeometry(1.22, 0.075, 16, 84),
    };
  }, [form, primaryColor, secondaryColor]);

  useEffect(() => {
    return () => {
      surfaceMaterial.dispose();
      orbMaterial.dispose();
      gateOuterGeo.dispose();
      gateInnerGeo.dispose();
      riftPlaneGeo.dispose();
      orbGeo.dispose();
      fractureShardGeo.dispose();
      fractureEdgesGeo.dispose();
      torusKnotGeo.dispose();
      organicGeo.dispose();
      accretionGeo.dispose();
    };
  }, [
    accretionGeo,
    fractureEdgesGeo,
    fractureShardGeo,
    gateInnerGeo,
    gateOuterGeo,
    orbGeo,
    orbMaterial,
    organicGeo,
    riftPlaneGeo,
    surfaceMaterial,
    torusKnotGeo,
  ]);

  useEffect(() => {
    return transitionManager.registerPortalAnimator(id, (expansion) => {
      expansionRef.current = expansion;
    });
  }, [id, transitionManager]);

  const triggerEntry = () => {
    if (transitionManager.isTransitioning() || !rootRef.current) return;

    rootRef.current.getWorldPosition(_portalWorldPos);
    onEnter?.(destinationId);
    void transitionManager.enterPortal(
      {
        portalId: id,
        portalWorldPosition: _portalWorldPos.clone(),
        destinationId,
        transitionType,
        navigationKind,
        accentColor: primaryColor,
      },
      worldController,
    );
  };

  useInteractiveObject(
    interactiveRef,
    {
      id,
      isPortal: true,
      proximityRange,
      focusDistance,
      onHoverChange: (hovered) => {
        hoverTargetRef.current = hovered ? 1 : 0;
      },
      onProximityChange: (proximity) => {
        proximityTargetRef.current = proximity;
      },
      onClick: triggerEntry,
      onDoubleClick: triggerEntry,
      onContextAction: triggerEntry,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;

    proximityRef.current = damp(proximityRef.current, proximityTargetRef.current, 4.5, clampedDelta);
    hoverRef.current = damp(hoverRef.current, hoverTargetRef.current, 7.0, clampedDelta);

    const prox = proximityRef.current;
    const hover = hoverRef.current;
    const expand = expansionRef.current;

    surfaceMaterial.uniforms.uTime.value = elapsed;
    surfaceMaterial.uniforms.uProximity.value = prox;
    surfaceMaterial.uniforms.uHover.value = hover;
    surfaceMaterial.uniforms.uExpansion.value = expand;
    surfaceMaterial.uniforms.uReducedMotion.value = reducedFlag;

    orbMaterial.uniforms.uTime.value = elapsed;
    orbMaterial.uniforms.uProximity.value = prox;
    orbMaterial.uniforms.uHover.value = hover;
    orbMaterial.uniforms.uExpansion.value = expand;
    orbMaterial.uniforms.uReducedMotion.value = reducedFlag;

    if (rootRef.current) {
      const expandScale = 1 + expand * 10.5 + hover * 0.08 + prox * 0.1;
      rootRef.current.scale.set(
        baseScaleVec.x * expandScale,
        baseScaleVec.y * expandScale,
        baseScaleVec.z * expandScale,
      );
    }

    if (animated && !reducedMotion && interactiveRef.current) {
      const speed = 1 + prox * 0.9 + hover * 0.7;

      if (frameRef.current) {
        frameRef.current.rotation.z += clampedDelta * 0.32 * speed;
      }
      if (secondaryRingRef.current) {
        secondaryRingRef.current.rotation.z -= clampedDelta * 0.45 * speed;
        secondaryRingRef.current.rotation.y += clampedDelta * 0.2 * speed;
      }
      if (shardsRef.current) {
        shardsRef.current.rotation.y += clampedDelta * 0.28 * speed;
        shardsRef.current.rotation.x += clampedDelta * 0.16 * speed;
      }
      if (form === 'distorted' || form === 'organic' || form === 'sphere') {
        interactiveRef.current.rotation.y += clampedDelta * 0.22 * speed;
      }
    }

    if (lightRef.current) {
      lightRef.current.intensity = 6 + prox * 14 + hover * 8 + expand * 30;
    }
  });

  return (
    <group ref={rootRef} position={position} rotation={rotation}>
      <pointLight ref={lightRef} color={primaryColor} intensity={6} distance={14} decay={2} />

      <group ref={interactiveRef}>
        {form === 'gate' && (
          <>
            <mesh ref={frameRef} geometry={gateOuterGeo}>
              <meshStandardMaterial
                color="#1c2345"
                emissive={primaryColor}
                emissiveIntensity={0.85}
                roughness={0.22}
                metalness={0.86}
              />
            </mesh>
            <mesh ref={secondaryRingRef} geometry={gateInnerGeo}>
              <meshStandardMaterial
                color="#171d38"
                emissive={secondaryColor}
                emissiveIntensity={0.7}
                roughness={0.25}
                metalness={0.82}
              />
            </mesh>
            <mesh geometry={riftPlaneGeo} material={surfaceMaterial} />
          </>
        )}

        {form === 'sphere' && (
          <>
            <mesh geometry={orbGeo} material={orbMaterial} />
            <mesh ref={secondaryRingRef} geometry={gateInnerGeo} rotation={[Math.PI * 0.4, 0.2, 0]}>
              <meshStandardMaterial
                color="#1b2244"
                emissive={secondaryColor}
                emissiveIntensity={0.65}
                roughness={0.2}
                metalness={0.85}
              />
            </mesh>
          </>
        )}

        {form === 'fracture' && (
          <group ref={shardsRef}>
            <mesh geometry={fractureShardGeo}>
              <meshStandardMaterial
                color="#0e1229"
                emissive={primaryColor}
                emissiveIntensity={0.45}
                transparent
                opacity={0.42}
                roughness={0.12}
                metalness={0.9}
                side={THREE.DoubleSide}
              />
            </mesh>
            <lineSegments geometry={fractureEdgesGeo}>
              <lineBasicMaterial
                color={secondaryColor}
                transparent
                opacity={0.9}
                blending={THREE.AdditiveBlending}
              />
            </lineSegments>
            <mesh geometry={riftPlaneGeo} material={surfaceMaterial} scale={0.78} />
          </group>
        )}

        {form === 'liquid' && (
          <>
            <mesh geometry={organicGeo} material={orbMaterial} scale={[1.05, 0.85, 0.32]} />
            <mesh ref={frameRef} geometry={gateOuterGeo} scale={[1.05, 0.9, 1]}>
              <meshStandardMaterial
                color="#141e38"
                emissive={primaryColor}
                emissiveIntensity={0.75}
                roughness={0.1}
                metalness={0.95}
              />
            </mesh>
          </>
        )}

        {form === 'blackhole' && (
          <>
            <mesh geometry={orbGeo} material={orbMaterial} scale={0.92} />
            <mesh
              ref={frameRef}
              geometry={accretionGeo}
              rotation={[Math.PI * 0.42, 0.18, 0]}
              material={surfaceMaterial}
            />
            <mesh
              ref={secondaryRingRef}
              geometry={gateOuterGeo}
              rotation={[-Math.PI * 0.36, 0.28, 0]}
            >
              <meshBasicMaterial
                color={secondaryColor}
                transparent
                opacity={0.35}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </>
        )}

        {form === 'distorted' && (
          <mesh geometry={torusKnotGeo} material={orbMaterial} />
        )}

        {form === 'organic' && (
          <group ref={shardsRef}>
            <mesh geometry={organicGeo} material={orbMaterial} />
            <mesh geometry={gateOuterGeo} rotation={[Math.PI * 0.35, 0.4, 0]} scale={1.15}>
              <meshStandardMaterial
                color="#1f142e"
                emissive={secondaryColor}
                emissiveIntensity={0.65}
                roughness={0.35}
                metalness={0.5}
              />
            </mesh>
          </group>
        )}
      </group>
    </group>
  );
}
