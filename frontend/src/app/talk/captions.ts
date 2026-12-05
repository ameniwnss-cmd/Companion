import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../ui/card';

@Component({
  selector: 'app-captions',
  imports: [Card],
  template: `
    <div app-card class="relative grid gap-2 px-5 pt-5 pb-4 text-center" aria-live="polite">
      <span
        class="absolute -top-3 left-4 rounded border-2 border-ink bg-amber px-2 py-0.5 text-[0.65rem] font-bold tracking-wider"
      >
        COMPANION
      </span>
      @if (heard(); as text) {
        <p class="text-sm text-ink-muted" data-testid="caption-you">
          <span class="mr-1.5 font-bold uppercase">You</span>{{ text }}
        </p>
      }
      @if (said(); as text) {
        <p class="text-lg leading-snug font-semibold" data-testid="caption-companion">
          <span class="sr-only">Companion: </span>{{ text }}
        </p>
      }
    </div>
  `,
  host: { class: 'block w-full animate-rise' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Captions {
  readonly heard = input<string>();
  readonly said = input<string>();
}
