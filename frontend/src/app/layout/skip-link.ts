import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

@Component({
  selector: 'app-skip-link',
  template: `
    <button
      type="button"
      class="cozy-btn sr-only focus:not-sr-only focus:fixed! focus:top-2 focus:left-2 focus:z-50"
      (click)="skip()"
    >
      Skip to content
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkipLink {
  private readonly document = inject(DOCUMENT);

  protected skip(): void {
    const main = this.document.querySelector('main');
    main?.setAttribute('tabindex', '-1');
    main?.focus();
  }
}
