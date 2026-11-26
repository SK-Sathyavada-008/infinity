import { Experience } from '../experience/Experience';
import { ExperienceProvider } from '../experience/core/ExperienceProvider';
import { AudioToggle } from './AudioToggle';
import { LoadingOverlay } from './LoadingOverlay';
import { MobileTouchControls } from './MobileTouchControls';

export function App() {
  return (
    <ExperienceProvider>
      <main className="infinite-viewport">
        <Experience />
        <LoadingOverlay />
        <MobileTouchControls />
        <AudioToggle />
      </main>
    </ExperienceProvider>
  );
}

export default App;
