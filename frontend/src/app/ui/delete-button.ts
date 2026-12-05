import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';

@Component({
  selector: 'app-delete-button',
  imports: [Button, ConfirmDialog, Icon],
  template: `
    <button
      app-button
      variant="ghost"
      type="button"
      [attr.aria-label]="label()"
      (click)="asking.set(true)"
    >
      <app-icon name="trash" />
    </button>
    @if (asking()) {
      <app-confirm-dialog
        [heading]="question()"
        [confirmLabel]="confirmLabel()"
        (confirmed)="confirm()"
        (cancelled)="asking.set(false)"
      />
    }
  `,
  host: { class: 'inline-flex flex-none' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteButton {
  readonly label = input.required<string>();
  readonly question = input.required<string>();
  readonly confirmLabel = input('Delete');
  readonly confirmed = output();

  protected readonly asking = signal(false);

  protected confirm(): void {
    this.asking.set(false);
    this.confirmed.emit();
  }
}
