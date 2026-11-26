import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { useExperienceStore } from '../state/experienceStore';
import { CameraManager } from './core/CameraManager';
import { useExperienceServices } from './core/ExperienceProvider';
import { PerformanceManager } from './core/PerformanceManager';
import { RaycastManager } from './core/RaycastManager';
import { SceneManager } from './core/SceneManager';
import { PostProcessingEffect } from './effects/PostProcessingEffect';
import { TransitionVeil } from './transitions/TransitionVeil';

class ExperienceErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  public state = { hasError: false };

  public static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="infinite-status-fallback" role="alert">
          Unable to initialize 3D space on this device. Please refresh or enable WebGL.
        </div>
      );
    }
    return this.props.children;
  }
}

function checkWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl')),
    );
  } catch {
    return false;
  }
}

/**
 * Persistent full-viewport WebGL canvas and 3D scene root.
 */
export function Experience() {
  const containerRef = useRef<HTMLDivElement>(null);
  const cleanupCanvasListenersRef = useRef<(() => void) | null>(null);
  const { inputManager } = useExperienceServices();

  const dprRange = useExperienceStore((state) => state.dprRange);
  const qualityProfile = useExperienceStore((state) => state.qualityProfile);
  const contextLost = useExperienceStore((state) => state.contextLost);

  const webglSupported = useMemo(() => checkWebGLSupport(), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const detachInput = inputManager.attach(container);
    return () => {
      detachInput();
      if (cleanupCanvasListenersRef.current) {
        cleanupCanvasListenersRef.current();
        cleanupCanvasListenersRef.current = null;
      }
    };
  }, [inputManager]);

  if (!webglSupported) {
    return (
      <div className="infinite-status-fallback" role="alert">
        WebGL is unavailable in this browser. INFINITE requires WebGL support.
      </div>
    );
  }

  return (
    <ExperienceErrorBoundary>
      <div ref={containerRef} className="infinite-viewport">
        {contextLost ? (
          <div className="infinite-status-fallback" role="status">
            Graphics context paused. Waiting for restoration...
          </div>
        ) : null}

        <Canvas
          dpr={dprRange}
          shadows={qualityProfile.shadowQuality !== 'off'}
          camera={{
            position: [0, 0, 9.2],
            fov: 50,
            near: 0.1,
            far: 220,
          }}
          gl={{
            antialias: qualityProfile.tier !== 'low',
            alpha: false,
            stencil: false,
            powerPreference: 'high-performance',
          }}
          onCreated={({ gl }) => {
            const canvas = gl.domElement;
            const { setReady, setContextLost } = useExperienceStore.getState();

            const handleContextLost = (event: Event) => {
              event.preventDefault();
              setContextLost(true);
            };

            const handleContextRestored = () => {
              setContextLost(false);
            };

            canvas.addEventListener('webglcontextlost', handleContextLost, false);
            canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

            cleanupCanvasListenersRef.current = () => {
              canvas.removeEventListener('webglcontextlost', handleContextLost, false);
              canvas.removeEventListener('webglcontextrestored', handleContextRestored, false);
            };

            setReady(true);
          }}
        >
          <PerformanceManager />
          <CameraManager />
          <RaycastManager />
          <SceneManager />
          <TransitionVeil />
          {qualityProfile.postProcessingLevel !== 'minimal' && !contextLost ? (
            <PostProcessingEffect />
          ) : null}
        </Canvas>
      </div>
    </ExperienceErrorBoundary>
  );
}
