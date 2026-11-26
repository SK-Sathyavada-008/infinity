import { create } from 'zustand';
import type { TransitionType } from '../experience/components/Portal/portalTypes';
import { getQualityProfile, type QualityProfile } from '../experience/core/performanceProfile';
import type {
  DimensionId,
  InputMode,
  MovementMode,
  NavigationKind,
  PreservedWorldSnapshot,
  WorldHistoryEntry,
} from '../experience/worlds/dimensionTypes';

export type QualityTier = 'low' | 'medium' | 'high';

export interface RendererStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
}

export type TransitionPhase =
  | 'idle'
  | 'approaching'
  | 'expanding'
  | 'loading'
  | 'entering'
  | 'aborting';

export interface ActiveTransitionState {
  active: boolean;
  from: DimensionId | null;
  to: DimensionId | null;
  phase: TransitionPhase;
  type: TransitionType;
  progress: number;
  isReturn: boolean;
  error: string | null;
}

export interface ExperienceState {
  activeDimension: DimensionId;
  previousDimension: DimensionId | null;
  worldHistory: WorldHistoryEntry[];
  visitedWorlds: DimensionId[];
  preservedWorldStates: Record<string, PreservedWorldSnapshot>;
  outgoingDimension: DimensionId | null;
  incomingDimension: DimensionId | null;
  transitionPhase: TransitionPhase;
  transitionType: TransitionType;
  transitionProgress: number;
  transitionError: string | null;
  activeTransition: ActiveTransitionState;
  cameraMode: MovementMode;
  inputMode: InputMode;
  explorationProgress: number;
  isReady: boolean;
  isWorldLoading: boolean;
  isTouchDevice: boolean;
  reducedMotion: boolean;
  contextLost: boolean;
  qualityTier: QualityTier;
  qualityProfile: QualityProfile;
  dprRange: [number, number];
  rendererStats: RendererStats;
  hoveredObjectId: string | null;
  selectedObjectId: string | null;
  focusedObjectId: string | null;
  audioEnabled: boolean;
  audioUnlocked: boolean;
  setActiveDimension: (dimension: DimensionId) => void;
  setCameraMode: (mode: MovementMode) => void;
  setInputMode: (mode: InputMode) => void;
  setExplorationProgress: (progress: number) => void;
  setAudioEnabled: (enabled: boolean) => void;
  setAudioUnlocked: (unlocked: boolean) => void;
  recordWorldTransition: (entry: Omit<WorldHistoryEntry, 'timestamp'>) => void;
  popHistoryForReturn: () => WorldHistoryEntry | null;
  saveWorldSnapshot: (dimensionId: DimensionId, snapshot: PreservedWorldSnapshot) => void;
  getWorldSnapshot: (dimensionId: DimensionId) => PreservedWorldSnapshot | undefined;
  setTransitionState: (
    partial: Partial<
      Pick<
        ExperienceState,
        | 'activeDimension'
        | 'outgoingDimension'
        | 'incomingDimension'
        | 'transitionPhase'
        | 'transitionType'
        | 'transitionProgress'
        | 'transitionError'
      >
    > & { isReturn?: boolean },
  ) => void;
  setReady: (ready: boolean) => void;
  setWorldLoading: (loading: boolean) => void;
  setTouchDevice: (isTouch: boolean) => void;
  setReducedMotion: (reducedMotion: boolean) => void;
  setContextLost: (lost: boolean) => void;
  setQualityTier: (tier: QualityTier) => void;
  setQualityProfile: (profile: QualityProfile) => void;
  setDprRange: (range: [number, number]) => void;
  setRendererStats: (stats: RendererStats) => void;
  setHoveredObjectId: (id: string | null) => void;
  setSelectedObjectId: (id: string | null) => void;
  setFocusedObjectId: (id: string | null) => void;
}

const MAX_HISTORY_LENGTH = 24;
const MAX_PRESERVED_SNAPSHOTS = 10;

const INITIAL_HISTORY_ENTRY: WorldHistoryEntry = {
  dimensionId: 'void',
  enteredFrom: null,
  viaPortalId: null,
  navigationKind: 'vertical',
  transitionType: 'warp',
  timestamp: Date.now(),
};

