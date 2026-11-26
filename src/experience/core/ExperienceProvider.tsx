import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { AudioManager } from '../../audio/AudioManager';
import { InputManager } from '../../controls/inputManager';
import { useExperienceStore } from '../../state/experienceStore';
import { TransitionManager } from '../transitions/TransitionManager';
import { worldGraph } from '../worlds/worldRegistry';
import { InteractionRegistry } from './InteractionRegistry';
import { detectInitialQualityProfile } from './performanceProfile';
import { WorldController } from './WorldController';

interface ExperienceContextValue {
  inputManager: InputManager;
  worldController: WorldController;
  interactionRegistry: InteractionRegistry;
  transitionManager: TransitionManager;
  audioManager: AudioManager;
}

const ExperienceContext = createContext<ExperienceContextValue | null>(null);

interface ExperienceProviderProps {
  children: ReactNode;
}

export function ExperienceProvider({ children }: ExperienceProviderProps) {
  const inputManager = useMemo(() => new InputManager(), []);
  const worldController = useMemo(() => new WorldController(), []);
  const interactionRegistry = useMemo(() => new InteractionRegistry(), []);
  const transitionManager = useMemo(() => new TransitionManager(), []);
  const audioManager = useMemo(() => new AudioManager(), []);

  useEffect(() => {
    const store = useExperienceStore.getState();
    store.setAudioEnabled(audioManager.isEnabled());
    store.setAudioUnlocked(audioManager.isUnlocked());
    transitionManager.setAudioManager(audioManager);

    const initialId = store.activeDimension;
    const initialDef = worldGraph.getNode(initialId);
    if (initialDef) {
      worldController.setDimensionBehavior(
        initialDef.cameraProfile,
        initialDef.movementMode,
        initialDef.interactionConfig,
      );
      store.setCameraMode(initialDef.movementMode);
      audioManager.applyDimensionAudio(initialDef.audioConfig);
    }

    const handleFirstGesture = () => {
      audioManager.unlock();
      useExperienceStore.getState().setAudioUnlocked(audioManager.isUnlocked());
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    const unsubscribeAudio = useExperienceStore.subscribe((state, prev) => {
      if (state.activeDimension !== prev.activeDimension) {
        const nextDef = worldGraph.getNode(state.activeDimension);
        if (nextDef) {
          audioManager.applyDimensionAudio(nextDef.audioConfig);
        }
      }
    });

    const { setReducedMotion, setDprRange, setQualityTier, setQualityProfile, setTouchDevice } =
      useExperienceStore.getState();

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotionPreference = () => {
      setReducedMotion(motionQuery.matches);
    };
    syncMotionPreference();
    motionQuery.addEventListener('change', syncMotionPreference);

    const syncViewportProfile = () => {
      const { profile, isTouchDevice } = detectInitialQualityProfile();
      setQualityTier(profile.tier);
      setQualityProfile(profile);
      setDprRange(profile.dprRange);
      setTouchDevice(isTouchDevice);
    };
    syncViewportProfile();
    window.addEventListener('resize', syncViewportProfile, { passive: true });
    window.addEventListener('orientationchange', syncViewportProfile, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      unsubscribeAudio();
      motionQuery.removeEventListener('change', syncMotionPreference);
      window.removeEventListener('resize', syncViewportProfile);
      window.removeEventListener('orientationchange', syncViewportProfile);
      inputManager.detach();
      transitionManager.dispose();
      audioManager.dispose();
    };
  }, [audioManager, inputManager, transitionManager, worldController]);

  const contextValue = useMemo<ExperienceContextValue>(
    () => ({
      inputManager,
      worldController,
      interactionRegistry,
      transitionManager,
      audioManager,
    }),
    [audioManager, inputManager, interactionRegistry, transitionManager, worldController],
  );

  return <ExperienceContext.Provider value={contextValue}>{children}</ExperienceContext.Provider>;
}

export function useExperienceServices(): ExperienceContextValue {
  const context = useContext(ExperienceContext);
  if (!context) {
    throw new Error('useExperienceServices must be used within ExperienceProvider.');
  }
  return context;
}
