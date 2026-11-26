import { Suspense, useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useExperienceStore } from '../../state/experienceStore';
import { getLazyDimensionComponent, type DimensionId } from '../worlds/worldRegistry';
import { useExperienceServices } from './ExperienceProvider';

function SuspenseLoadingMarker() {
  useEffect(() => {
    useExperienceStore.getState().setWorldLoading(true);
    return () => {
      useExperienceStore.getState().setWorldLoading(false);
    };
  }, []);

  return null;
}

interface MountedWorldSlotProps {
  dimensionId: DimensionId;
  role: 'active' | 'outgoing';
}

function MountedWorldSlot({ dimensionId, role }: MountedWorldSlotProps) {
  const { transitionManager } = useExperienceServices();
  const groupRef = useRef<THREE.Group>(null);
  const WorldComponent = getLazyDimensionComponent(dimensionId);

  useEffect(() => {
    if (role === 'active') {
      useExperienceStore.getState().setWorldLoading(false);
      transitionManager.notifyDimensionMounted(dimensionId);
    }
  }, [dimensionId, role, transitionManager]);

  useFrame(() => {
    if (!groupRef.current) return;
    const visual = transitionManager.getVisualState();
    if (role === 'outgoing') {
      const s = 0.85 + visual.outgoingOpacity * 0.15;
      groupRef.current.scale.setScalar(s);
    } else if (visual.active && visual.incomingOpacity > 0) {
      const s = 0.94 + visual.incomingOpacity * 0.06;
      groupRef.current.scale.setScalar(s);
    } else {
      groupRef.current.scale.setScalar(1);
    }
  });

  return (
    <group ref={groupRef}>
      <WorldComponent dimensionId={dimensionId} />
    </group>
  );
}

/**
 * Manages lazy dimension mounting, graceful loading notifications, and controlled overlap
 * between outgoing and incoming worlds inside the persistent WebGL canvas.
 */
export function SceneManager() {
  const activeDimension = useExperienceStore((state) => state.activeDimension);
  const outgoingDimension = useExperienceStore((state) => state.outgoingDimension);
  const transitionPhase = useExperienceStore((state) => state.transitionPhase);

  const showOutgoingOverlap =
    outgoingDimension !== null &&
    outgoingDimension !== activeDimension &&
    (transitionPhase === 'loading' || transitionPhase === 'entering');

  return (
    <>
      {showOutgoingOverlap ? (
        <Suspense fallback={null}>
          <MountedWorldSlot key={`out-${outgoingDimension}`} dimensionId={outgoingDimension} role="outgoing" />
        </Suspense>
      ) : null}

      <Suspense fallback={<SuspenseLoadingMarker />}>
        <MountedWorldSlot key={`active-${activeDimension}`} dimensionId={activeDimension} role="active" />
      </Suspense>
    </>
  );
}
