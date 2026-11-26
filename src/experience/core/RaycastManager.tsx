import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { InteractiveHitInfo, PointerNdc } from '../../controls/types';
import { useExperienceStore } from '../../state/experienceStore';
import { clamp, mapRange } from '../../utils/math';
import { useExperienceServices } from './ExperienceProvider';
import type { RegisteredInteractiveEntry } from './InteractionRegistry';

// Pre-allocated scratch objects to guarantee zero allocations inside useFrame
const _raycaster = new THREE.Raycaster();
const _ndcVector = new THREE.Vector2();
const _targetWorldPos = new THREE.Vector3();

/**
 * Centralized Three.js Raycaster and proximity system.
 * Evaluates hover, click selection, double-click zoom/portal entry,
 * Space contextual actions, Escape cancellation, and proximity updates.
 */
export function RaycastManager() {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const { inputManager, worldController, interactionRegistry, transitionManager, audioManager } =
    useExperienceServices();

  const hoveredIdRef = useRef<string | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const cursorStateRef = useRef<string>('default');

  useEffect(() => {
    const domElement = gl.domElement;
    return () => {
      domElement.style.cursor = 'default';
    };
  }, [gl]);

  const raycastAt = (ndc: PointerNdc): InteractiveHitInfo | null => {
    const roots = interactionRegistry.getRoots();
    if (roots.length === 0) return null;

    _ndcVector.set(ndc.x, ndc.y);
    _raycaster.setFromCamera(_ndcVector, camera);

    const intersections = _raycaster.intersectObjects(roots, true);
    for (const intersection of intersections) {
      const entry = interactionRegistry.resolveEntryFromObject(intersection.object);
      if (entry) {
        return {
          id: entry.config.id,
          object: entry.object,
          point: intersection.point,
          distance: intersection.distance,
        };
      }
    }

    return null;
  };

  const setSelectedObject = (nextId: string | null) => {
    const prevId = selectedIdRef.current;
    if (prevId === nextId) return;

    if (prevId) {
      interactionRegistry.getEntry(prevId)?.config.onSelectChange?.(false);
    }

    selectedIdRef.current = nextId;
    useExperienceStore.getState().setSelectedObjectId(nextId);

    if (nextId) {
      interactionRegistry.getEntry(nextId)?.config.onSelectChange?.(true);
    }
  };

  useFrame(() => {
    const isTransitioning = transitionManager.isTransitioning();

    if (isTransitioning) {
      if (cursorStateRef.current !== 'default') {
        gl.domElement.style.cursor = 'default';
        cursorStateRef.current = 'default';
      }

      const actions = inputManager.consumeActions();
      for (const action of actions) {
        if (action.type === 'cancel') {
          transitionManager.abort(worldController);
        }
      }
      return;
    }

    // 1. Update proximity for all registered interactive objects
    let closestEntry: RegisteredInteractiveEntry | null = null;
    let closestDistance = Infinity;

    for (const entry of interactionRegistry.getAllEntries()) {
      entry.object.getWorldPosition(_targetWorldPos);
      const distance = camera.position.distanceTo(_targetWorldPos);

      if (distance < closestDistance) {
        closestDistance = distance;
        closestEntry = entry;
      }

      if (entry.config.onProximityChange) {
        const near = entry.config.proximityRange?.near ?? 3.4;
        const far = entry.config.proximityRange?.far ?? 11.5;
        const proximity = clamp(mapRange(distance, far, near, 0, 1), 0, 1);
        entry.config.onProximityChange(proximity, distance);
      }
    }

    // 2. Hover detection (skip while actively dragging view)
    const isDragging = inputManager.mouse.isDragging || inputManager.touch.isTouching;
    const hoverHit = isDragging ? null : raycastAt(inputManager.getPointerNdc());
    const nextHoverId = hoverHit?.id ?? null;

    if (nextHoverId !== hoveredIdRef.current) {
      if (hoveredIdRef.current) {
        interactionRegistry.getEntry(hoveredIdRef.current)?.config.onHoverChange?.(false, null);
      }
      hoveredIdRef.current = nextHoverId;
      useExperienceStore.getState().setHoveredObjectId(nextHoverId);

      if (nextHoverId && hoverHit) {
        interactionRegistry.getEntry(nextHoverId)?.config.onHoverChange?.(true, hoverHit);
      }
    }

    const desiredCursor = inputManager.mouse.isDragging
      ? 'grabbing'
      : nextHoverId
        ? 'pointer'
        : 'default';

    if (desiredCursor !== cursorStateRef.current) {
      gl.domElement.style.cursor = desiredCursor;
      cursorStateRef.current = desiredCursor;
    }

    // 3. Process queued discrete actions (click, doubleClick, Space, Escape)
    const actions = inputManager.consumeActions();
    for (const action of actions) {
      if (action.type === 'click') {
        const hit = raycastAt(action.ndc);
        if (hit) {
          setSelectedObject(hit.id);
          interactionRegistry.getEntry(hit.id)?.config.onClick?.(hit);
        } else {
          setSelectedObject(null);
        }
      } else if (action.type === 'doubleClick') {
        const hit = raycastAt(action.ndc);
        if (hit) {
          setSelectedObject(hit.id);
          const entry = interactionRegistry.getEntry(hit.id);
          if (entry) {
            entry.config.onDoubleClick?.(hit);
            if (!entry.config.isPortal) {
              entry.object.getWorldPosition(_targetWorldPos);
              worldController.focusOnTarget(
                _targetWorldPos,
                entry.config.focusDistance ?? 3.8,
              );
              useExperienceStore.getState().setFocusedObjectId(hit.id);
            }
          }
        } else if (worldController.isInFocusMode()) {
          worldController.exitFocus(true);
          useExperienceStore.getState().setFocusedObjectId(null);
        }
      } else if (action.type === 'contextAction') {
        const activeId = selectedIdRef.current ?? hoveredIdRef.current ?? closestEntry?.config.id;
        if (activeId) {
          interactionRegistry.getEntry(activeId)?.config.onContextAction?.();
        }
      } else if (action.type === 'navigateBack') {
        void transitionManager.goBack(worldController);
      } else if (action.type === 'toggleAudio') {
        const nextEnabled = audioManager.toggleEnabled();
        const store = useExperienceStore.getState();
        store.setAudioEnabled(nextEnabled);
        store.setAudioUnlocked(audioManager.isUnlocked());
      } else if (action.type === 'cancel') {
        setSelectedObject(null);
        if (worldController.isInFocusMode()) {
          worldController.exitFocus(true);
        } else {
          worldController.resetView();
        }
        useExperienceStore.getState().setFocusedObjectId(null);
      }
    }
  });

  return null;
}
