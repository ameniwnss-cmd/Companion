import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Button } from './button';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

@Component({
  selector: 'app-filter',
  imports: [Button],
  template: `
    <div role="group" class="mb-3 flex flex-wrap gap-1.5" [attr.aria-label]="label()">
      @for (option of options(); track option.value) {
        <button
          app-button
          variant="tab"
          type="button"
          [active]="option.value === value()"
          [attr.aria-pressed]="option.value === value()"
          (click)="value.set(option.value)"
        >
          {{ option.label }}
        </button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Filter<T extends string> {
  readonly label = input.required<string>();
  readonly options = input.required<readonly FilterOption<T>[]>();
  readonly value = model.required<T>();
}
