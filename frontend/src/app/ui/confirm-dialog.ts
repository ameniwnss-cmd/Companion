import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Button, ButtonVariant } from './button';

let nextId = 0;

@Component({
  selector: 'app-confirm-dialog',
  imports: [Button],
  template: `
    <dialog
      #dialog
      class="cozy-card m-auto w-[min(22rem,calc(100vw-2rem))] p-5 text-center backdrop:bg-night/70"
      [attr.aria-labelledby]="titleId"
      (cancel)="$event.preventDefault(); cancelled.emit()"
    >
      <p class="text-lg font-bold" [id]="titleId">{{ heading() }}</p>
      <div class="mt-4 flex justify-center gap-3">
        <button app-button type="button" data-action="cancel" (click)="cancelled.emit()">
          Cancel
        </button>
        <button
          app-button
          [variant]="confirmVariant()"
          type="button"
          data-action="confirm"
          (click)="confirmed.emit()"
        >
          {{ confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmDialog {
  readonly heading = input.required<string>();
  readonly confirmLabel = input('Delete');
  readonly confirmVariant = input<ButtonVariant>('danger');
  readonly confirmed = output();
  readonly cancelled = output();

  protected readonly titleId = `confirm-title-${nextId++}`;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    });
  }
}
