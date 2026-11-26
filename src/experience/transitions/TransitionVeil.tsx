import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { TransitionType } from '../components/Portal/portalTypes';
import { useExperienceServices } from '../core/ExperienceProvider';
import {
  transitionVeilFragmentShader,
  transitionVeilVertexShader,
} from './transitionShaders';

const MODE_INDEX: Record<TransitionType, number> = {
  zoom: 0,
  warp: 1,
  fade: 2,
  morph: 3,
  dissolve: 4,
  expansion: 5,
};

/**
 * Full-viewport WebGL transition veil rendered inside the persistent Canvas.
 * Handles all reusable transition effects with zero DOM flicker.
 */
export function TransitionVeil() {
  const { transitionManager } = useExperienceServices();
  const size = useThree((state) => state.size);
  const meshRef = useRef<THREE.Mesh>(null);

  const { geometry, material } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(2, 2);
    const mat = new THREE.ShaderMaterial({
      vertexShader: transitionVeilVertexShader,
      fragmentShader: transitionVeilFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uIntensity: { value: 0 },
        uMode: { value: 1 },
        uAspect: { value: 1 },
        uAccentColor: { value: new THREE.Color('#728dff') },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    return { geometry: geo, material: mat };
  }, []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((state) => {
    const visual = transitionManager.getVisualState();
    const isVisible = visual.active && visual.veilOpacity > 0.001;

    if (meshRef.current) {
      meshRef.current.visible = isVisible;
    }

    if (!isVisible) return;

    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uOpacity.value = visual.veilOpacity;
    material.uniforms.uIntensity.value = visual.effectIntensity;
    material.uniforms.uMode.value = MODE_INDEX[visual.type];
    material.uniforms.uAspect.value = size.width / Math.max(size.height, 1);
    material.uniforms.uAccentColor.value.copy(visual.accentColor);
  });

  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      renderOrder={999}
      frustumCulled={false}
      visible={false}
    />
  );
}
