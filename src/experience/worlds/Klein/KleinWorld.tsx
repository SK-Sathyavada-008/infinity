import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { KLEIN_DESCRIPTOR } from './kleinConfig';

const KLEIN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const KLEIN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uSurge;
  uniform float uChirality;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - abs(dot(N, V)), 2.0);

    float t = uTime * (1.0 - uReducedMotion) * uChirality;
    float band = sin((vUv.x * 12.0 + vUv.y * 4.0) * 3.14159 - t * 2.4) * 0.5 + 0.5;
    float rib = smoothstep(0.86, 0.98, band);

    vec3 violet = vec3(0.55, 0.2, 0.92);
    vec3 cyan = vec3(0.14, 0.86, 0.95);
    vec3 magenta = vec3(0.95, 0.45, 0.85);

    vec3 col = mix(violet * 0.25, cyan * 0.75, fresnel);
    col += mix(magenta, cyan, vUv.x) * rib * (0.85 + uSurge * 1.2);
    gl_FragColor = vec4(col, 0.88);
  }
`;

/**
 * Generates a closed parametric Figure-8 Klein bottle immersion BufferGeometry.
 */
function createKleinGeometry(uSegs = 80, vSegs = 40): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const r = 1.65;
  for (let iu = 0; iu <= uSegs; iu++) {
    const u = (iu / uSegs) * Math.PI * 2;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const cosHalf = Math.cos(u * 0.5);
    const sinHalf = Math.sin(u * 0.5);

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = (iv / vSegs) * Math.PI * 2;
      const sinV = Math.sin(v);
      const sin2V = Math.sin(v * 2);

      const factor = r + cosHalf * sinV - sinHalf * sin2V;
      const x = factor * cosU;
      const y = sinHalf * sinV + cosHalf * sin2V;
      const z = factor * sinU;

      positions.push(x * 0.68, y * 0.68, z * 0.68);
      uvs.push(iu / uSegs, iv / vSegs);
    }
  }

  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * (vSegs + 1) + iv;
      const b = (iu + 1) * (vSegs + 1) + iv;
      const c = (iu + 1) * (vSegs + 1) + iv + 1;
      const d = iu * (vSegs + 1) + iv + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

const STREAM_COUNT = 120;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 14: THE KLEIN LOOP
 * Non-orientable parametric Klein-bottle immersion with endless flowing topological bands
 * and orbiting Mobius star-stream nodes.
 */
export function KleinWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = KLEIN_DESCRIPTOR;

  const kleinMeshRef = useRef<THREE.Mesh>(null);
  const streamRef = useRef<THREE.InstancedMesh>(null);
  const chiralityRef = useRef(1);
  const surgeRef = useRef(0);

  const { kleinGeo, kleinMat, pearlGeo } = useMemo(() => {
    const kGeo = createKleinGeometry(80, 40);
    const kMat = new THREE.ShaderMaterial({
      vertexShader: KLEIN_VERTEX,
      fragmentShader: KLEIN_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uSurge: { value: 0 },
        uChirality: { value: 1 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
    });
    const pGeo = new THREE.OctahedronGeometry(0.065, 0);
    return { kleinGeo: kGeo, kleinMat: kMat, pearlGeo: pGeo };
  }, []);

  useEffect(() => {
    return () => {
      kleinGeo.dispose();
      kleinMat.dispose();
      pearlGeo.dispose();
    };
  }, [kleinGeo, kleinMat, pearlGeo]);

  const flipChirality = () => {
    chiralityRef.current *= -1;
    surgeRef.current = 1.2;
  };

  useInteractiveObject(
    kleinMeshRef,
    {
      id: 'klein-manifold',
      proximityRange: { near: 2.6, far: 12.0 },
      focusDistance: 4.3,
      onClick: flipChirality,
      onContextAction: flipChirality,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    surgeRef.current = damp(surgeRef.current, 0, 2.2, clampedDelta);

    kleinMat.uniforms.uTime.value = elapsed;
    kleinMat.uniforms.uSurge.value = surgeRef.current;
    kleinMat.uniforms.uChirality.value = chiralityRef.current;
    kleinMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (kleinMeshRef.current && !reducedMotion) {
      kleinMeshRef.current.rotation.y += clampedDelta * 0.22 * chiralityRef.current;
      kleinMeshRef.current.rotation.x = Math.sin(elapsed * 0.35) * 0.32;
    }

    if (streamRef.current) {
      const tBase = reducedMotion ? 0 : elapsed * 0.28 * chiralityRef.current;
      for (let i = 0; i < STREAM_COUNT; i++) {
        const t = (i / STREAM_COUNT) * Math.PI * 2 + tBase;
        // Trefoil-like torus-knot stream encircling the Klein bottle
        const r = 2.4 + Math.cos(3 * t) * 0.55;
        _dummy.position.set(
          Math.cos(2 * t) * r,
          Math.sin(3 * t) * 1.15,
          Math.sin(2 * t) * r - 1.2,
        );
        _dummy.rotation.set(t, t * 2, 0);
        _dummy.scale.setScalar(1 + surgeRef.current * 0.5);
        _dummy.updateMatrix();
        streamRef.current.setMatrixAt(i, _dummy.matrix);
      }
      streamRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[3, 4, 4]}
        intensity={lightingConfig.keyLightIntensity}
        distance={34}
        decay={2}
        color={lightingConfig.keyLightColor}
      />
      <pointLight
        position={[-4, -3, -3]}
        intensity={lightingConfig.rimLightIntensity}
        distance={30}
        decay={2}
        color={lightingConfig.rimLightColor}
      />

      {/* Parametric Figure-8 Klein bottle */}
      <SpatialAudioSource soundKey="klein-manifold" frequencyHz={155.56} position={[0, 0, -1.2]} volume={0.18} />
      <mesh ref={kleinMeshRef} position={[0, 0, -1.2]} geometry={kleinGeo} material={kleinMat} />

      {/* Endless knot stream */}
      <instancedMesh ref={streamRef} args={[pearlGeo, undefined, STREAM_COUNT]} frustumCulled={false}>
        <meshStandardMaterial
          color="#22d3ee"
          emissive="#e879f9"
          emissiveIntensity={0.9}
          roughness={0.2}
          metalness={0.85}
        />
      </instancedMesh>

      {/* Portals */}
      <Portal
        id="klein-to-eternity"
        destinationId="eternity"
        form="gate"
        transitionType="expansion"
        position={[3.8, 0.35, -1.6]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#fef08a"
        secondaryColor="#34d399"
      />

      <Portal
        id="klein-to-hyperbolic"
        destinationId="hyperbolic"
        form="fracture"
        transitionType="morph"
        position={[-3.8, -0.25, -1.6]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#38bdf8"
        secondaryColor="#f472b6"
      />

      <Portal
        id="klein-to-liquid"
        destinationId="liquid"
        form="liquid"
        transitionType="dissolve"
        position={[0, 2.45, -2.2]}
        scale={0.74}
        primaryColor="#6ef3d6"
        secondaryColor="#e879f9"
      />
    </>
  );
}

export default KleinWorld;
