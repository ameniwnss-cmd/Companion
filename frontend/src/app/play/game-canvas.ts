import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  booleanAttribute,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Controls } from './game/controls';
import { GameLoop } from './game/game-loop';
import { LevelDef } from './game/levels';
import { renderWorld } from './game/render';
import { Sfx } from './game/sfx';
import { GameEvent, Hud, VIEW_HEIGHT, VIEW_WIDTH } from './game/types';
import { World } from './game/world';

const HUD_EVERY = 5;

@Component({
  selector: 'app-game-canvas',
  template: `
    <canvas
      #canvas
      class="size-full [image-rendering:pixelated]"
      role="img"
      [width]="width"
      [height]="height"
      [attr.aria-label]="'Game: ' + level().name"
    ></canvas>
  `,
  host: { class: 'block size-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameCanvas implements OnChanges, AfterViewInit, OnDestroy {
  readonly level = input.required<LevelDef>();
  readonly muted = input(false, { transform: booleanAttribute });
  readonly hudChanged = output<Hud>();
  readonly happened = output<GameEvent>();

  readonly controls = new Controls();
  protected readonly width = VIEW_WIDTH;
  protected readonly height = VIEW_HEIGHT;

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly sfx = new Sfx();
  private readonly loop = new GameLoop(
    () => this.step(),
    () => this.draw(),
    ({ fps, workMs }) => {
      const element = this.canvas().nativeElement;
      element.dataset['fps'] = fps.toFixed(1);
      element.dataset['workMs'] = workMs.toFixed(2);
    },
  );
  private world: World | null = null;
  private context: CanvasRenderingContext2D | null = null;
  private lastHud = '';
  private steps = 0;

  ngOnChanges(changes: Partial<Record<'level' | 'muted', unknown>>): void {
    this.sfx.muted = this.muted();
    if (changes.level) {
      this.restart();
    }
  }

  ngAfterViewInit(): void {
    this.context = this.canvas().nativeElement.getContext('2d');
    if (this.context) {
      this.context.imageSmoothingEnabled = false;
    }
    this.loop.start();
  }

  ngOnDestroy(): void {
    this.loop.stop();
    this.sfx.close();
  }

  pause(): void {
    this.loop.stop();
    this.controls.releaseAll();
  }

  resume(): void {
    this.loop.start();
  }

  restart(): void {
    const running = this.context !== null;
    this.pause();
    this.world = new World(this.level(), {
      emit: (event) => this.report(event),
      sound: (cue, combo) => this.sfx.play(cue, combo),
    });
    this.lastHud = '';
    this.publishHud();
    if (running) {
      this.resume();
    }
  }

  private step(): void {
    this.world?.step(this.controls.read());
    if (++this.steps % HUD_EVERY === 0) {
      this.publishHud();
    }
  }

  private draw(): void {
    if (this.context && this.world) {
      renderWorld(this.context, this.world);
    }
  }

  private report(event: GameEvent): void {
    if (event.type === 'over' || event.type === 'completed') {
      this.pause();
    }
    this.publishHud();
    this.happened.emit(event);
  }

  private publishHud(): void {
    const hud = this.world?.hud();
    const key = JSON.stringify(hud);
    if (hud && key !== this.lastHud) {
      this.lastHud = key;
      this.hudChanged.emit(hud);
    }
  }
}
