import { Directive, input, output } from '@angular/core';

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
}

@Directive({
  selector: '[appHoldToTalk]',
  host: {
    '(pointerdown)': 'holdStart.emit()',
    '(pointerup)': 'holdEnd.emit()',
    '(pointerleave)': 'holdEnd.emit()',
    '(window:keydown)': 'onKeyDown($event)',
    '(window:keyup)': 'onKeyUp($event)',
    '(window:blur)': 'holdEnd.emit()',
    class: 'touch-none',
  },
})
export class HoldToTalk {
  readonly holdKey = input('Space');
  readonly holdStart = output();
  readonly holdEnd = output();

  protected onKeyDown(event: KeyboardEvent): void {
    if (!this.matches(event) || event.repeat) {
      return;
    }
    event.preventDefault();
    this.holdStart.emit();
  }

  protected onKeyUp(event: KeyboardEvent): void {
    if (!this.matches(event)) {
      return;
    }
    event.preventDefault();
    this.holdEnd.emit();
  }

  private matches(event: KeyboardEvent): boolean {
    return event.code === this.holdKey() && !isTyping(event.target);
  }
}
