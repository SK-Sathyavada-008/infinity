import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { HYPERBOLIC_DESCRIPTOR } from './hyperbolicConfig';

const RAYMARCH_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const RAYMARCH_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  uniform float uReducedMotion;
  varying vec3 vWorldPos;

  // Infinite 3D lattice SDF via domain repetition
  float latticeMap(vec3 p) {
    vec3 q = mod(p + 3.0, 6.0) - 3.0;
    vec3 d = abs(q) - vec3(0.18, 3.2, 0.18);
    float pillars = length(max(d.xz, 0.0)) + min(max(d.x, d.z), 0.0);

    vec3 d2 = abs(q) - vec3(3.2, 0.14, 0.14);
    float beamsX = length(max(d2.yz, 0.0)) + min(max(d2.y, d2.z), 0.0);

    vec3 d3 = abs(q) - vec3(0.14, 0.14, 3.2);
    float beamsZ = length(max(d3.xy, 0.0)) + min(max(d3.x, d3.y), 0.0);

    return min(pillars, min(beamsX, beamsZ));
  }

  void main() {
    vec3 ro = cameraPosition + vec3(0.0, 0.0, uTime * 0.85 * (1.0 - uReducedMotion));
    vec3 rd = normalize(vWorldPos - cameraPosition);

    float t = 1.5;
    float glow = 0.0;
    for (int i = 0; i < 28; i++) {
      vec3 p = ro + rd * t;
      float d = latticeMap(p);
      glow += 0.018 / (0.04 + abs(d));
      if (d < 0.02 || t > 38.0) break;
      t += clamp(d * 0.85, 0.12, 1.6);
    }

    float fog = exp(-t * 0.065);
    vec3 cyan = vec3(0.22, 0.78, 1.0);
    vec3 magenta = vec3(0.95, 0.45, 0.78);
    vec3 col = mix(cyan, magenta, 0.5 + 0.5 * sin(t * 0.18 + uTime * 0.4)) * glow * fog * (0.28 + uPulse * 0.35);
    col += vec3(0.015, 0.02, 0.05);

    gl_FragColor = vec4(col, 1.0);
  }
