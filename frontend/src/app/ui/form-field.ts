import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-form-field',
  template: `
    <label class="text-sm font-bold" [for]="controlId()">{{ label() }}</label>
    <ng-content />
    @if (error(); as message) {
      <p class="text-sm font-bold text-danger" role="alert">{{ message }}</p>
    }
  `,
  host: { class: 'grid gap-1' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormField {
  readonly label = input.required<string>();
  readonly controlId = input.required<string>();
  readonly error = input<string | null>(null);
}
