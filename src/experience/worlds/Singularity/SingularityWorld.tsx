import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SpatialAudioSource } from '../../../audio/SpatialAudioSource';
import { useExperienceStore } from '../../../state/experienceStore';
import { damp } from '../../../utils/math';
import { Portal } from '../../components/Portal/Portal';
import { useExperienceServices } from '../../core/ExperienceProvider';
import { useInteractiveObject } from '../../core/InteractionRegistry';
import { SINGULARITY_DESCRIPTOR } from './singularityConfig';

const LENSING_DOME_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LENSING_DOME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uWavePulse;
  uniform float uReducedMotion;
  varying vec3 vWorldPos;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    vec3 bhCenter = vec3(0.0, 0.0, -2.2);
    vec3 toBH = normalize(bhCenter - cameraPosition);

    float cosTheta = dot(rayDir, toBH);
    float angularDist = acos(clamp(cosTheta, -1.0, 1.0));

    // Gravitational deflection bends background star coordinates around the Einstein ring
    float deflect = 0.095 / max(angularDist, 0.06);
    vec3 tangent = normalize(rayDir - toBH * cosTheta + vec3(0.0001));
    vec3 bentDir = normalize(rayDir - tangent * deflect + vec3(0.0, 0.0, uWavePulse * 0.08));

    float starCell = hash(floor(bentDir * 140.0));
    float stars = smoothstep(0.985, 0.999, starCell);

    float einsteinRing = exp(-pow((angularDist - 0.24) * 26.0, 2.0));
    float motion = 1.0 - uReducedMotion;
    float pulse = 0.85 + 0.15 * sin(uTime * 1.4 * motion);

    vec3 bg = vec3(0.008, 0.005, 0.014);
    vec3 col = bg + vec3(0.75, 0.85, 1.0) * stars * 0.9;
    col += vec3(1.0, 0.65, 0.32) * einsteinRing * (0.45 + uWavePulse * 0.95) * pulse;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const ACCRETION_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const ACCRETION_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uWavePulse;
  uniform float uReducedMotion;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r < 0.38 || r > 1.0) discard;

    float angle = atan(p.y, p.x);
    float t = uTime * (1.0 - uReducedMotion);
    float swirl = sin(angle * 3.0 + r * 18.0 - t * 2.6) * 0.5 + 0.5;
    float bands = sin(r * 38.0 - t * 1.5) * 0.5 + 0.5;

    // Relativistic Doppler beaming: approaching side burns brighter blue-white
    float doppler = 0.65 + 0.55 * (-p.x / max(r, 0.1));
    vec3 hotCore = vec3(1.0, 0.92, 0.78);
    vec3 amber = vec3(1.0, 0.45, 0.12);
    vec3 blueShift = vec3(0.55, 0.82, 1.0);

    vec3 diskCol = mix(amber, hotCore, bands * 0.6 + swirl * 0.4);
    diskCol = mix(diskCol, blueShift, clamp(-p.x, 0.0, 1.0) * 0.45);

    float fade = smoothstep(0.38, 0.46, r) * smoothstep(1.0, 0.58, r);
    float alpha = fade * (0.55 + 0.45 * swirl) * doppler;

    gl_FragColor = vec4(diskCol * (1.2 + uWavePulse * 1.1) * doppler, clamp(alpha, 0.0, 0.96));
  }
