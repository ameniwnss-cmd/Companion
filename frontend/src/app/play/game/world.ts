import { Input } from './controls';
import { Effects } from './effects';
import { Hero } from './hero';
import { LevelMap, parseLevel } from './level-map';
import { LevelDef } from './levels';
import { MONSTER_COLORS, MONSTER_POINTS, moveMonster } from './monsters';
import { PAL } from './palette';
import { touchesSpikes } from './physics';
import { completionBonus, starsFor } from './scoring';
import {
  FRAMES_PER_SECOND,
  GameEvent,
  Hud,
  MAX_HEARTS,
  Monster,
  Player,
  Point,
  Rect,
  TILE,
  VIEW_WIDTH,
  WorldHooks,
  overlaps,
} from './types';

export const FEVER_COMBO = 5;
const GAME_OVER_DELAY = 29;
const COMPLETE_DELAY = 41;

function around(point: Point, w: number, h: number): Rect {
  return { x: point.x - w / 2, y: point.y - h / 2, w, h };
}

export class World {
  readonly map: LevelMap;
  readonly effects = new Effects();
  readonly player: Player;
  private readonly hero: Hero;
  frame = 0;
  cameraX = 0;
  hearts = MAX_HEARTS;
  score = 0;
  combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private hits = 0;
  private hitStop = 0;
  private spawn: Point;
  private ending: { frames: number; event: GameEvent } | null = null;
  private finished = false;

  constructor(
    readonly level: LevelDef,
    private readonly hooks: WorldHooks,
  ) {
    this.map = parseLevel(level);
    this.spawn = this.map.spawn;
    this.hero = new Hero(this.spawn, this.map, this.effects, hooks);
    this.player = this.hero.body;
    this.cameraX = Math.max(0, this.player.x - VIEW_WIDTH / 2);
  }

  get over(): boolean {
    return this.finished;
  }

  hud(): Hud {
    return {
      hearts: this.hearts,
      orbs: this.orbsTaken(),
      totalOrbs: this.map.orbs.length,
      score: this.score,
      seconds: Math.floor(this.frame / FRAMES_PER_SECOND),
      combo: this.combo,
      golden: this.map.golden?.taken ?? false,
      dashReady: this.player.dashCooldown <= 0,
    };
  }

  step(input: Input): void {
    this.hero.remember(input);
    if (this.finished) {
      this.effects.update();
      this.countDownToEnd();
      return;
    }
    if (this.hitStop > 0) {
      this.hitStop--;
      this.effects.update();
      return;
    }
    this.frame++;
    this.hero.move(input);
    if (this.player.y > this.map.rows * TILE + TILE) {
      this.fall();
      return;
    }
    this.hero.useBouncers();
    const spikeX = touchesSpikes(this.player, this.map);
    if (spikeX !== null) {
      this.hurt(spikeX);
    }
    this.meetMonsters(input);
    if (this.finished) {
      return;
    }
    this.collect();
    this.followPlayer();
    this.effects.update();
  }

  private meetMonsters(input: Input): void {
    const box: Rect = { ...this.player };
    const previousBottom = this.player.y + this.player.h - Math.max(0, this.player.vy);
    for (const monster of this.map.monsters) {
      if (!monster.alive) {
        monster.squash++;
        continue;
      }
      moveMonster(monster, this.map, this.frame);
      if (this.finished || !overlaps(box, monster)) {
        continue;
      }
      const stomping = this.player.vy > 0 && previousBottom <= monster.y + 7;
      if (stomping && monster.armored) {
        this.bounceOffArmour(monster);
      } else if (stomping || this.player.dashTimer > 0) {
        this.defeat(monster, stomping, input.jumpHeld);
      } else {
        this.hurt(monster.x + 6);
      }
    }
  }

  private bounceOffArmour(monster: Monster): void {
    this.player.vy = -5.4;
    this.player.jumpsLeft = 1;
    this.hooks.sound('clink');
    this.effects.burst(monster.x + 6, monster.y, PAL.spike, 6, 1.5);
    this.effects.popup(monster.x - 4, monster.y - 6, 'ARMOR!', PAL.spike, 24);
  }

  private defeat(monster: Monster, stomping: boolean, jumpHeld: boolean): void {
    monster.alive = false;
    monster.squash = 0;
    if (stomping) {
      this.player.vy = jumpHeld ? -6.8 : -4.8;
    }
    this.player.jumpsLeft = 2;
    this.player.dashCooldown = 0;
    const multiplier = this.addCombo(110);
    const points = MONSTER_POINTS[monster.kind] * this.combo * multiplier;
    this.score += points;
    this.hitStop = 3;
    this.effects.shake = 5;
    this.hooks.sound('stomp', this.combo);
    this.effects.burst(monster.x + 6, monster.y + 5, MONSTER_COLORS[monster.kind], 14, 2.3);
    this.effects.popup(monster.x - 4, monster.y - 4, `+${points}`, PAL.goldL, 40);
    this.hooks.emit({ type: 'stomped', monster: monster.kind });
  }

  private addCombo(duration: number): number {
    this.combo = this.comboTimer > 0 ? Math.min(10, this.combo + 1) : 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboTimer = Math.max(this.comboTimer, duration);
    if (this.combo === FEVER_COMBO) {
      this.hooks.emit({ type: 'fever', combo: this.combo });
    } else if (this.combo === 3 || this.combo === 7) {
      this.hooks.emit({ type: 'combo', combo: this.combo });
    }
    return this.combo >= FEVER_COMBO ? 2 : 1;
  }

