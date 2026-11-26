import * as THREE from 'three';
import type { DimensionId } from '../worlds/dimensionTypes';
import type { PolyhedronKind } from './types';

/**
 * Pool of shared base BufferGeometries reused across procedural worlds and sub-environments
 * to minimize GPU buffer allocations and draw-call setup overhead.
 */
class SharedGeometryPool {
  private pool = new Map<string, THREE.BufferGeometry>();

  public getPolyhedron(kind: PolyhedronKind, radius = 1): THREE.BufferGeometry {
    const key = `poly:${kind}:${radius.toFixed(2)}`;
    const cached = this.pool.get(key);
    if (cached) return cached;

    let geometry: THREE.BufferGeometry;
    switch (kind) {
      case 'octahedron':
        geometry = new THREE.OctahedronGeometry(radius, 0);
        break;
      case 'dodecahedron':
        geometry = new THREE.DodecahedronGeometry(radius, 0);
        break;
      case 'torusKnot':
        geometry = new THREE.TorusKnotGeometry(radius * 0.72, radius * 0.2, 84, 16, 2, 3);
        break;
      case 'icosahedron':
      default:
        geometry = new THREE.IcosahedronGeometry(radius, 0);
        break;
    }

    this.pool.set(key, geometry);
    return geometry;
  }

  public getCylinder(keySuffix: string, radiusTop: number, radiusBottom: number, height: number): THREE.BufferGeometry {
    const key = `cyl:${keySuffix}`;
    const cached = this.pool.get(key);
    if (cached) return cached;

    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 6);
    this.pool.set(key, geometry);
    return geometry;
  }

  public getTorus(radius: number, tube = 0.02): THREE.BufferGeometry {
    const key = `torus:${radius.toFixed(2)}:${tube.toFixed(3)}`;
    const cached = this.pool.get(key);
    if (cached) return cached;

    const geometry = new THREE.TorusGeometry(radius, tube, 12, 72);
    this.pool.set(key, geometry);
    return geometry;
  }

  public getCone(radius: number, height: number): THREE.BufferGeometry {
    const key = `cone:${radius.toFixed(2)}:${height.toFixed(2)}`;
    const cached = this.pool.get(key);
    if (cached) return cached;

    const geometry = new THREE.ConeGeometry(radius, height, 6);
    this.pool.set(key, geometry);
    return geometry;
  }

  public disposeAll(): void {
    for (const geometry of this.pool.values()) {
      geometry.dispose();
    }
    this.pool.clear();
  }

  public getCount(): number {
    return this.pool.size;
  }
}

export const sharedGeometryPool = new SharedGeometryPool();

/**
 * Bounded LRU cache tracking dynamically generated procedural world IDs so memory
 * never grows indefinitely during endless exploration.
 */
export class ProceduralWorldCache {
  private readonly maxEntries: number;
  private lruOrder: DimensionId[] = [];

  constructor(maxEntries = 6) {
    this.maxEntries = maxEntries;
  }

  public touch(id: DimensionId): void {
    this.lruOrder = this.lruOrder.filter((item) => item !== id);
    this.lruOrder.push(id);
  }

  /**
   * Returns IDs to evict when exceeding capacity, skipping protected IDs
   * (currently active world, transitioning worlds, or immediate return anchor).
   */
  public collectEvictions(protectedIds: Set<DimensionId>): DimensionId[] {
    const evicted: DimensionId[] = [];
    if (this.lruOrder.length <= this.maxEntries) return evicted;

    const remaining: DimensionId[] = [];
    let overage = this.lruOrder.length - this.maxEntries;

    for (const id of this.lruOrder) {
      if (overage > 0 && !protectedIds.has(id)) {
        evicted.push(id);
        overage--;
      } else {
        remaining.push(id);
      }
    }

    this.lruOrder = remaining;
    return evicted;
  }

  public getCachedIds(): DimensionId[] {
    return [...this.lruOrder];
  }

  public clear(): void {
    this.lruOrder = [];
  }
}
