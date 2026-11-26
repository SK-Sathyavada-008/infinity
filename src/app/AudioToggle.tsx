import { useExperienceServices } from '../experience/core/ExperienceProvider';
import { useExperienceStore } from '../state/experienceStore';

/**
 * Minimal unobtrusive corner glyph allowing users to enable or disable sound.
 * Respects browser autoplay rules by unlocking WebAudio only upon explicit interaction.
 */
export function AudioToggle() {
  const { audioManager } = useExperienceServices();
  const audioEnabled = useExperienceStore((state) => state.audioEnabled);

  const handleToggle = () => {
    const nextEnabled = audioManager.toggleEnabled();
    const store = useExperienceStore.getState();
    store.setAudioEnabled(nextEnabled);
    store.setAudioUnlocked(audioManager.isUnlocked());
  };

  return (
    <button
      type="button"
      className={`infinite-audio-toggle${audioEnabled ? ' is-active' : ''}`}
      onClick={handleToggle}
      aria-label={audioEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
      aria-pressed={audioEnabled}
      title={audioEnabled ? 'Mute sound (M)' : 'Enable sound (M)'}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        {audioEnabled ? (
          <>
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </>
        ) : (
          <line x1="22" y1="9" x2="16" y2="15" />
        )}
      </svg>
    </button>
  );
}
