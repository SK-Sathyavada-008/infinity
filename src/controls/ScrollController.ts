/**
 * Captures mouse wheel / trackpad scroll input and converts it into normalized
 * depth deltas without touching the camera directly.
 */
export class ScrollController {
  private accumulatedDelta = 0;
  private element: HTMLElement | null = null;

  private readonly handleWheel = (event: WheelEvent) => {
    // Allow browser zoom when user holds Ctrl/Cmd
    if (event.ctrlKey || event.metaKey) return;

    event.preventDefault();

    // Normalize line/page modes and clamp extreme trackpad spikes
    let rawDelta = event.deltaY;
    if (event.deltaMode === 1) rawDelta *= 24;
    else if (event.deltaMode === 2) rawDelta *= 240;

    const clamped = Math.sign(rawDelta) * Math.min(Math.abs(rawDelta), 160);
    // Negative deltaY (scroll up/forward) yields positive forward zoom intent
    this.accumulatedDelta += -clamped;
  };

  public attach(element: HTMLElement): void {
    this.detach();
    this.element = element;
    element.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  public consumeDelta(): number {
    const delta = this.accumulatedDelta;
    this.accumulatedDelta = 0;
    return delta;
  }

  public reset(): void {
    this.accumulatedDelta = 0;
  }

  public detach(): void {
    if (this.element) {
      this.element.removeEventListener('wheel', this.handleWheel);
      this.element = null;
    }
    this.reset();
  }
}
