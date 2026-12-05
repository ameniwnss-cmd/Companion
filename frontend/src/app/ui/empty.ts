import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-empty',
  template: '<ng-content />',
  host: {
    class:
      'block rounded-md border border-dashed border-ink/50 p-3 text-center text-sm text-ink-muted',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Empty {}
