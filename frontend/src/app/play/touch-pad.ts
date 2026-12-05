import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { Button } from '../ui/button';
import { Action } from './game/controls';
import { KeyPress } from './game-keys';

interface Pad {
  action: Action;
  label: string;
  text: string;
}

const MOVE: readonly Pad[] = [
  { action: 'left', label: 'Move left', text: '◀' },
  { action: 'right', label: 'Move right', text: '▶' },
];

const ACT: readonly Pad[] = [
  { action: 'dash', label: 'Dash', text: 'Dash' },
  { action: 'jump', label: 'Jump', text: 'Jump' },
];

@Component({
  selector: 'app-touch-pad',
  imports: [Button],
  template: `
    @for (group of groups; track $index) {
      <div class="flex gap-2">
        @for (pad of group; track pad.action) {
          <button
            app-button
            type="button"
            class="h-14 min-w-14 touch-none"
            [attr.aria-label]="pad.label"
            (pointerdown)="press(pad.action)"
            (pointerup)="release(pad.action)"
            (pointerleave)="release(pad.action)"
            (pointercancel)="release(pad.action)"
            (contextmenu)="$event.preventDefault()"
          >
            {{ pad.text }}
          </button>
        }
      </div>
    }
  `,
  host: { class: 'flex w-full justify-between pointer-fine:hidden' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TouchPad {
  readonly padPressed = output<KeyPress>();
  readonly padReleased = output<string>();
  protected readonly groups = [MOVE, ACT];

  protected press(action: Action): void {
    this.padPressed.emit({ action, source: `touch-${action}` });
  }

  protected release(action: Action): void {
    this.padReleased.emit(`touch-${action}`);
  }
}
