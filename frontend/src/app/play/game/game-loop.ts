import { FRAMES_PER_SECOND } from './types';

export interface FrameStats {
  fps: number;
  workMs: number;
}

const STEP_MS = 1000 / FRAMES_PER_SECOND;

export class GameLoop {
  private request = 0;
  private running = false;
  private last = 0;
  private owed = 0;
  private frames = 0;
  private work = 0;
  private since = 0;

  constructor(
    private readonly step: () => void,
    private readonly draw: () => void,
    private readonly measured: (stats: FrameStats) => void,
  ) {}

  start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.last = this.since = performance.now();
    this.owed = this.frames = this.work = 0;
    this.request = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.request);
  }

  private readonly tick = (now: number): void => {
    if (!this.running) {
      return;
    }
    const began = performance.now();
    this.owed += Math.max(0, Math.min(100, now - this.last));
    this.last = now;
    while (this.owed >= STEP_MS && this.running) {
      this.step();
      this.owed -= STEP_MS;
    }
    this.draw();
    this.measure(now, performance.now() - began);
    if (this.running) {
      this.request = requestAnimationFrame(this.tick);
    }
  };

  private measure(now: number, spent: number): void {
    this.frames++;
    this.work += spent;
    const elapsed = now - this.since;
    if (elapsed >= 1000) {
      this.measured({ fps: (this.frames * 1000) / elapsed, workMs: this.work / this.frames });
      this.since = now;
      this.frames = this.work = 0;
    }
  }
}
