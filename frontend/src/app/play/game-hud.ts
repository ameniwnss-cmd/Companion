import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { FEVER_COMBO } from './game/world';
import { Hud, MAX_HEARTS } from './game/types';

@Component({
  selector: 'app-game-hud',
  template: `
    @let state = hud();
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="chip">{{ name() }}</span>
      <span class="chip text-mint">● {{ state.orbs }}/{{ state.totalOrbs }}</span>
      <span class="chip">{{ state.seconds }}s</span>
      @if (state.golden) {
        <span class="chip text-gold">✦ GOLD</span>
      }
      @if (state.combo > 1) {
        <span class="chip" [class]="fever() ? 'text-gold' : 'text-rose'">
          {{ fever() ? 'FEVER' : 'COMBO' }} x{{ state.combo }}
        </span>
      }
    </div>
    <div class="flex items-center gap-1.5">
      <span class="chip" [class]="state.dashReady ? 'text-mint' : 'opacity-50'">DASH</span>
      <span class="chip text-gold" data-testid="score">{{ state.score }}</span>
      <span class="chip text-rose" role="img" [attr.aria-label]="state.hearts + ' hearts left'">
        {{ full() }}<span class="opacity-30">{{ empty() }}</span>
      </span>
    </div>
  `,
  styles: `
    .chip {
      padding: 0.1rem 0.4rem;
      border: 2px solid var(--color-line);
      border-radius: 4px;
      background: color-mix(in oklab, var(--color-night) 85%, transparent);
      font-weight: 700;
    }
  `,
  host: { class: 'flex items-start justify-between gap-2 p-2 text-xs sm:text-sm' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameHud {
  readonly name = input.required<string>();
  readonly hud = input.required<Hud>();

  protected readonly fever = computed(() => this.hud().combo >= FEVER_COMBO);
  protected readonly full = computed(() => '♥'.repeat(Math.max(0, this.hud().hearts)));
  protected readonly empty = computed(() =>
    '♥'.repeat(MAX_HEARTS - Math.max(0, this.hud().hearts)),
  );
}
