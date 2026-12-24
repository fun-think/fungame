export const MAX_FRAME_DELTA = 0.1;

/**
 * Gameplay clock. Every cooldown and encounter timer reads from this clock so
 * pausing freezes simulation without relying on wall-clock timers.
 */
export class GameClock {
  elapsed = 0;
  private pausedState: boolean;

  constructor(paused = true) {
    this.pausedState = paused;
  }

  get paused(): boolean {
    return this.pausedState;
  }

  setPaused(paused: boolean): void {
    this.pausedState = paused;
  }

  advance(realDeltaSeconds: number): number {
    if (this.pausedState) return this.elapsed;
    this.elapsed += Math.min(Math.max(realDeltaSeconds, 0), MAX_FRAME_DELTA);
    return this.elapsed;
  }

  reset(): void {
    this.elapsed = 0;
    this.pausedState = true;
  }
}

export const gameClock = new GameClock();
