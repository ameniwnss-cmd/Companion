export type Action = 'left' | 'right' | 'down' | 'jump' | 'dash';

export interface Input {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
}

export const IDLE: Input = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
};

export class Controls {
  private readonly sources = new Map<string, Action>();
  private readonly pressed = new Set<Action>();

  press(action: Action, source: string): void {
    if (!this.held(action)) {
      this.pressed.add(action);
    }
    this.sources.set(source, action);
  }

  release(source: string): void {
    this.sources.delete(source);
  }

  releaseAll(): void {
    this.sources.clear();
    this.pressed.clear();
  }

  read(): Input {
    const input: Input = {
      left: this.held('left'),
      right: this.held('right'),
      down: this.held('down'),
      jumpHeld: this.held('jump'),
      jumpPressed: this.pressed.has('jump'),
      dashPressed: this.pressed.has('dash'),
    };
    this.pressed.clear();
    return input;
  }

  private held(action: Action): boolean {
    return [...this.sources.values()].includes(action);
  }
}
