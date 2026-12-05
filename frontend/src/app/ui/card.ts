import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export type CardTone = 'paper' | 'plain' | 'blush' | 'butter' | 'mint' | 'sky';

const TONES: Record<CardTone, string> = {
  paper: 'cozy-card',
  plain: 'cozy-tile',
  blush: 'cozy-tile [--tile:var(--color-blush)]',
  butter: 'cozy-tile [--tile:var(--color-butter)]',
  mint: 'cozy-tile [--tile:color-mix(in_oklab,var(--color-mint)_35%,var(--color-parchment))]',
  sky: 'cozy-tile [--tile:var(--color-sky)]',
};

@Component({
  selector: '[app-card]',
  template: '<ng-content />',
  host: { '[class]': 'classes()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Card {
  readonly tone = input<CardTone>('paper');
  protected readonly classes = computed(() => TONES[this.tone()]);
}
