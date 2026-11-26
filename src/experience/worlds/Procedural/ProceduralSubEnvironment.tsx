import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore } from '../../../state/experienceStore';
import { generateFloatingClusters, generateFloatingIslands } from '../../procedural/generators';
import { sharedGeometryPool } from '../../procedural/ResourcePool';

const _dummy = new THREE.Object3D();

export interface ProceduralSubEnvironmentProps {
  seed: number;
  position?: [number, number, number];
  scale?: number;
  primaryColor?: string;
  secondaryColor?: string;
}

/**
 * Reusable procedural sub-environment (floating island terraces + orbiting crystal cluster)
 * designed to be embedded inside hand-authored dimensions for hybrid world design.
 */
export function ProceduralSubEnvironment({
  seed,
  position = [0, 0, 0],
  scale = 1,
  primaryColor = '#d4a853',
  secondaryColor = '#6b84ff',
}: ProceduralSubEnvironmentProps) {
  const islandsRef = useRef<THREE.InstancedMesh>(null);
  const clusterRef = useRef<THREE.InstancedMesh>(null);

  const islands = useMemo(
    () => generateFloatingIslands(seed, { count: 5, minRadius: 3.8, maxRadius: 7.4 }),
    [seed],
  );
  const cluster = useMemo(
    () => generateFloatingClusters(seed, { count: 14, minOrbit: 2.2, maxOrbit: 5.5 }),
    [seed],
  );

  const islandGeo = useMemo(() => sharedGeometryPool.getCylinder('sub-island', 1, 0.45, 1), []);
  const shardGeo = useMemo(() => sharedGeometryPool.getPolyhedron('octahedron', 1), []);

  const { islandMat, shardMat } = useMemo(() => {
    return {
      islandMat: new THREE.MeshStandardMaterial({
        color: '#25293f',
        emissive: secondaryColor,
        emissiveIntensity: 0.18,
        roughness: 0.6,
        metalness: 0.35,
      }),
      shardMat: new THREE.MeshStandardMaterial({
        color: primaryColor,
        emissive: primaryColor,
        emissiveIntensity: 0.45,
        roughness: 0.2,
        metalness: 0.85,
        flatShading: true,
      }),
    };
  }, [primaryColor, secondaryColor]);

  useEffect(() => {
    return () => {
      islandMat.dispose();
      shardMat.dispose();
    };
  }, [islandMat, shardMat]);

  useEffect(() => {
    if (!islandsRef.current) return;
    islands.forEach((item, idx) => {
      _dummy.position.set(...item.position);
      _dummy.rotation.set(...item.rotation);
      _dummy.scale.set(item.radius, item.height, item.radius);
      _dummy.updateMatrix();
      islandsRef.current?.setMatrixAt(idx, _dummy.matrix);
    });
    islandsRef.current.instanceMatrix.needsUpdate = true;
  }, [islands]);

  useFrame((state) => {
    if (!clusterRef.current) return;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;

    for (let i = 0; i < cluster.length; i++) {
      const item = cluster[i];
      const angle = item.phase + t * item.orbitSpeed;
      _dummy.position.set(
        Math.cos(angle) * item.orbitRadius,
        item.position[1] + Math.sin(t * 0.7 + item.phase) * 0.16,
        Math.sin(angle) * item.orbitRadius,
      );
      _dummy.rotation.set(
        item.rotation[0] + t * 0.25,
        item.rotation[1] + t * 0.18,
        item.rotation[2],
      );
      _dummy.scale.setScalar(item.scale);
      _dummy.updateMatrix();
      clusterRef.current.setMatrixAt(i, _dummy.matrix);
    }
    clusterRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group position={position} scale={scale}>
      <instancedMesh
        ref={islandsRef}
        args={[islandGeo, islandMat, islands.length]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={clusterRef}
        args={[shardGeo, shardMat, cluster.length]}
        frustumCulled={false}
      />
    </group>
  );
}
