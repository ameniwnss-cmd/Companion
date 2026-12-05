import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Card } from '../ui/card';

@Component({
  selector: 'app-game-overlay',
  imports: [Card],
  template: `
    <section
      app-card
      class="m-auto w-full max-w-sm animate-rise p-4 text-center"
      aria-live="polite"
    >
      <h2 class="font-display text-xl sm:text-2xl">{{ heading() }}</h2>
      <div class="mt-3 grid gap-2"><ng-content /></div>
    </section>
  `,
  host: { class: 'absolute inset-0 z-20 flex overflow-y-auto bg-night/70 p-3' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameOverlay {
  readonly heading = input.required<string>();
}
