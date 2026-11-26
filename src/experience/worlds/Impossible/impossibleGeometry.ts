import * as THREE from 'three';

export interface StairStepPlacement {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

export interface PlatformPlacement {
  position: [number, number, number];
  size: [number, number, number];
  rotation: [number, number, number];
}

/**
 * Generates multi-gravity Escher-inspired staircase steps along 4 incompatible spatial axes.
 */
export function buildImpossibleStaircases(): StairStepPlacement[] {
  const steps: StairStepPlacement[] = [];

  // Flight 1: Ascending right-to-center floor stairs
  for (let i = 0; i < 16; i++) {
    steps.push({
      position: new THREE.Vector3(-4.8 + i * 0.42, -2.4 + i * 0.24, -1.8),
      rotation: new THREE.Euler(0, 0, 0),
      scale: new THREE.Vector3(0.46, 0.16, 1.35),
    });
  }

  // Flight 2: Side-wall gravity staircase (steps climb vertically along Z)
  for (let i = 0; i < 16; i++) {
    steps.push({
      position: new THREE.Vector3(3.6, -2.2 + i * 0.36, -3.5 + i * 0.28),
      rotation: new THREE.Euler(0, Math.PI * 0.5, Math.PI * 0.5),
      scale: new THREE.Vector3(0.42, 0.16, 1.2),
    });
  }

  // Flight 3: Inverted ceiling staircase descending upside-down
  for (let i = 0; i < 16; i++) {
    steps.push({
      position: new THREE.Vector3(2.8 - i * 0.42, 3.6 - i * 0.18, -3.2),
      rotation: new THREE.Euler(Math.PI, 0, 0),
      scale: new THREE.Vector3(0.44, 0.16, 1.25),
    });
  }

  // Flight 4: Suspended spiral bridge arcing in the distance
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const angle = -Math.PI * 0.65 + t * Math.PI * 1.3;
    steps.push({
      position: new THREE.Vector3(
        Math.cos(angle) * 5.8,
        Math.sin(t * Math.PI) * 1.6 - 0.8,
        Math.sin(angle) * 5.8 - 2.0,
      ),
      rotation: new THREE.Euler(0, -angle, t * 0.35),
      scale: new THREE.Vector3(0.55, 0.14, 1.15),
    });
  }

  return steps;
}

export const SUSPENDED_PLATFORMS: PlatformPlacement[] = [
  { position: [-4.8, -2.5, -1.8], size: [2.4, 0.28, 2.4], rotation: [0, 0.2, 0] },
  { position: [3.8, 3.4, -3.0], size: [2.2, 0.25, 2.2], rotation: [0.1, -0.3, Math.PI * 0.5] },
  { position: [-3.4, 3.6, -3.4], size: [2.8, 0.28, 2.0], rotation: [0, 0.15, 0] },
  { position: [0, -3.8, 1.4], size: [3.6, 0.24, 1.8], rotation: [0.08, 0, -0.05] },
];
