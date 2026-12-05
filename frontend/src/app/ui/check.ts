import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-check',
  template: `
    <label class="flex cursor-pointer items-center gap-2">
      <input
        type="checkbox"
        class="peer size-6 flex-none cursor-pointer appearance-none rounded-xs border-2 border-ink bg-parchment bg-[length:80%] bg-center bg-no-repeat checked:bg-mint"
        [checked]="checked()"
        (change)="toggled.emit()"
      />
      <span class="min-w-0 wrap-anywhere peer-checked:line-through peer-checked:opacity-60">
        <ng-content />
      </span>
    </label>
  `,
  styles: `
    input:checked {
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%232a1f14' stroke-width='4' stroke-linecap='square'%3E%3Cpath d='M20 6 9 17l-5-5'/%3E%3C/svg%3E");
    }
  `,
  host: { class: 'block min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Check {
  readonly checked = input.required<boolean>();
  readonly toggled = output();
}
