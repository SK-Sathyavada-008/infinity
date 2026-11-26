import { useExperienceStore } from '../state/experienceStore';

/**
 * Graceful non-intrusive loading indicator shown during WebGL initialization
 * or lazy dimension chunk loading so users never see a blank or broken screen.
 */
export function LoadingOverlay() {
  const isReady = useExperienceStore((state) => state.isReady);
  const isWorldLoading = useExperienceStore((state) => state.isWorldLoading);
  const contextLost = useExperienceStore((state) => state.contextLost);

  if (contextLost || (isReady && !isWorldLoading)) {
    return null;
  }

  return (
    <div className="infinite-loading-overlay" role="status" aria-live="polite" aria-label="Loading dimension">
      <div className="infinite-loading-ring" />
    </div>
  );
}
