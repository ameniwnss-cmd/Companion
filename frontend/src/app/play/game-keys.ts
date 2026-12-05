import { Directive, input, output } from '@angular/core';
import { Action } from './game/controls';

export interface KeyPress {
  action: Action;
  source: string;
}

const KEYS: Record<string, Action> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'jump',
  ArrowUp: 'jump',
  KeyW: 'jump',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyX: 'dash',
};

@Directive({
  selector: '[appGameKeys]',
  host: {
    '(window:keydown)': 'onKeyDown($event)',
    '(window:keyup)': 'onKeyUp($event)',
    '(window:blur)': 'focusLost.emit()',
    '(document:visibilitychange)': 'onVisibilityChange()',
  },
})
export class GameKeys {
  readonly active = input.required<boolean>({ alias: 'appGameKeys' });
  readonly keyPressed = output<KeyPress>();
  readonly keyReleased = output<string>();
  readonly focusLost = output();

  protected onKeyDown(event: KeyboardEvent): void {
    const action = KEYS[event.code];
    if (!action || !this.active() || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    event.preventDefault();
    if (!event.repeat) {
      this.keyPressed.emit({ action, source: event.code });
    }
  }

  protected onKeyUp(event: KeyboardEvent): void {
    if (!KEYS[event.code]) {
      return;
    }
    if (this.active()) {
      event.preventDefault();
    }
    this.keyReleased.emit(event.code);
  }

  protected onVisibilityChange(): void {
    if (document.hidden) {
      this.focusLost.emit();
    }
  }
}