  private collect(): void {
    this.collectOrbs();
    this.collectGolden();
    this.collectHearts();
    this.lightCheckpoints();
    if (this.comboTimer > 0) {
      this.comboTimer--;
    } else {
      this.combo = 0;
    }
    const door = { x: this.map.door.x + 2, y: this.map.door.y - 8, w: 12, h: 24 };
    if (overlaps(this.player, door)) {
      this.complete();
    }
  }

  private collectOrbs(): void {
    for (const orb of this.map.orbs) {
      if (orb.taken || !overlaps(this.player, around(orb, 10, 10))) {
        continue;
      }
      orb.taken = true;
      const multiplier = this.addCombo(75);
      this.score += 15 * this.combo * multiplier;
      const fever = this.combo >= FEVER_COMBO;
      if (this.combo > 1) {
        const text = fever ? `FEVER x${this.combo}!` : `x${this.combo}`;
        this.effects.popup(orb.x - 6, orb.y - 8, text, fever ? PAL.goldL : PAL.tealL, 32);
      }
      this.hooks.sound('orb', this.combo);
      this.effects.burst(orb.x, orb.y, fever ? PAL.goldL : PAL.tealL, 8, 1.6);
    }
  }

  private collectGolden(): void {
    const golden = this.map.golden;
    if (!golden || golden.taken || !overlaps(this.player, around(golden, 14, 14))) {
      return;
    }
    golden.taken = true;
    this.score += 500;
    this.hitStop = 4;
    this.effects.shake = 5;
    this.hooks.sound('golden');
    this.effects.burst(golden.x, golden.y, PAL.gold, 22, 2.8);
    this.effects.popup(golden.x - 18, golden.y - 10, 'GOLDEN +500!', PAL.goldL, 55);
    this.hooks.emit({ type: 'golden' });
  }

  private collectHearts(): void {
    for (const heart of this.map.hearts) {
      if (heart.taken || !overlaps(this.player, around(heart, 12, 12))) {
        continue;
      }
      heart.taken = true;
      if (this.hearts < MAX_HEARTS) {
        this.hearts++;
      } else {
        this.score += 250;
      }
      this.hooks.sound('heart');
      this.effects.burst(heart.x, heart.y, PAL.red, 12);
    }
  }

  private lightCheckpoints(): void {
    for (const point of this.map.checkpoints) {
      if (point.lit || !overlaps(this.player, { x: point.x, y: point.y - 8, w: TILE, h: 24 })) {
        continue;
      }
      point.lit = true;
      this.spawn = { x: point.x + 3, y: point.y + 2 };
      this.hooks.sound('checkpoint');
      this.effects.burst(point.x + 8, point.y, PAL.tealL, 16);
      this.effects.popup(point.x - 10, point.y - 10, 'SAVED!', PAL.tealL, 42);
      this.hooks.emit({ type: 'checkpoint' });
    }
  }

  private loseHeart(shake: number): void {
    this.hearts--;
    this.hits++;
    this.effects.shake = shake;
    this.combo = 0;
    this.comboTimer = 0;
    this.hooks.sound('hurt');
  }

  private hurt(fromX: number): void {
    const player = this.player;
    if (player.invulnerable > 0 || player.dashTimer > 0 || this.finished) {
      return;
    }
    this.loseHeart(10);
    player.invulnerable = 85;
    player.vx = player.x < fromX ? -3 : 3;
    player.vy = -3.4;
    this.effects.burst(player.x + 5, player.y + 7, PAL.rose, 14);
    this.hooks.emit({ type: 'hurt', hearts: this.hearts });
    if (this.hearts <= 0) {
      this.end({ type: 'over' }, GAME_OVER_DELAY);
    }
  }

  private fall(): void {
    this.loseHeart(8);
    this.hooks.emit({ type: 'fell', hearts: this.hearts });
    if (this.hearts <= 0) {
      this.end({ type: 'over' }, GAME_OVER_DELAY);
      return;
    }
    this.hero.respawn(this.spawn);
  }

  private complete(): void {
    const seconds = this.frame / FRAMES_PER_SECOND;
    const orbs = this.orbsTaken();
    this.score += completionBonus(seconds, this.level.parTime, this.hearts);
    this.hooks.sound('win');
    this.effects.burst(this.map.door.x + 8, this.map.door.y, PAL.goldL, 32, 3.2);
    const result = {
      orbs,
      totalOrbs: this.map.orbs.length,
      score: this.score,
      timeMs: Math.round(seconds * 1000),
      stars: starsFor(orbs, this.map.orbs.length, this.hits),
      hits: this.hits,
      golden: this.map.golden?.taken ?? false,
      maxCombo: this.maxCombo,
    };
    this.end({ type: 'completed', result }, COMPLETE_DELAY);
  }

  private end(event: GameEvent, delay: number): void {
    this.finished = true;
    this.ending = { frames: delay, event };
  }

  private countDownToEnd(): void {
    if (this.ending && --this.ending.frames <= 0) {
      const { event } = this.ending;
      this.ending = null;
      this.hooks.emit(event);
    }
  }

  private followPlayer(): void {
    const furthest = this.map.cols * TILE - VIEW_WIDTH;
    const target = this.player.x - VIEW_WIDTH / 2 + this.player.facing * 24;
    this.cameraX += (Math.max(0, Math.min(furthest, target)) - this.cameraX) * 0.11;
  }

  private orbsTaken(): number {
    return this.map.orbs.filter((orb) => orb.taken).length;
  }
}