`;

// 16 vertices of a 4D hypercube (tesseract)
const TESSERACT_VERTICES: [number, number, number, number][] = [];
for (let i = 0; i < 16; i++) {
  TESSERACT_VERTICES.push([
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ]);
}

// 32 edges connecting vertices differing by 1 bit
const TESSERACT_EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let bit = 0; bit < 4; bit++) {
    const j = i ^ (1 << bit);
    if (i < j) TESSERACT_EDGES.push([i, j]);
  }
}

const _proj3D: THREE.Vector3[] = Array.from({ length: 16 }, () => new THREE.Vector3());

/**
 * DIMENSION 13: THE HYPERBOLIC
 * Infinite domain-repeated GLSL raymarched mirror-arch cosmos surrounding
 * a real-time 4D-rotated Tesseract wireframe hypercube.
 */
export function HyperbolicWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = HYPERBOLIC_DESCRIPTOR;

  const tesseractHitRef = useRef<THREE.Mesh>(null);
  const tesseractLinesRef = useRef<THREE.LineSegments>(null);
  const wAngleRef = useRef(0);
  const speedBoostRef = useRef(0);

  const { domeGeo, domeMat, tesseractGeo } = useMemo(() => {
    const dGeo = new THREE.SphereGeometry(52, 32, 24);
    const dMat = new THREE.ShaderMaterial({
      vertexShader: RAYMARCH_VERTEX,
      fragmentShader: RAYMARCH_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });

    const tGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(TESSERACT_EDGES.length * 2 * 3);
    tGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    return { domeGeo: dGeo, domeMat: dMat, tesseractGeo: tGeo };
  }, []);

  useEffect(() => {
    return () => {
      domeGeo.dispose();
      domeMat.dispose();
      tesseractGeo.dispose();
    };
  }, [domeGeo, domeMat, tesseractGeo]);

  const shiftFourthDimension = () => {
    speedBoostRef.current = 1.4;
  };

  useInteractiveObject(
    tesseractHitRef,
    {
      id: 'hyperbolic-tesseract',
      proximityRange: { near: 2.5, far: 12.0 },
      focusDistance: 4.4,
      onClick: shiftFourthDimension,
      onContextAction: shiftFourthDimension,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;

    speedBoostRef.current = damp(speedBoostRef.current, 0, 2.0, clampedDelta);

    domeMat.uniforms.uTime.value = elapsed;
    domeMat.uniforms.uPulse.value = speedBoostRef.current;
    domeMat.uniforms.uReducedMotion.value = reducedMotion ? 1 : 0;

    if (!reducedMotion) {
      wAngleRef.current += clampedDelta * (0.55 + speedBoostRef.current * 1.6);
    }

    // Project 4D vertices rotated in XW and ZW planes into 3D space without allocations
    const a = wAngleRef.current;
    const b = wAngleRef.current * 0.63;
    const cosA = Math.cos(a);
    const sinA = Math.sin(a);
    const cosB = Math.cos(b);
    const sinB = Math.sin(b);

    for (let i = 0; i < 16; i++) {
      const [vx, vy, vz, vw] = TESSERACT_VERTICES[i];
      // XW rotation
      const x1 = vx * cosA - vw * sinA;
      const w1 = vx * sinA + vw * cosA;
      // ZW rotation
      const z2 = vz * cosB - w1 * sinB;
      const w2 = vz * sinB + w1 * cosB;

      const perspective = 2.1 / (2.7 - w2);
      _proj3D[i].set(x1 * perspective, vy * perspective, z2 * perspective - 1.0);
    }

    const posAttr = tesseractGeo.attributes.position as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let e = 0; e < TESSERACT_EDGES.length; e++) {
      const [i0, i1] = TESSERACT_EDGES[e];
      const p0 = _proj3D[i0];
      const p1 = _proj3D[i1];
      const offset = e * 6;
      arr[offset] = p0.x;
      arr[offset + 1] = p0.y;
      arr[offset + 2] = p0.z;
      arr[offset + 3] = p1.x;
      arr[offset + 4] = p1.y;
      arr[offset + 5] = p1.z;
    }
    posAttr.needsUpdate = true;
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 3, 3]}
        intensity={lightingConfig.keyLightIntensity}
        distance={34}
        decay={2}
        color={lightingConfig.keyLightColor}
      />

      {/* Infinite raymarched mirror-lattice sky */}
      <mesh geometry={domeGeo} material={domeMat} frustumCulled={false} />

      {/* 4D Tesseract Wireframe + invisible inner raycast target */}
      <SpatialAudioSource soundKey="hyperbolic-tesseract" frequencyHz={174.61} position={[0, 0, -1]} volume={0.16} />
      <lineSegments ref={tesseractLinesRef} geometry={tesseractGeo}>
        <lineBasicMaterial color="#7dd3fc" transparent opacity={0.95} />
      </lineSegments>
      <mesh ref={tesseractHitRef} position={[0, 0, -1]}>
        <icosahedronGeometry args={[0.9, 1]} />
        <meshStandardMaterial
          color="#0f172a"
          emissive="#f472b6"
          emissiveIntensity={0.65}
          transparent
          opacity={0.35}
          roughness={0.1}
          metalness={0.9}
        />
      </mesh>

      {/* Portals */}
      <Portal
        id="hyperbolic-to-klein"
        destinationId="klein"
        form="distorted"
        transitionType="morph"
        position={[3.7, 0.3, -1.6]}
        rotation={[0, -0.35, 0]}
        scale={0.84}
        primaryColor="#e879f9"
        secondaryColor="#22d3ee"
      />

      <Portal
        id="hyperbolic-to-wormhole"
        destinationId="wormhole"
        form="blackhole"
        transitionType="warp"
        position={[-3.7, -0.2, -1.6]}
        rotation={[0, 0.35, 0]}
        scale={0.84}
        primaryColor="#38bdf8"
        secondaryColor="#c084fc"
      />

      <Portal
        id="hyperbolic-to-impossible"
        destinationId="impossible"
        form="gate"
        transitionType="zoom"
        position={[0, 2.45, -2.2]}
        scale={0.74}
        primaryColor="#e6dfd3"
        secondaryColor="#d4a853"
      />
    </>
  );
}

export default HyperbolicWorld;