export const useExperienceStore = create<ExperienceState>((set, get) => ({
  activeDimension: 'void',
  previousDimension: null,
  worldHistory: [INITIAL_HISTORY_ENTRY],
  visitedWorlds: ['void'],
  preservedWorldStates: {},
  outgoingDimension: null,
  incomingDimension: null,
  transitionPhase: 'idle',
  transitionType: 'warp',
  transitionProgress: 0,
  transitionError: null,
  activeTransition: {
    active: false,
    from: null,
    to: null,
    phase: 'idle',
    type: 'warp',
    progress: 0,
    isReturn: false,
    error: null,
  },
  cameraMode: 'void-drift',
  inputMode: 'pointer',
  explorationProgress: 0.125,
  isReady: false,
  isWorldLoading: false,
  isTouchDevice: false,
  reducedMotion: false,
  contextLost: false,
  qualityTier: 'high',
  qualityProfile: getQualityProfile('high', false),
  dprRange: [1, 2],
  rendererStats: { fps: 60, drawCalls: 0, triangles: 0, geometries: 0, textures: 0 },
  hoveredObjectId: null,
  selectedObjectId: null,
  focusedObjectId: null,
  audioEnabled: true,
  audioUnlocked: false,

  setActiveDimension: (activeDimension) => set({ activeDimension }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setInputMode: (inputMode) => set({ inputMode }),
  setExplorationProgress: (explorationProgress) => set({ explorationProgress }),
  setAudioEnabled: (audioEnabled) => set({ audioEnabled }),
  setAudioUnlocked: (audioUnlocked) => set({ audioUnlocked }),

  recordWorldTransition: (entry) =>
    set((state) => {
      const nextVisited = state.visitedWorlds.includes(entry.dimensionId)
        ? state.visitedWorlds
        : [...state.visitedWorlds, entry.dimensionId];

      const fullEntry: WorldHistoryEntry = {
        ...entry,
        timestamp: Date.now(),
      };

      const nextHistory = [...state.worldHistory, fullEntry];
      const boundedHistory =
        nextHistory.length > MAX_HISTORY_LENGTH
          ? [nextHistory[0], ...nextHistory.slice(-(MAX_HISTORY_LENGTH - 1))]
          : nextHistory;

      return {
        previousDimension: state.activeDimension,
        activeDimension: entry.dimensionId,
        worldHistory: boundedHistory,
        visitedWorlds: nextVisited,
        explorationProgress: Math.min(1, nextVisited.length / 8),
      };
    }),

  popHistoryForReturn: () => {
    const state = get();
    if (state.worldHistory.length <= 1) return null;

    const updatedHistory = state.worldHistory.slice(0, -1);
    const targetEntry = updatedHistory[updatedHistory.length - 1];
    const priorEntry =
      updatedHistory.length > 1 ? updatedHistory[updatedHistory.length - 2] : null;

    set({
      worldHistory: updatedHistory,
      previousDimension: priorEntry?.dimensionId ?? null,
      activeDimension: targetEntry.dimensionId,
    });

    return targetEntry;
  },

  saveWorldSnapshot: (dimensionId, snapshot) =>
    set((state) => {
      const next: Record<string, PreservedWorldSnapshot> = {
        ...state.preservedWorldStates,
        [dimensionId]: snapshot,
      };
      const keys = Object.keys(next);
      if (keys.length > MAX_PRESERVED_SNAPSHOTS) {
        const evictable = keys
          .filter((k) => k !== 'void' && k !== dimensionId)
          .sort((a, b) => next[a].savedAt - next[b].savedAt);
        let overage = keys.length - MAX_PRESERVED_SNAPSHOTS;
        for (const key of evictable) {
          if (overage <= 0) break;
          delete next[key];
          overage--;
        }
      }
      return { preservedWorldStates: next };
    }),

  getWorldSnapshot: (dimensionId) => get().preservedWorldStates[dimensionId],

  setTransitionState: (partial) =>
    set((state) => {
      const nextPhase = partial.transitionPhase ?? state.transitionPhase;
      const nextType = partial.transitionType ?? state.transitionType;
      const nextProgress = partial.transitionProgress ?? state.transitionProgress;
      const nextOutgoing =
        partial.outgoingDimension !== undefined ? partial.outgoingDimension : state.outgoingDimension;
      const nextIncoming =
        partial.incomingDimension !== undefined ? partial.incomingDimension : state.incomingDimension;
      const nextError =
        partial.transitionError !== undefined ? partial.transitionError : state.transitionError;

      return {
        ...partial,
        activeTransition: {
          active: nextPhase !== 'idle',
          from: nextOutgoing,
          to: nextIncoming,
          phase: nextPhase,
          type: nextType,
          progress: nextProgress,
          isReturn: partial.isReturn ?? state.activeTransition.isReturn,
          error: nextError,
        },
      };
    }),

  setReady: (isReady) => set({ isReady }),
  setWorldLoading: (isWorldLoading) => set({ isWorldLoading }),
  setTouchDevice: (isTouchDevice) => set({ isTouchDevice }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setContextLost: (contextLost) => set({ contextLost }),
  setQualityTier: (qualityTier) => set({ qualityTier }),
  setQualityProfile: (qualityProfile) => set({ qualityProfile }),
  setDprRange: (dprRange) => set({ dprRange }),
  setRendererStats: (rendererStats) => set({ rendererStats }),
  setHoveredObjectId: (hoveredObjectId) => set({ hoveredObjectId }),
  setSelectedObjectId: (selectedObjectId) => set({ selectedObjectId }),
  setFocusedObjectId: (focusedObjectId) => set({ focusedObjectId }),
}));

export type { NavigationKind };
