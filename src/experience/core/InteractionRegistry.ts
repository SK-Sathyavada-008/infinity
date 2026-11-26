import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { InteractiveObjectConfig } from '../../controls/types';

export interface RegisteredInteractiveEntry {
  object: THREE.Object3D;
  config: InteractiveObjectConfig;
}

/**
 * Central registry of interactive 3D objects across the active dimension.
 * Avoids traversing non-interactive scenery (stars, dust, backdrops) during raycasting.
 */
export class InteractionRegistry {
  private entries = new Map<string, RegisteredInteractiveEntry>();
  private objectToId = new WeakMap<THREE.Object3D, string>();
  private cachedRoots: THREE.Object3D[] = [];
  private rootsDirty = true;

  public register(object: THREE.Object3D, config: InteractiveObjectConfig): () => void {
    this.entries.set(config.id, { object, config });
    this.objectToId.set(object, config.id);
    this.rootsDirty = true;

    return () => {
      const current = this.entries.get(config.id);
      if (current && current.object === object) {
        this.entries.delete(config.id);
        this.objectToId.delete(object);
        this.rootsDirty = true;
      }
    };
  }

  public getRoots(): THREE.Object3D[] {
    if (this.rootsDirty) {
      this.cachedRoots = Array.from(this.entries.values(), (entry) => entry.object);
      this.rootsDirty = false;
    }
    return this.cachedRoots;
  }

  public getEntry(id: string): RegisteredInteractiveEntry | undefined {
    return this.entries.get(id);
  }

  public getAllEntries(): IterableIterator<RegisteredInteractiveEntry> {
    return this.entries.values();
  }

  /**
   * Walks up the parent chain from an intersected mesh to find its registered interactive root.
   */
  public resolveEntryFromObject(object: THREE.Object3D | null): RegisteredInteractiveEntry | undefined {
    let cursor: THREE.Object3D | null = object;
    while (cursor) {
      const id = this.objectToId.get(cursor);
      if (id) {
        return this.entries.get(id);
      }
      cursor = cursor.parent;
    }
    return undefined;
  }
}

/**
 * Registers a Three.js object ref with the global InteractionRegistry while keeping
 * callback references fresh without re-registering every render.
 */
export function useInteractiveObject(
  objectRef: React.RefObject<THREE.Object3D | null>,
  config: InteractiveObjectConfig,
  registry: InteractionRegistry,
): void {
  const latestConfigRef = useRef(config);
  latestConfigRef.current = config;

  useEffect(() => {
    const object = objectRef.current;
    if (!object) return;

    const proxyConfig: InteractiveObjectConfig = {
      get id() {
        return latestConfigRef.current.id;
      },
      get proximityRange() {
        return latestConfigRef.current.proximityRange;
      },
      get focusDistance() {
        return latestConfigRef.current.focusDistance;
      },
      get isPortal() {
        return latestConfigRef.current.isPortal;
      },
      onHoverChange: (hovered, hit) => latestConfigRef.current.onHoverChange?.(hovered, hit),
      onClick: (hit) => latestConfigRef.current.onClick?.(hit),
      onDoubleClick: (hit) => latestConfigRef.current.onDoubleClick?.(hit),
      onSelectChange: (selected) => latestConfigRef.current.onSelectChange?.(selected),
      onProximityChange: (proximity, distance) =>
        latestConfigRef.current.onProximityChange?.(proximity, distance),
      onContextAction: () => latestConfigRef.current.onContextAction?.(),
    };

    return registry.register(object, proxyConfig);
  }, [config.id, objectRef, registry]);
}
