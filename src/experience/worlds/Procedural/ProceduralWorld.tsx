import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore, type QualityTier } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { generateParticleEnvironment, generatePortalArrangements } from '../../procedural/generators';
import {
  buildProceduralBlueprint,
  ensureProceduralFrontierWorld,
} from '../../procedural/proceduralFactory';
import { sharedGeometryPool } from '../../procedural/ResourcePool';
import type { DimensionComponentProps, PortalEdge } from '../dimensionTypes';
import { worldGraph } from '../worldRegistry';

const PARTICLE_COUNTS: Record<QualityTier, number> = {
  low: 260,
  medium: 480,
  high: 760,
};

const FRONTIER_TRIGGER_RADIUS = 11.4;
const _dummy = new THREE.Object3D();

/**
 * Reusable procedural dimension template combining:
 * - Deterministic geometric centerpiece + recursive nested frame
 * - Instanced floating island terraces + orbiting clusters (using SharedGeometryPool)
 * - Optional abstract heightfield landscape
 * - Stratified particle environment scaled to QualityTier
 * - Dynamic boundary frontier portal generation for endless exploration
 */
export function ProceduralWorld({ dimensionId = 'void-nexus' }: DimensionComponentProps) {
  const { interactionRegistry, worldController } = useExperienceServices();
  const qualityTier = useExperienceStore((state) => state.qualityTier);

  const descriptor = worldGraph.getNode(dimensionId);
  const seed = descriptor?.generationMetadata?.seed ?? 108;
  const paletteHint = descriptor?.generationMetadata?.paletteHint;
  const lighting = descriptor?.lightingConfig;

  const blueprint = useMemo(
    () =>
      buildProceduralBlueprint(seed, {
        paletteHint,
        movementMode: descriptor?.movementMode,
      }),
    [descriptor?.movementMode, paletteHint, seed],
  );

  const [frontierEdges, setFrontierEdges] = useState<PortalEdge[]>(() =>
    worldGraph.getOutgoingEdges(dimensionId),
  );
  const triggeredSectorsRef = useRef(new Set<number>());

  useEffect(() => {
    triggeredSectorsRef.current.clear();
    setFrontierEdges(worldGraph.getOutgoingEdges(dimensionId));
  }, [dimensionId]);

  const centerpieceRef = useRef<THREE.Group>(null);
  const islandsRef = useRef<THREE.InstancedMesh>(null);
  const clusterRef = useRef<THREE.InstancedMesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const hoverTargetRef = useRef(0);
  const hoverAmountRef = useRef(0);
  const pulseRef = useRef(0);

  const particleCount = PARTICLE_COUNTS[qualityTier];

  const {
    coreGeo,
    coreEdgesGeo,
    fractalEdgesGeo,
    islandGeo,
    shardGeo,
    landscapeGeo,
    particleGeo,
    ringGeometries,
  } = useMemo(() => {
    const cGeo = sharedGeometryPool.getPolyhedron(
      blueprint.structure.coreShape,
      blueprint.structure.coreRadius,
    );
    const cEdges = new THREE.EdgesGeometry(cGeo);

    const fGeo = sharedGeometryPool.getPolyhedron(blueprint.fractal.shape, 1);
    const fEdges = new THREE.EdgesGeometry(fGeo);

    const iGeo = sharedGeometryPool.getCylinder('proc-island', 1, 0.42, 1);
    const sGeo = sharedGeometryPool.getPolyhedron('octahedron', 1);

    let lGeo: THREE.PlaneGeometry | null = null;
    if (blueprint.landscape) {
      const l = blueprint.landscape;
      lGeo = new THREE.PlaneGeometry(l.width, l.depth, l.segments, l.segments);
      lGeo.rotateX(-Math.PI * 0.5);
      const posAttr = lGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setY(i, l.heights[i]);
      }
      posAttr.needsUpdate = true;
      lGeo.computeVertexNormals();
    }

    const pData = generateParticleEnvironment(seed, {
      count: particleCount,
      minRadius: 4.0,
      maxRadius: 24.0,
      palette: [blueprint.palette.primary, blueprint.palette.secondary],
    });
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pData.positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pData.colors, 3));

    const rings = blueprint.structure.ringRadii.map((r) => sharedGeometryPool.getTorus(r, 0.018));

    return {
      coreGeo: cGeo,
      coreEdgesGeo: cEdges,
      fractalEdgesGeo: fEdges,
      islandGeo: iGeo,
      shardGeo: sGeo,
      landscapeGeo: lGeo,
      particleGeo: pGeo,
      ringGeometries: rings,
    };
  }, [blueprint, particleCount, seed]);

  useEffect(() => {
    return () => {
      coreEdgesGeo.dispose();
      fractalEdgesGeo.dispose();
      landscapeGeo?.dispose();
      particleGeo.dispose();
    };
  }, [coreEdgesGeo, fractalEdgesGeo, landscapeGeo, particleGeo]);

  useEffect(() => {
    if (!islandsRef.current) return;
    blueprint.islands.forEach((island, idx) => {
      _dummy.position.set(...island.position);
      _dummy.rotation.set(...island.rotation);
      _dummy.scale.set(island.radius, island.height, island.radius);
      _dummy.updateMatrix();
      islandsRef.current?.setMatrixAt(idx, _dummy.matrix);
    });
    islandsRef.current.instanceMatrix.needsUpdate = true;
  }, [blueprint.islands]);

  const fallbackPortals = useMemo(() => {
    if (frontierEdges.length > 0) return [];
    const neighbors = worldGraph.getNeighbors(dimensionId);
    return generatePortalArrangements(
      seed,
      dimensionId,
      neighbors.map((to) => ({ to, navigationKind: 'branching' })),
      blueprint.palette,
    );
  }, [blueprint.palette, dimensionId, frontierEdges.length, seed]);

  const triggerResonance = () => {
    pulseRef.current = 1.0;
    if (blueprint.movementMode === 'fractal-recursive') {
      worldController.addRecursiveDiveImpulse(0.9);
    }
  };

  useInteractiveObject(
    centerpieceRef,
    {
      id: `procedural-core-${dimensionId}`,
      proximityRange: { near: 2.6, far: 12.0 },
      focusDistance: 4.2,
      onHoverChange: (hovered) => {
        hoverTargetRef.current = hovered ? 1 : 0;
      },
      onClick: triggerResonance,
      onContextAction: triggerResonance,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    hoverAmountRef.current = damp(hoverAmountRef.current, hoverTargetRef.current, 6, clampedDelta);
    pulseRef.current = damp(pulseRef.current, 0, 2.5, clampedDelta);

    if (centerpieceRef.current && !reducedMotion) {
      const speed = 1 + hoverAmountRef.current * 0.6 + pulseRef.current * 1.4;
      centerpieceRef.current.rotation.y += clampedDelta * 0.18 * speed;
      centerpieceRef.current.rotation.x += clampedDelta * 0.08 * speed;
      centerpieceRef.current.position.y = Math.sin(elapsed * 0.6) * 0.22;
      centerpieceRef.current.scale.setScalar(1 + pulseRef.current * 0.12);
    }

    if (clusterRef.current) {
      const t = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < blueprint.cluster.length; i++) {
        const item = blueprint.cluster[i];
        const angle = item.phase + t * item.orbitSpeed;
        _dummy.position.set(
          Math.cos(angle) * item.orbitRadius,
          item.position[1] + Math.sin(t * 0.8 + item.phase) * 0.18,
          Math.sin(angle) * item.orbitRadius - 1.2,
        );
        _dummy.rotation.set(item.rotation[0] + t * 0.2, item.rotation[1] + t * 0.15, item.rotation[2]);
        _dummy.scale.setScalar(item.scale);
        _dummy.updateMatrix();
        clusterRef.current.setMatrixAt(i, _dummy.matrix);
      }
      clusterRef.current.instanceMatrix.needsUpdate = true;
    }

    if (particlesRef.current && !reducedMotion) {
      particlesRef.current.rotation.y += clampedDelta * 0.015;
    }

    // Boundary-driven frontier portal emergence (only on procedural nodes)
    const camPos = state.camera.position;
    if (descriptor?.generationMetadata?.procedural && camPos.length() >= FRONTIER_TRIGGER_RADIUS) {
      const sectorIndex = (camPos.x >= 0 ? 1 : 0) + (camPos.z >= 0 ? 2 : 0);
      if (!triggeredSectorsRef.current.has(sectorIndex)) {
        triggeredSectorsRef.current.add(sectorIndex);
        const created = ensureProceduralFrontierWorld(dimensionId, sectorIndex, [
          camPos.x,
          camPos.y,
          camPos.z,
        ]);
        if (created) {
          setFrontierEdges(worldGraph.getOutgoingEdges(dimensionId));
        }
      }
    }
  });

  const bg = lighting?.background ?? blueprint.palette.background;
  const fog = lighting?.fogColor ?? blueprint.palette.fogColor;
  const fogDensity = lighting?.fogDensity ?? blueprint.fogDensity;

  return (
    <>
      <color attach="background" args={[bg]} />
      <fogExp2 attach="fog" args={[fog, fogDensity]} />

      <ambientLight
        intensity={lighting?.ambientIntensity ?? 0.36}
        color={lighting?.ambientColor ?? blueprint.palette.primary}
      />
      <pointLight
        position={[4.5, 5.5, 4.5]}
        intensity={lighting?.keyLightIntensity ?? 30}
        distance={36}
        decay={2}
        color={lighting?.keyLightColor ?? blueprint.palette.primary}
      />
      <pointLight
        position={[-5.0, -3.5, -4.5]}
        intensity={lighting?.rimLightIntensity ?? 20}
        distance={32}
        decay={2}
        color={lighting?.rimLightColor ?? blueprint.palette.secondary}
      />

      {/* Stratified particle field */}
      <points ref={particlesRef} geometry={particleGeo} frustumCulled={false}>
        <pointsMaterial
          size={0.085}
          vertexColors
          sizeAttenuation
          transparent
          opacity={0.78}
          depthWrite={false}
        />
      </points>

      {/* Abstract heightfield landscape when blueprint includes one */}
      {landscapeGeo && blueprint.landscape ? (
        <mesh position={[0, blueprint.landscape.yOffset, -1.5]} geometry={landscapeGeo}>
          <meshStandardMaterial
            color={blueprint.palette.fogColor}
            emissive={blueprint.palette.primary}
            emissiveIntensity={0.22}
            roughness={0.45}
            metalness={0.75}
            wireframe
            transparent
            opacity={0.42}
          />
        </mesh>
      ) : null}

      {/* Instanced floating island terraces */}
      <instancedMesh
        ref={islandsRef}
        args={[islandGeo, undefined, blueprint.islands.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color="#161b2e"
          emissive={blueprint.palette.secondary}
          emissiveIntensity={0.22}
          roughness={0.55}
          metalness={0.45}
        />
      </instancedMesh>

      {/* Instanced orbiting cluster */}
      <instancedMesh
        ref={clusterRef}
        args={[shardGeo, undefined, blueprint.cluster.length]}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={blueprint.palette.primary}
          emissive={blueprint.palette.accent}
          emissiveIntensity={0.35}
          roughness={0.25}
          metalness={0.8}
          flatShading
        />
      </instancedMesh>

      {/* Central geometric + nested recursive fractal centerpiece */}
      <group ref={centerpieceRef} position={[0, 0, -1.2]}>
        <mesh geometry={coreGeo}>
          <meshStandardMaterial
            color="#11162c"
            emissive={blueprint.palette.primary}
            emissiveIntensity={0.45}
            roughness={0.2}
            metalness={0.86}
            transparent
            opacity={0.78}
          />
        </mesh>
        <lineSegments geometry={coreEdgesGeo}>
          <lineBasicMaterial color={blueprint.palette.accent} transparent opacity={0.78} />
        </lineSegments>

        {Array.from({ length: blueprint.fractal.tierCount }, (_, i) => {
          const s =
            blueprint.fractal.baseScale *
            Math.pow(blueprint.fractal.scaleRatio, i - blueprint.fractal.tierCount * 0.5);
          return (
            <lineSegments
              key={i}
              geometry={fractalEdgesGeo}
              scale={s}
              rotation={[0, i * blueprint.fractal.twistPerTier, i * 0.2]}
            >
              <lineBasicMaterial
                color={i % 2 === 0 ? blueprint.palette.secondary : blueprint.palette.primary}
                transparent
                opacity={0.35}
                depthWrite={false}
              />
            </lineSegments>
          );
        })}

        {ringGeometries.map((rGeo, idx) => (
          <mesh key={idx} geometry={rGeo} rotation={blueprint.structure.ringTilts[idx]}>
            <meshStandardMaterial
              color="#1e2542"
              emissive={blueprint.palette.secondary}
              emissiveIntensity={0.65}
              roughness={0.22}
              metalness={0.88}
            />
          </mesh>
        ))}
      </group>

      {/* Graph-driven portals + any newly emerged boundary frontier portals */}
      {frontierEdges.map((edge) => (
        <Portal
          key={edge.id}
          id={edge.id}
          destinationId={edge.to}
          form={edge.form}
          transitionType={edge.transitionType}
          navigationKind={edge.navigationKind}
          position={edge.position}
          rotation={edge.rotation}
          scale={edge.scale ?? 0.82}
          primaryColor={edge.primaryColor}
          secondaryColor={edge.secondaryColor}
        />
      ))}

      {fallbackPortals.map((spec) => (
        <Portal
          key={spec.id}
          id={spec.id}
          destinationId={spec.destinationId}
          form={spec.form}
          transitionType={spec.transitionType}
          navigationKind={spec.navigationKind}
          position={spec.position}
          rotation={spec.rotation}
          scale={spec.scale}
          primaryColor={spec.primaryColor}
          secondaryColor={spec.secondaryColor}
        />
      ))}
    </>
  );
}

export default ProceduralWorld;