`;

const DEBRIS_COUNT = 64;
const _dummy = new THREE.Object3D();

/**
 * DIMENSION 12: THE SINGULARITY
 * Gargantua-style gravitational lensing dome, relativistic Doppler-beamed accretion disk,
 * lensed photon halo, and spiraling tidal debris.
 */
export function SingularityWorld() {
  const { interactionRegistry } = useExperienceServices();
  const { lightingConfig } = SINGULARITY_DESCRIPTOR;

  const horizonRef = useRef<THREE.Mesh>(null);
  const debrisRef = useRef<THREE.InstancedMesh>(null);
  const jetTopRef = useRef<THREE.Mesh>(null);
  const jetBottomRef = useRef<THREE.Mesh>(null);
  const wavePulseRef = useRef(0);

  const { domeGeo, domeMat, diskGeo, diskMat, debrisGeo, debrisData } = useMemo(() => {
    const dGeo = new THREE.SphereGeometry(62, 48, 32);
    const dMat = new THREE.ShaderMaterial({
      vertexShader: LENSING_DOME_VERTEX,
      fragmentShader: LENSING_DOME_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uWavePulse: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
    });

    const rGeo = new THREE.PlaneGeometry(7.2, 7.2);
    const rMat = new THREE.ShaderMaterial({
      vertexShader: ACCRETION_VERTEX,
      fragmentShader: ACCRETION_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uWavePulse: { value: 0 },
        uReducedMotion: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    const debGeo = new THREE.TetrahedronGeometry(0.08, 0);
    let seed = 12202;
    const rand = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const data = Array.from({ length: DEBRIS_COUNT }, (_, i) => ({
      angle: (i / DEBRIS_COUNT) * Math.PI * 2,
      radius: 1.85 + rand() * 2.4,
      y: (rand() - 0.5) * 0.3,
      speed: 0.35 + rand() * 0.45,
      scale: 0.6 + rand() * 1.1,
    }));

    return {
      domeGeo: dGeo,
      domeMat: dMat,
      diskGeo: rGeo,
      diskMat: rMat,
      debrisGeo: debGeo,
      debrisData: data,
    };
  }, []);

  useEffect(() => {
    return () => {
      domeGeo.dispose();
      domeMat.dispose();
      diskGeo.dispose();
      diskMat.dispose();
      debrisGeo.dispose();
    };
  }, [debrisGeo, diskGeo, diskMat, domeGeo, domeMat]);

  const triggerJetPulse = () => {
    wavePulseRef.current = 1.25;
  };

  useInteractiveObject(
    horizonRef,
    {
      id: 'singularity-event-horizon',
      proximityRange: { near: 3.2, far: 13.0 },
      focusDistance: 5.0,
      onClick: triggerJetPulse,
      onContextAction: triggerJetPulse,
    },
    interactionRegistry,
  );

  useFrame((state, delta) => {
    const clampedDelta = Math.min(delta, 0.1);
    const elapsed = state.clock.elapsedTime;
    const reducedMotion = useExperienceStore.getState().reducedMotion;
    const reducedFlag = reducedMotion ? 1 : 0;

    wavePulseRef.current = damp(wavePulseRef.current, 0, 2.0, clampedDelta);

    domeMat.uniforms.uTime.value = elapsed;
    domeMat.uniforms.uWavePulse.value = wavePulseRef.current;
    domeMat.uniforms.uReducedMotion.value = reducedFlag;

    diskMat.uniforms.uTime.value = elapsed;
    diskMat.uniforms.uWavePulse.value = wavePulseRef.current;
    diskMat.uniforms.uReducedMotion.value = reducedFlag;

    const jetOpacity = 0.08 + wavePulseRef.current * 0.55;
    if (jetTopRef.current) {
      (jetTopRef.current.material as THREE.MeshBasicMaterial).opacity = jetOpacity;
    }
    if (jetBottomRef.current) {
      (jetBottomRef.current.material as THREE.MeshBasicMaterial).opacity = jetOpacity;
    }

    if (debrisRef.current) {
      const t = reducedMotion ? 0 : elapsed;
      for (let i = 0; i < DEBRIS_COUNT; i++) {
        const d = debrisData[i];
        const a = d.angle + t * d.speed;
        _dummy.position.set(Math.cos(a) * d.radius, d.y, Math.sin(a) * d.radius - 2.2);
        _dummy.rotation.set(a, t * 0.8, i);
        _dummy.scale.setScalar(d.scale);
        _dummy.updateMatrix();
        debrisRef.current.setMatrixAt(i, _dummy.matrix);
      }
      debrisRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <>
      <color attach="background" args={[lightingConfig.background]} />
      <fogExp2 attach="fog" args={[lightingConfig.fogColor, lightingConfig.fogDensity]} />

      <ambientLight intensity={lightingConfig.ambientIntensity} color={lightingConfig.ambientColor} />
      <pointLight
        position={[0, 1.5, -2.2]}
        intensity={lightingConfig.keyLightIntensity}
        distance={38}
        decay={2}
        color={lightingConfig.keyLightColor}
      />

      {/* Gravitational lensing background star dome */}
      <mesh geometry={domeGeo} material={domeMat} frustumCulled={false} />

      {/* Event Horizon Sphere */}
      <SpatialAudioSource soundKey="singularity-horizon" frequencyHz={77.78} position={[0, 0, -2.2]} volume={0.2} />
      <mesh ref={horizonRef} position={[0, 0, -2.2]}>
        <sphereGeometry args={[1.28, 36, 28]} />
        <meshBasicMaterial color="#000000" />
      </mesh>

      {/* Primary Equatorial Accretion Disk + Lensed Photon Halo */}
      <mesh
        position={[0, 0, -2.2]}
        rotation={[Math.PI * 0.44, 0.14, 0]}
        geometry={diskGeo}
        material={diskMat}
      />
      <mesh
        position={[0, 0, -2.2]}
        rotation={[0.08, 0.14, 0]}
        scale={0.62}
        geometry={diskGeo}
        material={diskMat}
      />

      {/* Relativistic Polar Plasma Jets */}
      <mesh ref={jetTopRef} position={[0, 3.2, -2.2]} rotation={[0, 0, -0.14]}>
        <coneGeometry args={[0.35, 5.8, 16, 1, true]} />
        <meshBasicMaterial
          color="#93c5fd"
          transparent
          opacity={0.08}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={jetBottomRef} position={[0, -3.2, -2.2]} rotation={[Math.PI, 0, 0.14]}>
        <coneGeometry args={[0.35, 5.8, 16, 1, true]} />
        <meshBasicMaterial
          color="#93c5fd"
          transparent
          opacity={0.08}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Tidal orbiting debris */}
      <instancedMesh ref={debrisRef} args={[debrisGeo, undefined, DEBRIS_COUNT]} frustumCulled={false}>
        <meshStandardMaterial color="#fdba74" emissive="#ea580c" emissiveIntensity={0.7} />
      </instancedMesh>

      {/* Portals */}
      <Portal
        id="singularity-to-wormhole"
        destinationId="wormhole"
        form="distorted"
        transitionType="warp"
        position={[-4.2, 0.4, -1.5]}
        rotation={[0, 0.4, 0]}
        scale={0.82}
        primaryColor="#38bdf8"
        secondaryColor="#c084fc"
      />

      <Portal
        id="singularity-to-eternity"
        destinationId="eternity"
        form="gate"
        transitionType="expansion"
        position={[4.2, -0.2, -1.5]}
        rotation={[0, -0.4, 0]}
        scale={0.82}
        primaryColor="#fef08a"
        secondaryColor="#34d399"
      />

      <Portal
        id="singularity-to-void"
        destinationId="void"
        form="sphere"
        transitionType="fade"
        navigationKind="return"
        position={[0, -2.7, 1.8]}
        scale={0.72}
        primaryColor="#60a5fa"
        secondaryColor="#fb923c"
      />
    </>
  );
}

export default SingularityWorld;
